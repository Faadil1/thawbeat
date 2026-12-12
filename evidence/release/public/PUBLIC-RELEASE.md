# Thawbeat public release: evidence (2026-12-12, ~08:40 UTC)

All three operations were authorized by the owner. Nothing was posted on X and the hackathon form was not submitted.

| Operation | Result |
|---|---|
| GitHub | https://github.com/Faadil1/thawbeat, public, branch `main`; the reviewed history was pushed unchanged (the first push was `8f7faf1`) |
| Sourcify | `creationMatch: exact_match`, `runtimeMatch: exact_match`, verified 2026-12-12T08:34:12Z, job `81fff618-7a7b-427e-a6b9-d1b29762a6eb`. https://repo.sourcify.dev/84532/0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3 (Base Sepolia Blockscout also shows `FreezeGame`, verified) |
| Vercel | Hobby (free) plan, team `faadil1s-projects`, project `thawbeat`. Production https://thawbeat.vercel.app (deployment `thawbeat-gpjsxjjs2-faadil1s-projects.vercel.app`). Static build from `web/`. No functions, no paid features. |
| Contract | Unchanged: `0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3`, no redeployment |

## Secret checks

- **Full git history** (`git log --all -p`): no GitHub, Slack or AWS tokens, no PEM keys, no personal email, no keystore,
  `.env` or `.local.json` files. The only key-like strings are Anvil's and forge-std's well-known public test keys,
  used in local-only scripts and in library tests. The demo salt appears nowhere in git, and it was revealed
  onchain anyway.
- **Production bundle** as served (`/assets/index-CmGOZNEj.js`, the same file as the local build): it contains only public
  addresses (the contract, the relayer, the NVDA feed and viem chain constants). It has no JWTs, tokens or keys. The two
  "password" matches are viem code that strips credentials from RPC URLs.
- `vercel link` wrote a `VERCEL_OIDC_TOKEN` to `web/.env.local`. It is gitignored (`web/.gitignore`: `.env*.local`) and
  was not committed.
- **Response headers:** `x-content-type-options: nosniff`, `referrer-policy: strict-origin-when-cross-origin`,
  `x-frame-options: DENY`.

## Public URL validation (headless Chromium 1259; desktop 1280×860, mobile 390×844 touch)

Script: `run-public.mjs`. Raw results: `public-observations.json`. Screenshots: `*.png` in this folder.

| Check | Desktop | Mobile |
|---|---|---|
| Title and wordmark | "Thawbeat: when Wall Street sleeps, we play" and THAWBEAT | same |
| Live frozen price | "Frozen · market closed", $127.98, from the Base mainnet feed | same |
| Guest prediction | slider by keyboard to −1.2%, "≈ $126.44 when it wakes", `aria-valuetext` "down 1.2 percent" | same |
| Freeze interaction | "Seal my guess" frosts the guess; "Sealed on this device only" | same |
| Live round link-up | "Make it official: seal it on Base Sepolia… Sealing closes Sun, 5:59 PM EST" (finds live round #1) | same |
| Thaw link | lands `#replay` at the top of the viewport | same |
| Historical thaw | +2.17%, $137.00, "You said +2.00%. Off by 0.17%. 983 points." | same |
| Onchain replay evidence | "played on Base Sepolia as round #2 (marked replay onchain), resolved, settled at +2.17%", 1 revealed guess from the labelled demo wallet; `eth_getLogs` via publicnode returned 200 | same |
| Wallet interface | "Seal it onchain" appears when a provider is present; clicking it calls `eth_requestAccounts`; when the provider declines (test stub, code 4001): "Not sealed onchain: User rejected the request. Your draft is still saved here." | same |
| Horizontal overflow | 0 px | 0 px |
| Smallest text | 12 px | 12 px |
| Console or page errors | none | none |
| Reduced motion | thaw result after 88 ms | not measured |

The wallet check used a scripted test provider that declines every request, so no account, signature or transaction
was involved. A real wallet extension (connecting, switching network, sealing) was **not** tested on the public site.

## Links found on the page

| Link | Result |
|---|---|
| https://basescan.org/address/0x04689a41629776563E6822F76f2e57D148d28513 (mainnet feed) | HTTP 200 with curl. In headless Chromium, Cloudflare's "Just a moment…" check (403). |
| https://sepolia.basescan.org/address/0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3 (contract) | Cloudflare check (403) for both curl and headless Chromium, so not confirmed automatically. The URL format matches the mainnet link, which works. **Owner to click once in a normal browser.** |
| https://thawbeat.vercel.app/#replay | works (in-page jump) |
| Sourcify and GitHub | HTTP 200 |

Not covered: real wallet extensions, Safari/iOS, Firefox, screen readers, physical devices.

## Vercel ↔ GitHub

`vercel link` connected the GitHub repo `Faadil1/thawbeat` with Root Directory `.`. It was set to `web` (framework
Vite, output `dist`) before the first push, so Git pushes to `main` now build the same static app.
