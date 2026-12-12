# Thawbeat: submission pack (drafts for the owner)

Everything in this file is a draft. Nothing here has been posted or submitted.

**Public links:** app https://thawbeat.vercel.app · repo https://github.com/Faadil1/thawbeat · verified source
https://repo.sourcify.dev/84532/0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3 (Sourcify exact match).

## One-liner

**Thawbeat: when Wall Street sleeps, we play.** Every weekend, tokenized-stock prices on Base stop moving. During The
Freeze, seal a guess for where the frozen price wakes up, challenge a friend, and let The Thaw, the first post-freeze Chainlink round, decide.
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

## Frontend hosting (deployed)

Live at https://thawbeat.vercel.app (Vercel Hobby, free). See `RELEASE.md` §3. Vercel, project root `web`, config in `web/vercel.json`, public build settings in
`web/.env.production`. Static only: no server, no secrets. The default `npm run build` output was tested in real
Chromium against the deployed contract on desktop and mobile (`evidence/release/`).

## Demo video script (75 seconds; experience first, blockchain last)

Record the page at phone width or a narrow desktop window. Captions on. Calm voice, no music needed.

| Time | On screen | Voice-over |
|---|---|---|
| 0:00–0:08 | Page opens: **THAWBEAT**, "When Wall Street sleeps, we play.", and the frozen NVDA tile **$127.98 · Frozen · market closed**. Hold still. | "Every weekend, Wall Street goes to sleep, and NVIDIA's price on Base freezes. Right now it's stuck at a hundred twenty-seven ninety-eight." |
| 0:08–0:20 | Drag the slider slowly to −1.2%. The implied price follows ("≈ $126.44 when it wakes"). Tap **Seal my guess**: the number frosts over. | "Thawbeat is a game about one question: where will it wake up? This is The Freeze: pick your move and seal it. No money, no wallet needed." |
| 0:20–0:28 | Tap **Challenge a friend**. Show the copied message: no number in it. | "Then dare a friend. They can't see your guess, and you can't see theirs." |
| 0:28–0:50 | Scroll back up and tap **Try last weekend's thaw ↓**; it jumps to **Historical replay · real recorded data · not live**. Set +2%. Tap **Thaw it**: cracks run across the ice, $134.08 turns into an orange **$137.00**, then "+2.17% … 983 points". Let it breathe for a second. | "And this is The Thaw. Here's last weekend's real freeze, replayed. I said up two percent… it woke up at a hundred thirty-seven. Off by point one seven. Nine hundred eighty-three points." |
| 0:50–1:02 | Show the line under it: "played on Base Sepolia as round #2 (marked replay onchain), resolved, settled at +2.17%", then click through to the contract on Sepolia Basescan. Optional: if you have a wallet extension with Base Sepolia test ETH, show "Seal it onchain" on the live round instead, and say it's your own test wallet. | "Underneath, every round lives in a contract on Base Sepolia. Guesses are sealed onchain, and the official Chainlink feed decides. The replay is labelled replay, right on chain." |
| 1:02–1:15 | Back to the top tile, then open **How it stays fair** for a beat. | "This weekend's round is open now and settles when trading resumes Monday. One honest caveat: a single relayer copies the mainnet prices across, so it's verifiable, not trustless. Thawbeat. When Wall Street sleeps, we play." |

Do not show or say: any outcome for this weekend's live round, user counts, or the demo wallet as a player.

## X post draft (owner posts; must tag @buildonbase and attach the video)

> When Wall Street sleeps, we play. 🧊
>
> Every weekend, tokenized-stock prices on Base freeze. Thawbeat lets you seal a guess for where $NVDA wakes up,
> settled at The Thaw: the first Chainlink round after the freeze.
>
> No money. No token. Live round open now on Base Sepolia.
>
> Built for #StocksMaxxing @buildonbase
> https://thawbeat.vercel.app · https://github.com/Faadil1/thawbeat

## Form answers (draft)

- **Project name:** Thawbeat (game phases: The Freeze and The Thaw; contract `FreezeGame`)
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
- **Repo / demo / post:** https://github.com/Faadil1/thawbeat · https://thawbeat.vercel.app · ‹X post URL, after posting›
