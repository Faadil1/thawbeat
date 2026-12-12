# Thawbeat

**When Wall Street sleeps, we play.**

Play: **https://thawbeat.vercel.app** · Contract: [`0x539b…7Dc3` on Base Sepolia](https://sepolia.basescan.org/address/0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3) ([verified source](https://repo.sourcify.dev/84532/0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3))

Every weekend, the onchain prices of tokenized stocks on Base stop moving. Thawbeat turns that silence into a
shared ritual in two phases, **The Freeze** and **The Thaw**: predict where a frozen stock price will wake up, seal your guess, and see how you compare with
everyone else when the price feed resumes.

No money. No token. No trading. No wallet needed to try it.

*Naming:* Thawbeat is the product. The Freeze (prices stop, guesses are sealed) and The Thaw (the first update
after the freeze settles the round) are its two phases. The contract keeps its reviewed, deployed identifiers
(`FreezeGame`), and this repository and its evidence were built under the working name "The Freeze".

Built for [Base Stocks Maxxing](https://www.base.org/stocksmaxxing). Suggested track: Meme & Community Economies.

---

## The loop

1. **See a genuinely frozen price.** The page reads the Chainlink "Coinbase NVDA" feed on Base mainnet live and
   explains its state in plain words: closed for the weekend, paused for a company event, unexpectedly stale, live,
   or unreachable.
2. **Make one guess:** a single percentage on a slider.
3. **Seal it.** On your device first, as a clearly labelled draft. Optionally, seal it onchain on Base Sepolia as a
   commitment bound to you and to the round.
4. **Challenge a friend.** The share text never contains your number.
5. **Sealing closes** before the earliest plausible resumption.
6. **The thaw decides.** The round settles on the first feed round after the freeze. Not a later one, not a chosen one.
7. **See how you did.** Your accuracy, plus the distribution of guesses actually revealed onchain. Nothing is padded
   with invented participants.

There is also a **historical replay**: the real NVDA weekend freeze of Dec 4–7, 2026 ($134.08 → $136.996, +2.17%).
It lets you experience a full thaw now. It is labelled as a replay on the page and in the contract (`replay = true`),
and it is never shown as live settlement.

## What's real (evidence)

All numbers come from Base mainnet and were read with public RPC calls. They are recorded in `evidence/`.

| Fact | Evidence |
|---|---|
| Feed `0x04689a41629776563E6822F76f2e57D148d28513` reports `description() = "Coinbase NVDA"`, 8 decimals | `relay/relay.py status NVDAc` |
| The live anchor this weekend is round `36893488147419105746` (phase 2, aggregator round 2514): $127.97880785, updatedAt Fri 2026-12-11 21:10:28 UTC, no newer round, no pending corporate action on NVDAc | `evidence/live/nvda-anchor-2514.json` (keccak256 `0x330caae4…bf04`) |
| 12 real freeze → thaw boundaries, Aug–Dec 2026 | `evidence/nvda-freezes.json` |
| Since Nov 2026, weekend thaws land at **Mon 01:00 UTC (Sun 20:00 ET)**, when the overnight session opens, not at 09:30 ET. Holidays freeze too (Thanksgiving: Thu 00:17 → Fri 01:00 UTC). | same |
| Replay anchor round …5462 ($134.07948788, Fri Dec 4 23:01:48 UTC) and thaw round …5463 ($136.99588251, Mon Dec 7 01:00:24 UTC) | `evidence/replay/*.json` |

**What the price means.** The feed publishes the token's total-return value (the underlying price × the B20 dividend
multiplier). It is not the raw NVIDIA share price, and the page says so.

## Onchain game (`contracts/src/FreezeGame.sol`, Base Sepolia)

- **Immutable round parameters:** source chain id, feed address, decimals, symbol, replay flag, anchor round (id,
  answer, timestamps, source block), anchor evidence hash, commit, reveal and resolve deadlines, and the freeze cutoff.
- **Commitment:** `keccak256(abi.encode(keccak256("TheFreeze.Commit.v1"), chainid, contract, roundId, player,
  predictionBps, salt))`. It is domain-separated and bound to the player, so a copied seal cannot be opened by the
  copier. There is one seal per player per round.
- **Reveal** opens only after sealing closes. Unrevealed seals are never scored.
- **Resolution** must use exactly `anchor.roundId + 1`, the first post-freeze round. If that round was published at
  or before the freeze cutoff (for live rounds, the commit deadline), the round is **cancelled**, not scored. If no
  evidence arrives by the resolve deadline (including a source-feed phase change, where `anchor + 1` never exists),
  **anyone** can expire it. The relayer has no cancel button.
- **One live game per freeze:** a second live game on the same feed and anchor round is rejected.
- **Replays are isolated:** a replay round must be entirely in the past when created, and replay entries never touch
  the player record (`stats`). Only live rounds count.
- **Sanity bounds:** answers are capped at 2^128, the move must fit in `int32` basis points, the thaw's timestamps must
  be ordered and not in the future, and its source block cannot precede the anchor's.
- **Scoring** is deterministic: 1000 points minus 1 per basis point of error, floored at 0. A "bullseye" is within
  0.25%. Points and stats are plain counters: no token, nothing transferable.
- **Tests:** 22 Foundry tests including a 1,000-run fuzz test (`forge test`), 10 offline relay tests
  (`python3 relay/test_relay.py`), 6 web logic tests, and a full local lifecycle on anvil (`scripts/local-e2e.sh`).

### Trust model (please read)

The price lives on Base mainnet; the game runs on Base Sepolia. A single relayer key copies mainnet rounds across.

- The relayer **can** misreport a round's numbers, choose which anchor to publish, or withhold the thaw (the round
  then expires, unscored). An evidence hash commits to a file; it does not prove the file came from Chainlink.
- Given the anchor it published, the relayer **cannot** pick which round settles a game (the contract enforces
  `anchor + 1`), cannot cancel a game, cannot change a game's parameters, and cannot open a second live game on the
  same freeze.
- Before sending a thaw, the relay script checks the evidence against the target game (chain, feed, symbol, anchor
  round, replay or live). That guards against operator mistakes, not against a dishonest relayer.
- Every relayed field (chain id, feed, round id, answer, decimals, `startedAt`, `updatedAt`, mainnet block) is
  stored, emitted and kept in `evidence/`. Anyone can check it:
  `cast call <feed> 'getRoundData(uint80)(uint80,int256,uint256,uint256,uint80)' <roundId> --rpc-url https://mainnet.base.org`
- This is **verifiable, not trustless**. We make no trustless cross-chain claim.

## Run it

```bash
# contracts
cd contracts && forge test
./scripts/local-e2e.sh                     # full replay lifecycle on a local anvil chain

# relay (read-only unless --send)
python3 relay/relay.py status NVDAc        # classify the live feed
python3 relay/relay.py thaw NVDAc 36893488147419105746 out.json   # exits 3 while still frozen

# web
cd web && npm install && npm test && npm run dev    # http://localhost:5199
```

Web env (optional): `VITE_FREEZE_GAME`, `VITE_FREEZE_DEPLOY_BLOCK`, `VITE_REPLAY_ROUND`, `VITE_DEMO_WALLETS`
(addresses shown as "builder's demo wallets").

### Deploying to Base Sepolia (owner)

```bash
cast wallet import freeze-relayer --interactive   # your own Base Sepolia test key; never shared
export ETH_KEYSTORE_ACCOUNT=freeze-relayer ETH_PASSWORD=<password file>
scripts/sepolia.sh preflight     # read-only: chain id 84532, balance, live feed state, evidence hash
scripts/sepolia.sh deploy        # FreezeGame; writes deployments/base-sepolia.env
scripts/sepolia.sh live          # this weekend's NVDA round; sealing closes Sun Dec 13 22:59 UTC
scripts/sepolia.sh replay-demo   # labelled Dec 4-7 replay: create, builder demo seal, resolve, reveal
```

Every step checks the chain id (84532) before signing and stops on anything unexpected.

## Review and testing

- **Independent contract review (Codex, Dec 12).** A source review with 14 adversarial Foundry tests and offline relay
  probes. It found 0 critical, 0 high, 4 medium, 6 low and 2 informational findings. All medium and low findings were
  fixed (see `evidence/review/`). Every Codex test that had reproduced a defect now fails at the new guard. This is a
  review, not an audit or a certification.
- **Browser validation (Dec 12)** in headless Chromium at desktop (1280 px) and mobile (390 px) sizes, against the
  real Base mainnet feed. Wallet flows were driven with a scripted test wallet against a local chain with Base
  Sepolia's chain id, because no real wallet extension is available in this environment. See
  `evidence/browser/REPORT.md`.

## Built during the season

Everything in this repository was built on Dec 12, 2026: the contract, relay, evidence capture, web app and tests.
Earlier private research on B20 multipliers and stale-feed classification (Dec 2–4) informed the feed-state logic.
Feed addresses were cross-checked against the open-source
[lopeselio/base-stocks](https://github.com/lopeselio/base-stocks) SDK (MIT) and verified onchain.

## Status, honestly

- Contracts, relay, evidence and web app: working locally; tests pass.
- Base Sepolia deployment: FreezeGame `0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3` (block 70702515), relayer `0x6B07B966647A32e90deDa848f474f185135Cc052`. Round #1 is the **live** NVDA round for the Dec 11–14 freeze: open, unresolved, settles only after the real thaw. Round #2 is the **historical replay** (Dec 4–7), resolved at +2.17% with one labelled builder demo reveal (983 points). Transactions and checks: `deployments/base-sepolia.env`, `evidence/sepolia/VERIFY.md`.
- The first live thaw for this weekend's round is expected around Mon Dec 14, 01:00 UTC, which is **after** the
  competition deadline. The demo shows a live open round plus a labelled historical replay.
- No users, participants or traction are claimed.

Not financial advice. Not a trading product. Stake-free.
