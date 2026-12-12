# Browser validation: Dec 12, 2026

**Engine:** Chromium 1259 (Playwright build), headless, driven by `playwright-core` 1.59.1 (`run.mjs`, `run2.mjs`). Missing system libraries were loaded from Debian packages extracted locally; nothing was installed system-wide.

**Sizes:** desktop 1280×860; mobile 390×844 (touch, DPR 2).

**Not covered:** a real browser-extension wallet, Safari or iOS, Firefox, a screen reader, and a physical phone.

## Run 1: production build (`npm run build`, served at localhost:5199) against the live Base mainnet feed

| Check | Observed |
|---|---|
| Live tile, no wallet | "Frozen · market closed", $127.98, plain-language explanation, "Usually wakes around Sun 8:00 PM ET… Not guaranteed" |
| Proof line (inside "What is this price?") | Feed 0x0468…8513 "Coinbase NVDA" · round 36893488147419105746 · updated 2026-12-11T21:10:28Z · read at block 69299xxx |
| RPC failure (mainnet blocked) | "Can't reach the feed", "We couldn't read the price feed right now. Nothing shown here is a guess", price "—", sealing disabled |
| Slider by keyboard | 5× ArrowRight → +0.5%, ≈ $128.62, aria-valuetext "up 0.5 percent"; End → +10.0% |
| Slider by touch (mobile) | tap at 25% → −5.2% |
| Seal draft | sealed card shown, focus moved to it, "Sealed on this device only… not on any blockchain yet" |
| Draft persistence | survives reload; slider and display restored to the sealed value (**bug found and fixed**: the display showed ±0.0% after reload) |
| Change my draft | re-enables the slider |
| Challenge a friend | clipboard text contains no guess value |
| Historical replay | labelled "Historical replay · real recorded data · not live"; thaw → $137.00, "+2.17%", "You said +2.00%. Off by 0.17%. 983 points." |
| Keyboard | tab order: price details → guess → seal → replay guess → thaw → fairness details; 3 px visible focus outline on every control; seal by Enter and thaw by Space both work |
| Reduced motion | result shown in about 100 ms (no animation) |
| Layout | horizontal overflow 0 px on both sizes; smallest text 12 px (**raised from 11 px**) |
| Console | one 404 on desktop (no favicon; **fixed**); no page errors |

## Run 2: wallet flows. Local stand-in chain, simulated wallet (`stand.sh`)

This run was **not** on Base Sepolia. It used anvil with chain id 84532. The app's Base Sepolia RPC requests were redirected to anvil, and a scripted EIP-1193 test wallet (an anvil dev account) stood in for a wallet extension. The FreezeGame contract, the relay and the evidence were the real ones. Mainnet reads stayed live.

| Check | Observed |
|---|---|
| No wallet, contract configured | "Make it official… Sealing closes …" + "Needs a browser wallet with a little Base Sepolia test ETH" |
| Wrong network (chain 1) and an unknown chain | the app called `wallet_switchEthereumChain 0x14a34` → `wallet_addEthereumChain` → switched → sealed |
| User refuses the switch | "Not sealed onchain: User rejected the request. Your draft is still saved here." The draft stays. |
| User rejects the transaction | same message; the salt was saved before sending |
| Onchain seal | "Sealed onchain ✓ view transaction" + seal-key download; onchain entry has a non-zero commitment |
| Duplicate seal after reload | "This wallet already sealed a guess for this round." |
| Reveal (clock past commit deadline), key on device | "Opened ✓"; onchain entry revealed = +70 bps |
| Lost key | "No seal key for this wallet on this device…" + a key-file loader (**recovery path added after this test exposed the gap**) |
| Wrong key file (another round) | "Couldn't use that file: that key is for round #9, not #1." |
| Correct key file | "Seal key loaded…" → "Opened ✓"; onchain entry revealed |
| Reveal again | "Already opened ✓ Your sealed guess was +0.70%." (previously a raw "reverted" message; **fixed**) |
| Onchain replay panel | "…played on Base Sepolia as round #2 (marked replay onchain), resolved, settled at +2.17%. 1 revealed guess onchain (1 from the builder's labelled demo wallets)" |

Screenshots: `desktop-1-initial.png`, `mobile-2-sealed.png`, `mobile-4-thawed-tile.png`, `rpcfail.png`, `stand-D-sealed.png`, `stand-F-recovered.png`.
