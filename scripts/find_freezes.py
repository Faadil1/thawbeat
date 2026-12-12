#!/usr/bin/env python3
"""Read-only: locate real freeze -> thaw boundaries of a Chainlink proxy on Base mainnet.

A "freeze boundary" is a pair of consecutive rounds (r, r+1) in the same phase whose
updatedAt values are more than GAP_HOURS apart. r is the last frozen round (the anchor);
r+1 is the first post-freeze round (the thaw). Output records every raw field plus the
mainnet block number used for the reads, so anyone can re-check with getRoundData.

Usage: find_freezes.py <feed> <latestRoundId> <lookbackRounds> <stride> <out.json>
"""
import json, sys, time, urllib.request, urllib.error, datetime as dt

RPC = "https://mainnet.base.org"
UA = {"Content-Type": "application/json", "User-Agent": "the-freeze-evidence/0.1"}
GAP_HOURS = 12


def call(method, params):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode()
    for attempt in range(8):
        try:
            req = urllib.request.Request(RPC, data=body, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                out = json.loads(r.read())
            if "error" in out:
                raise RuntimeError(out["error"])
            return out["result"]
        except urllib.error.HTTPError as e:
            if e.code in (429, 503):
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
    raise RuntimeError("rate limited")


def get_round(feed, rid, block):
    d = call("eth_call", [{"to": feed, "data": "0x9a6fc8f5" + format(rid, "064x")}, block])
    w = [int(d[2 + 64 * k: 2 + 64 * (k + 1)], 16) for k in range(5)]
    ans = w[1] - (1 << 256) if w[1] >= 1 << 255 else w[1]
    time.sleep(0.25)
    return {"roundId": str(rid), "aggregatorRound": rid & ((1 << 64) - 1), "phaseId": rid >> 64,
            "answer": str(ans), "startedAt": w[2], "updatedAt": w[3]}


def ts(t):
    return dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime("%a %Y-%m-%d %H:%M:%S UTC")


def main():
    feed, latest, lookback, stride, outpath = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
    block = call("eth_blockNumber", [])
    phase_base = latest & ~((1 << 64) - 1)
    first = max(phase_base + 1, latest - lookback)
    samples = {}
    rid = latest
    while rid >= first:
        samples[rid] = get_round(feed, rid, block)
        rid -= stride
    keys = sorted(samples)
    boundaries = []
    for a, b in zip(keys, keys[1:]):
        if samples[b]["updatedAt"] - samples[a]["updatedAt"] < GAP_HOURS * 3600:
            continue
        lo, hi = a, b  # invariant: big gap lies somewhere in (lo, hi]
        cache = {a: samples[a], b: samples[b]}
        while hi - lo > 1:
            mid = (lo + hi) // 2
            cache[mid] = get_round(feed, mid, block)
            if cache[mid]["updatedAt"] - cache[lo]["updatedAt"] >= GAP_HOURS * 3600:
                hi = mid
            else:
                lo = mid
        anchor = cache.get(lo) or get_round(feed, lo, block)
        thaw = cache.get(hi) or get_round(feed, hi, block)
        if thaw["updatedAt"] - anchor["updatedAt"] < GAP_HOURS * 3600:
            continue
        pa, pb = int(anchor["answer"]), int(thaw["answer"])
        boundaries.append({"anchor": anchor, "thaw": thaw,
                           "gapHours": round((thaw["updatedAt"] - anchor["updatedAt"]) / 3600, 2),
                           "moveBps": (pb - pa) * 10000 // pa if pb >= pa else -((pa - pb) * 10000 // pa)})
    latest_round = samples[latest]
    out = {"chainId": 8453, "feed": feed, "readAtBlock": int(block, 16), "gapThresholdHours": GAP_HOURS,
           "latest": latest_round, "boundaries": boundaries}
    json.dump(out, open(outpath, "w"), indent=1)
    print(f"block {int(block,16)}  latest round {latest_round['aggregatorRound']} @ {ts(latest_round['updatedAt'])}")
    for bd in boundaries:
        a, t = bd["anchor"], bd["thaw"]
        print(f"FREEZE {bd['gapHours']:6.2f}h  anchor {a['aggregatorRound']} @ {ts(a['updatedAt'])} {int(a['answer'])/1e8:.4f}"
              f"  -> thaw {t['aggregatorRound']} @ {ts(t['updatedAt'])} {int(t['answer'])/1e8:.4f}  {bd['moveBps']}bps")


if __name__ == "__main__":
    main()
