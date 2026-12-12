# The Freeze: submission pack (drafts for the owner)

Everything in this file is a draft. Nothing here has been posted or submitted. Fill in the `‹…›` blanks from
`deployments/base-sepolia.env` after deployment.

## One-liner

**The Freeze: when Wall Street sleeps, we play.** Every weekend, tokenized-stock prices on Base stop moving. Seal a
guess for where the frozen price wakes up, challenge a friend, and let the first post-freeze Chainlink round decide.
No money, no token, no trading.

## Deployment facts (fill after `scripts/sepolia.sh`)

| Item | Value |
|---|---|
| Network | Base Sepolia (84532), test ETH only |
| FreezeGame | ‹FREEZE_GAME› · https://sepolia.basescan.org/address/‹FREEZE_GAME› |
| Deploy tx | https://sepolia.basescan.org/tx/‹DEPLOY_TX› |
| Live NVDA round | #‹LIVE_ROUND›, anchor mainnet round 36893488147419105746; sealing closes Sun Dec 13 22:59 UTC · create tx ‹LIVE_CREATE_TX› |
| Historical replay round | #‹REPLAY_ROUND› (`replay = true`), Dec 4–7 freeze, settled +2.17% · create ‹REPLAY_CREATE_TX› · resolve ‹REPLAY_RESOLVE_TX› |
| Builder demo seal / reveal | ‹REPLAY_DEMO_SEAL_TX› / ‹REPLAY_DEMO_REVEAL_TX›, from the relayer wallet, labelled "builder's demo wallet" in the UI |
| Source feed (Base mainnet) | https://basescan.org/address/0x04689a41629776563E6822F76f2e57D148d28513 ("Coinbase NVDA") |

## Frontend hosting proposal (needs owner authorization)

Static Vite build (`web/dist`, ~350 KB JS, no server, no secrets). Recommended host: Vercel or Cloudflare Pages from
the public repo, with build command `cd web && npm ci && npm run build`, output `web/dist`, and environment variables
`VITE_FREEZE_GAME`, `VITE_FREEZE_DEPLOY_BLOCK`, `VITE_REPLAY_ROUND`, `VITE_DEMO_WALLETS` (relayer address). The browser
reads the public RPCs `mainnet.base.org` and `sepolia.base.org`, which allow CORS (checked from localhost). Verify
after deploy with `evidence/browser/run.mjs` pointed at the hosted URL.

## Demo video script (about 2 minutes, screen recording)

1. **0:00 Hook.** Show the live page: "It's Saturday. NVIDIA's onchain price on Base has been frozen since Friday
   21:10 UTC. When Wall Street sleeps, we play."
2. **0:15 Proof it's real.** Open "What is this price?": the Chainlink "Coinbase NVDA" feed, round …5746, and the
   mainnet block. Say: "This is the feed's total-return value, read live, not a mock."
3. **0:30 Play.** Drag the slider and point at the implied price. Press "Seal my guess" and the card frosts over. Say:
   "Sealed on this device. One tap more and it's onchain."
4. **0:45 Onchain.** "Seal it onchain" → the wallet switches to Base Sepolia → confirm → "Sealed onchain ✓". Open the
   transaction on Sepolia Basescan. Say: "The commitment hides the number and binds it to me and this round."
5. **1:00 Challenge.** "Challenge a friend" → show the copied text: no number in it.
6. **1:10 The thaw (labelled replay).** Scroll to "Historical replay · real recorded data · not live". Guess +2%,
   press "Thaw it": cracks, then $134.08 → $137.00, +2.17%, 983 points. Say: "This is last weekend's real freeze.
   This weekend's thaw lands Monday 01:00 UTC, after the deadline, and we won't pretend otherwise."
7. **1:35 Onchain replay.** Show the replay round on Sepolia: resolved at +2.17% with the builder's demo seal
   labelled.
8. **1:45 Fairness.** Open "How it stays fair": settlement must be exactly the next round, sealing closes before the
   thaw, replays never count, and the relayer is trusted, disclosed in plain words.
9. **1:55 Close.** "No money, no token, just the weekend ritual. The Freeze."

## X post draft (owner posts; must tag @buildonbase and attach the video)

> When Wall Street sleeps, we play. 🧊
>
> Every weekend, tokenized-stock prices on Base freeze. The Freeze lets you seal a guess for where $NVDA wakes up,
> settled by the first Chainlink round after the freeze.
>
> No money. No token. Live round open now on Base Sepolia.
>
> Built for #StocksMaxxing @buildonbase
> ‹hosted URL› · ‹repo URL›

## Form answers (draft)

- **Project name:** The Freeze
- **Track:** Meme & Community Economies
- **What it does:** A stake-free weekend prediction ritual around tokenized stocks on Base. When the Chainlink
  "Coinbase NVDA" feed freezes for the weekend, players seal a hidden guess of the move it will make when it wakes up.
  A commit-reveal contract on Base Sepolia settles on exactly the first post-freeze round. A labelled historical
  replay of the real Dec 4–7 freeze lets anyone experience a full thaw today.
- **How it uses Base Stocks:** It reads the live Chainlink feeds for Coinbase's tokenized stocks on Base mainnet,
  including the token multiplier, to classify a feed as closed for the weekend, paused for a corporate action,
  unexpectedly stale or live. It turns the feeds' real weekend freeze, observed to thaw at Sunday 20:00 ET, into the
  game.
- **What's onchain:** FreezeGame on Base Sepolia (‹address›). It stores the round parameters, seals bound to the
  player and the round, a settlement rule of anchor round + 1, a cancel if the price thawed before sealing closed,
  permissionless expiry, and deterministic scoring. There is no token and nothing transferable.
- **Trust model:** One disclosed relayer copies mainnet rounds to Sepolia, with an evidence file and hash for each.
  It can misreport numbers or withhold settlement. Given its anchor, it can't choose the settling round, cancel a
  game, or open two live games on one freeze. Verifiable, not trustless.
- **Status and limits:** The live round is open. Its thaw is expected Mon Dec 14 01:00 UTC, after the deadline. The
  demo shows the open live round plus a labelled historical replay. There are no users or traction to claim. An
  independent Codex source review with adversarial tests was run and every finding addressed; this is not an audit.
- **Built during the season:** Yes. Everything was built Dec 12, 2026, informed by Dec 2–4 research.
- **Repo / demo / post:** ‹repo URL› · ‹hosted URL› · ‹X post URL›
