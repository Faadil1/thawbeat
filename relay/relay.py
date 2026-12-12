#!/usr/bin/env python3
"""The Freeze relay: copies Base mainnet Chainlink rounds into the Base Sepolia FreezeGame.

Trust model: the relayer is a single key. It can misreport numbers or withhold settlement (the
game then expires); given its published anchor it cannot choose the settling round (the contract
requires anchor.roundId + 1), cannot cancel a game, and cannot open two live games on one anchor. Every evidence file written here
contains the raw fields plus the mainnet block they were read at, so anyone can re-check:

    cast call <feed> 'getRoundData(uint80)(uint80,int256,uint256,uint256,uint80)' <roundId> \
        --rpc-url https://mainnet.base.org --block <sourceBlock>

Commands (read-only unless --send is given):
  status   <SYMBOL>                         classify the feed right now
  anchor   <SYMBOL> <out.json>              capture the frozen anchor round as evidence
  thaw     <SYMBOL> <anchorRoundId> <out>   capture anchor+1 if it exists (exit 3 frozen, 4 phase change, 5 gap)
  create   <anchor.json> --commit-deadline <unix> --reveal-deadline <unix> --resolve-deadline <unix>
           [--replay --freeze-cutoff <unix>] [--send]
  resolve  <gameRoundId> <thaw.json> [--send]

Sending needs FREEZE_GAME (contract address) and SEPOLIA_RPC_URL, plus a Foundry encrypted
keystore created by the owner (`cast wallet import freeze-relayer --interactive`), selected with
ETH_KEYSTORE_ACCOUNT=freeze-relayer and ETH_PASSWORD=<path to a password file>. This script never
sees, prints or stores raw key material.
"""
import argparse, datetime as dt, json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from zoneinfo import ZoneInfo

MAINNET_RPC = os.environ.get("BASE_MAINNET_RPC_URL", "https://mainnet.base.org")
UA = {"Content-Type": "application/json", "User-Agent": "the-freeze-relay/0.1"}
ET = ZoneInfo("America/New_York")
STALE_AFTER_S = 30 * 60
CORP_ACTION_WINDOW_S = 7 * 86400  # a scheduled multiplier change counts only if it is this close to now
CLOSE_SLACK_S = 8 * 3600  # the anchor's last update may precede the closure start by at most this much

# Source: Chainlink "Coinbase <TICKER>" feeds on Base mainnet; descriptions verified onchain.
FEEDS = {
    "NVDAc": ("0x04689a41629776563E6822F76f2e57D148d28513", "0xb20000000000000000000078ee7ce2fE4908108C"),
    "AAPLc": ("0x787f13dEa48Db0897CbCDD985de77809D837F988", "0xb200000000000000000000C2e324d24d7eEcd1fb"),
    "TSLAc": ("0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4", "0xb2000000000000000000001e800a7f5189430cD0"),
    "GOOGLc": ("0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2", "0xb2000000000000000000002D0BA3164cc74f58B7"),
}
# NYSE full-day closures relevant to this season (source: NYSE holiday calendar).
HOLIDAYS = {dt.date(2026, 11, 26), dt.date(2026, 12, 25), dt.date(2027, 1, 1)}

GET_ROUND_SIG = ("getRound(uint256)((uint64,address,uint8,bytes16,bool,(uint80,int256,uint64,uint64,uint64),bytes32,"
                 "uint64,uint64,uint64,uint64),(uint8,uint8,int32,uint32,uint32,(uint80,int256,uint64,uint64,uint64),bytes32))")


class RoundMissing(Exception):
    """The feed answered: this round does not exist (revert or updatedAt == 0)."""
CREATE_SIG = "createRound((uint64,address,uint8,bytes16,bool,(uint80,int256,uint64,uint64,uint64),bytes32,uint64,uint64,uint64,uint64))"
RESOLVE_SIG = "resolve(uint256,(uint80,int256,uint64,uint64,uint64),bytes32)"


# ------------------------------------------------------------------ mainnet reads

def rpc(method, params):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode()
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(MAINNET_RPC, data=body, headers=UA), timeout=30) as r:
                out = json.loads(r.read())
            if "error" in out:
                err = out["error"]
                if "revert" in json.dumps(err).lower():
                    raise RoundMissing(str(err)[:200])
                raise RuntimeError(err)
            return out["result"]
        except urllib.error.HTTPError as e:
            if e.code in (429, 503):
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
    raise RuntimeError("RPC rate limited")


def safe_block():
    """5 blocks behind the tip: the public RPC is load-balanced and the newest block is not on every node."""
    return hex(int(rpc("eth_blockNumber", []), 16) - 5)


def words(hexdata):
    return [int(hexdata[2 + 64 * k: 2 + 64 * (k + 1)], 16) for k in range((len(hexdata) - 2) // 64)]


def signed(x):
    return x - (1 << 256) if x >= 1 << 255 else x


def eth_call(to, data, block):
    return rpc("eth_call", [{"to": to, "data": data}, block])


def read_round(feed, round_id, block):
    """Returns the round, or None only if the feed says it does not exist (revert or updatedAt == 0).
    Transport and RPC errors propagate: an outage must never be mistaken for "still frozen"."""
    try:
        w = words(eth_call(feed, "0x9a6fc8f5" + format(round_id, "064x"), block))
    except RoundMissing:
        return None
    if w[3] == 0:
        return None
    return {"roundId": str(w[0]), "answer": str(signed(w[1])), "startedAt": w[2], "updatedAt": w[3]}


def snapshot(symbol):
    feed, token = FEEDS[symbol]
    chain = int(rpc("eth_chainId", []), 16)
    if chain != 8453:
        raise RuntimeError(f"source RPC chain id {chain} is not Base mainnet (8453)")
    block_hex = safe_block()
    block = int(block_hex, 16)
    header = rpc("eth_getBlockByNumber", [block_hex, False])
    w = words(eth_call(feed, "0xfeaf968c", block_hex))  # latestRoundData()
    latest = {"roundId": str(w[0]), "answer": str(signed(w[1])), "startedAt": w[2], "updatedAt": w[3]}
    decimals = words(eth_call(feed, "0x313ce567", block_hex))[0]
    desc_raw = eth_call(feed, "0x7284e416", block_hex)  # description()
    n = int(desc_raw[2 + 64: 2 + 128], 16)
    description = bytes.fromhex(desc_raw[2 + 128: 2 + 128 + 2 * n]).decode()
    effective_at = words(eth_call(token, "0x" + keccak_selector("effectiveAt()"), block_hex))[0]
    next_round = read_round(feed, int(latest["roundId"]) + 1, block_hex)
    return {
        "sourceChainId": 8453, "symbol": symbol, "feed": feed, "token": token, "description": description,
        "decimals": decimals, "sourceBlock": block, "sourceBlockTimestamp": int(header["timestamp"], 16),
        "latestRound": latest, "nextRoundExists": next_round is not None,
        "tokenPendingMultiplierEffectiveAt": effective_at,
        "readBy": "the-freeze relay/relay.py", "rpc": urllib.parse.urlsplit(MAINNET_RPC).hostname,  # host only: never a key
        "readAtUtc": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
    }


def keccak_selector(sig):
    return cast("sig", sig)[2:]


def cast(*args, env=None):
    out = subprocess.run(["cast", *args], capture_output=True, text=True, env=env)
    if out.returncode != 0:
        raise RuntimeError(f"cast {args[0]} failed: {(out.stderr.strip() or out.stdout.strip())[-400:]}")
    return out.stdout.strip()


# ------------------------------------------------------------------ classification

def in_scheduled_closure(now_utc):
    """Weekend closure: Fri 16:00 ET (regular close; observed last updates 16:10-18:42 ET) to
    Sun 20:00 ET (overnight session open), plus NYSE full-day holidays. Observed thaws since
    Nov 2026 land at Mon 01:00 UTC = Sun 20:00 ET."""
    et = now_utc.astimezone(ET)
    wd, hm = et.weekday(), et.hour + et.minute / 60
    if et.date() in HOLIDAYS:
        return True
    if wd == 4 and hm >= 16:
        return True
    if wd == 5:
        return True
    if wd == 6 and hm < 20:
        return True
    return False


def closure_start(now_utc):
    """Start of the scheduled closure containing now (walks back in 15-minute steps)."""
    t = now_utc
    while in_scheduled_closure(t - dt.timedelta(minutes=15)):
        t -= dt.timedelta(minutes=15)
    return t


def settled_window_end(anchor_utc):
    """Sun 18:00 ET following the anchor: the last moment a live round's sealing may stay open."""
    et = anchor_utc.astimezone(ET)
    days = (6 - et.weekday()) % 7
    end = (et + dt.timedelta(days=days)).replace(hour=18, minute=0, second=0, microsecond=0)
    return end if end > et else end + dt.timedelta(days=7)


def anchor_settled(now_utc):
    """A live round may only anchor once after-hours updates are over: Fri >= 20:00 ET, Sat, or Sun < 18:00 ET
    (two hours of margin before the Sun 20:00 ET overnight open), or a holiday."""
    et = now_utc.astimezone(ET)
    wd, hm = et.weekday(), et.hour + et.minute / 60
    return et.date() in HOLIDAYS or (wd == 4 and hm >= 20) or wd == 5 or (wd == 6 and hm < 18)


def classify(snap, now_utc=None):
    """FROZEN_SCHEDULED_CLOSURE | FROZEN_CORPORATE_ACTION | STALE_UNEXPECTED | LIVE.
    (RPC failure is reported by the caller as RPC_FAILURE.)"""
    now_utc = now_utc or dt.datetime.now(dt.timezone.utc)
    now = int(now_utc.timestamp())
    updated = snap["latestRound"]["updatedAt"]
    age = now - updated
    if age < -60:
        return "STALE_UNEXPECTED", age  # timestamp from the future: never trust it
    if age <= STALE_AFTER_S:
        return "LIVE", age
    eff = snap["tokenPendingMultiplierEffectiveAt"]
    if eff and abs(eff - now) <= CORP_ACTION_WINDOW_S:
        return "FROZEN_CORPORATE_ACTION", age
    if in_scheduled_closure(now_utc):
        # The last update must belong to the session that just closed, not to an older outage.
        if updated >= int(closure_start(now_utc).timestamp()) - CLOSE_SLACK_S:
            return "FROZEN_SCHEDULED_CLOSURE", age
    return "STALE_UNEXPECTED", age


# ------------------------------------------------------------------ evidence + tx

def write_evidence(obj, path):
    data = json.dumps(obj, indent=1, sort_keys=True) + "\n"
    with open(path, "w") as f:
        f.write(data)
    h = cast("keccak", data)
    print(f"evidence {path} keccak256={h}")
    return h


def evidence_hash(path):
    with open(path) as f:
        return cast("keccak", f.read())


def feed_point(r, source_block):
    return f"({r['roundId']},{r['answer']},{r['startedAt']},{r['updatedAt']},{source_block})"


def send(sig, *args):
    game, rpc_url = os.environ.get("FREEZE_GAME"), os.environ.get("SEPOLIA_RPC_URL")
    if not (game and rpc_url and (os.environ.get("ETH_KEYSTORE_ACCOUNT") or os.environ.get("ETH_KEYSTORE")) and os.environ.get("ETH_PASSWORD")):
        sys.exit("Refusing to send: set FREEZE_GAME, SEPOLIA_RPC_URL, ETH_KEYSTORE_ACCOUNT and ETH_PASSWORD (password file).")
    chain = cast("chain-id", "--rpc-url", rpc_url)
    if chain != "84532":
        sys.exit(f"Refusing to send: RPC chain id {chain} is not Base Sepolia (84532).")
    out = cast("send", game, sig, *args, "--rpc-url", rpc_url, "--json")  # keystore via ETH_KEYSTORE_ACCOUNT
    tx = json.loads(out)
    print(f"sent tx {tx['transactionHash']} status={tx['status']} block={int(tx['blockNumber'], 16)}")
    return tx


def to_bytes16(symbol):
    return "0x" + symbol.encode().hex().ljust(32, "0")


# ------------------------------------------------------------------ commands

def cmd_status(a):
    try:
        snap = snapshot(a.symbol)
    except Exception as e:  # noqa: BLE001 - surfaced as a state, never hidden
        print(json.dumps({"state": "RPC_FAILURE", "error": str(e)[:200]}))
        sys.exit(2)
    state, age = classify(snap)
    print(json.dumps({"state": state, "ageSeconds": age, **snap}, indent=1))


def cmd_anchor(a):
    snap = snapshot(a.symbol)
    state, age = classify(snap)
    if state not in ("FROZEN_SCHEDULED_CLOSURE",) and not a.force:
        sys.exit(f"Refusing to anchor: feed state is {state} (age {age}s). Only a scheduled closure starts a live round.")
    if not a.force and not anchor_settled(dt.datetime.now(dt.timezone.utc)):
        sys.exit("Refusing to anchor: outside the settled-closure window (Fri 20:00 ET to Sun 18:00 ET).")
    if snap["nextRoundExists"]:
        sys.exit("Refusing to anchor: a newer round already exists.")
    snap["anchorState"], snap["anchorAgeSeconds"] = state, age
    if a.force:
        snap["forced"] = True  # forced captures are for inspection only; `create` refuses them
    write_evidence({"kind": "anchor", **snap}, a.out)


def cmd_thaw(a):
    feed, _ = FEEDS[a.symbol]
    block_hex = safe_block()
    nxt = int(a.anchor_round_id) + 1
    r = read_round(feed, nxt, block_hex)
    if r is None:
        w = words(eth_call(feed, "0xfeaf968c", block_hex))  # latestRoundData()
        latest = w[0]
        if latest >> 64 != nxt >> 64:
            print(f"PHASE CHANGED: latest round {latest} is in phase {latest >> 64}, anchor+1 {nxt} is in phase "
                  f"{nxt >> 64}. anchor+1 will never exist; let the game expire.")
            sys.exit(4)
        if latest > nxt:
            print(f"ROUND GAP: latest round {latest} is past {nxt}, which does not exist. Let the game expire.")
            sys.exit(5)
        print(f"round {nxt} does not exist yet at block {int(block_hex, 16)} (latest {latest}): still frozen")
        sys.exit(3)
    write_evidence({"kind": "thaw", "sourceChainId": 8453, "symbol": a.symbol, "feed": feed,
                    "anchorRoundId": a.anchor_round_id, "thawRound": r, "sourceBlock": int(block_hex, 16),
                    "readAtUtc": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")}, a.out)


def cmd_replay(a):
    """Historical replay evidence: a past anchor round and its first successor, re-read now."""
    feed, _ = FEEDS[a.symbol]
    block_hex = safe_block()
    blk = int(block_hex, 16)
    decimals = words(eth_call(feed, "0x313ce567", block_hex))[0]
    anchor = read_round(feed, int(a.anchor_round_id), block_hex)
    thaw = read_round(feed, int(a.anchor_round_id) + 1, block_hex)
    if anchor is None or thaw is None:
        sys.exit("Replay rounds not found.")
    note = "HISTORICAL REPLAY of a past freeze. Not a live round."
    write_evidence({"kind": "replay-anchor", "note": note, "sourceChainId": 8453, "symbol": a.symbol, "feed": feed,
                    "decimals": decimals, "sourceBlock": blk, "anchorRound": anchor}, a.out_prefix + "-anchor.json")
    write_evidence({"kind": "thaw", "note": note, "sourceChainId": 8453, "symbol": a.symbol, "feed": feed,
                    "anchorRoundId": a.anchor_round_id, "thawRound": thaw, "sourceBlock": blk}, a.out_prefix + "-thaw.json")


def cmd_create(a):
    ev = json.load(open(a.anchor))
    replay = ev["kind"] == "replay-anchor"
    if replay != a.replay:
        sys.exit("Evidence kind and --replay flag disagree.")
    r = ev["latestRound"] if not replay else ev["anchorRound"]
    if not replay:
        if ev.get("forced") or ev.get("anchorState") != "FROZEN_SCHEDULED_CLOSURE" or ev.get("nextRoundExists"):
            sys.exit("Refusing: live rounds need an unforced anchor captured during a scheduled closure.")
        end = settled_window_end(dt.datetime.fromtimestamp(r["updatedAt"], dt.timezone.utc))
        if a.commit_deadline > int(end.timestamp()):
            sys.exit(f"Refusing: sealing must close by {end.isoformat()} (Sun 18:00 ET), before the overnight open.")
    if ev.get("sourceChainId") != 8453 or FEEDS.get(ev["symbol"], ("",))[0].lower() != ev["feed"].lower():
        sys.exit("Refusing: evidence feed/chain does not match the known Base mainnet feed for its symbol.")
    cutoff = a.freeze_cutoff if replay else a.commit_deadline
    params = (f"({ev['sourceChainId']},{ev['feed']},{ev['decimals']},{to_bytes16(ev['symbol'])},{str(replay).lower()},"
              f"{feed_point(r, ev['sourceBlock'])},{evidence_hash(a.anchor)},"
              f"{a.commit_deadline},{a.reveal_deadline},{a.resolve_deadline},{cutoff})")
    print("createRound params:", params)
    if a.send:
        send(CREATE_SIG, params)


def cmd_resolve(a):
    ev = json.load(open(a.thaw))
    r = ev["thawRound"]
    if ev.get("kind") != "thaw":
        sys.exit("Refusing: not a thaw evidence file.")
    game, rpc_url = os.environ.get("FREEZE_GAME"), os.environ.get("SEPOLIA_RPC_URL")
    if game and rpc_url:
        # Bind the evidence to the target game before anything is sent.
        params, _state = json.loads(cast("call", game, GET_ROUND_SIG, str(a.game_round_id), "--rpc-url", rpc_url, "--json"))[0:2]
        chain_id, feed, _dec, sym, replay, anchor = params[0:6]
        problems = []
        if int(chain_id) != ev["sourceChainId"]: problems.append("source chain")
        if feed.lower() != ev["feed"].lower(): problems.append("feed")
        if sym != to_bytes16(ev["symbol"]): problems.append("symbol")
        if str(anchor[0]) != str(ev["anchorRoundId"]): problems.append("anchor round")
        if int(r["roundId"]) != int(anchor[0]) + 1: problems.append("thaw is not anchor+1")
        if bool(replay) != ("HISTORICAL" in ev.get("note", "")): problems.append("replay/live mode")
        if problems:
            sys.exit("Refusing: thaw evidence does not match game " + str(a.game_round_id) + ": " + ", ".join(problems))
        print(f"evidence matches game {a.game_round_id} (feed, symbol, chain, anchor, mode)")
    elif a.send:
        sys.exit("Refusing to send without FREEZE_GAME and SEPOLIA_RPC_URL to check the evidence against the game.")
    args = (str(a.game_round_id), feed_point(r, ev["sourceBlock"]), evidence_hash(a.thaw))
    print("resolve args:", " ".join(args))
    if a.send:
        send(RESOLVE_SIG, *args)


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("status"); s.add_argument("symbol", choices=FEEDS); s.set_defaults(f=cmd_status)
    s = sub.add_parser("anchor"); s.add_argument("symbol", choices=FEEDS); s.add_argument("out")
    s.add_argument("--force", action="store_true"); s.set_defaults(f=cmd_anchor)
    s = sub.add_parser("thaw"); s.add_argument("symbol", choices=FEEDS); s.add_argument("anchor_round_id"); s.add_argument("out")
    s.set_defaults(f=cmd_thaw)
    s = sub.add_parser("replay"); s.add_argument("symbol", choices=FEEDS); s.add_argument("anchor_round_id")
    s.add_argument("out_prefix"); s.set_defaults(f=cmd_replay)
    s = sub.add_parser("create"); s.add_argument("anchor")
    for k in ("--commit-deadline", "--reveal-deadline", "--resolve-deadline", "--freeze-cutoff"):
        s.add_argument(k, type=int, required=k != "--freeze-cutoff")
    s.add_argument("--replay", action="store_true"); s.add_argument("--send", action="store_true"); s.set_defaults(f=cmd_create)
    s = sub.add_parser("resolve"); s.add_argument("game_round_id", type=int); s.add_argument("thaw")
    s.add_argument("--send", action="store_true"); s.set_defaults(f=cmd_resolve)
    a = p.parse_args()
    a.f(a)


if __name__ == "__main__":
    main()
