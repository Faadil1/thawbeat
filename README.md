# The Freeze

**When Wall Street sleeps, we play.**

Every weekend, the onchain prices of tokenized stocks on Base stop moving. The Freeze turns that silence into a
shared ritual: predict where a frozen stock price will wake up, seal your guess, and see how you compare with
everyone else when the price feed resumes.

No money. No token. No trading. No wallet needed to try it.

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
  evidence arrives by the resolve deadline, **anyone** can cancel it. The relayer may cancel only for a source-feed
  phase change.
- **Scoring** is deterministic: 1000 points minus 1 per basis point of error, floored at 0. A "bullseye" is within
  0.25%. Points and stats are plain counters: no token, nothing transferable.
- **Tests:** 18 Foundry tests including a 1,000-run fuzz test (`forge test`), and a full local lifecycle on anvil
  (`scripts/local-e2e.sh`).

### Trust model (please read)

The price lives on Base mainnet; the game runs on Base Sepolia. A single relayer key copies mainnet rounds across.

- The relayer **can** misreport a round's numbers.
- The relayer **cannot** pick which round settles a game: the contract enforces `anchor + 1`.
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
cd contracts && forge script script/Deploy.s.sol --rpc-url https://sepolia.base.org --account freeze-relayer --broadcast
export FREEZE_GAME=<address> SEPOLIA_RPC_URL=https://sepolia.base.org ETH_KEYSTORE_ACCOUNT=freeze-relayer ETH_PASSWORD=<password file>
python3 relay/relay.py create evidence/live/nvda-anchor-2514.json --commit-deadline <unix> --reveal-deadline <unix> --resolve-deadline <unix> --send
```

## Built during the season

Everything in this repository was built on Dec 12, 2026: the contract, relay, evidence capture, web app and tests.
Earlier private research on B20 multipliers and stale-feed classification (Dec 2–4) informed the feed-state logic.
Feed addresses were cross-checked against the open-source
[lopeselio/base-stocks](https://github.com/lopeselio/base-stocks) SDK (MIT) and verified onchain.

## Status, honestly

- Contracts, relay, evidence and web app: working locally; tests pass.
- Base Sepolia deployment: **pending the owner's deployment key and test ETH.**
- The first live thaw for this weekend's round is expected around Mon Dec 14, 01:00 UTC, which is **after** the
  competition deadline. The demo shows a live open round plus a labelled historical replay.
- No users, participants or traction are claimed.

Not financial advice. Not a trading product. Stake-free.
