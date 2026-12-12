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
| FreezeGame | `0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3` · https://sepolia.basescan.org/address/0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3 (deploy block 70702515; runtime bytecode identical to the reviewed artifact, keccak `0x93fb5ba7…08da`) |
| Deploy tx | https://sepolia.basescan.org/tx/0xd08ef54405fa6a2a87aa2af8d10e81a82ac63b64d1637d20f942b92f31c96798 |
| Live NVDA round | #1, anchor mainnet round 36893488147419105746; sealing closes Sun Dec 13 22:59 UTC · **open and unresolved** · create https://sepolia.basescan.org/tx/0x9a24a7e3d8c969c3dfe2488e898268c85a406b32a3ed20414c251e87fd64fe61 |
| Historical replay round | #2 (`replay = true`), **historical** Dec 4–7 freeze, settled +2.17% (217 bps) · create https://sepolia.basescan.org/tx/0x973ef389e0839fb16d48ef3b8ac98d21c9ed1f08ebf79620a547f1c22d788b22 · resolve https://sepolia.basescan.org/tx/0x922a9b1e209164795e7de85c55b8045fd19b51fe90cb86d8ad49670a81808828 |
| Builder demo seal / reveal | https://sepolia.basescan.org/tx/0x84c10e4d5f979b8d69d648aabd1f39e9f3e742b09e5994d475b260ee29cc6d8f / https://sepolia.basescan.org/tx/0x84f15f2f876639d7d4874a1904704a98d1c49e98a414605db277e3867582785f, from the relayer wallet (`0x6B07…C052`), +2.00% → 983 points; a builder demonstration, not a user. Player stats stay 0 (replays are isolated) |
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
- **What's onchain:** FreezeGame on Base Sepolia (`0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3`). It stores the round parameters, seals bound to the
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
