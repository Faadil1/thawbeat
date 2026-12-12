# Base Sepolia deployment — independent verification (2026-12-12, ~08:00 UTC)

Everything below was read back from the public Base Sepolia RPC (`https://sepolia.base.org`, chain id 84532)
after the owner ran `scripts/sepolia.sh` (unchanged) through `password-wrapper.sh`. No keystore was used for
verification. Base Sepolia is a test network; no real funds were involved.

## Funding (Ethereum Sepolia → Base Sepolia, owner-signed)

| | |
|---|---|
| Bridge tx | `0x447737c01f1ef8503fcde515edfd9dbcb6d569a82558a3f4f61a89d7d10f4f39` (Ethereum Sepolia, chain 11155111, block 12320976, status success) |
| From → To | `0x6B07B966647A32e90deDa848f474f185135Cc052` → L1StandardBridge `0xfd0Bf71F60660E2f608ed56e1659C450eB113120` (address from docs.base.org; onchain: `otherBridge()` = `0x4200…0010`, messenger's portal = `0x49f5…9e85` as documented, Base Sepolia bridge's `otherBridge()` points back) |
| Call / value | `depositETH(200000, 0x)` · exactly 0.1 ETH (`100000000000000000` wei) |
| Arrived | Base Sepolia balance 0.1 test ETH before deployment |

## Transactions (all from the relayer `0x6B07…C052`, chain id 0x14a34 = 84532, status success)

The relayer's Base Sepolia nonce is 6, so these are the only transactions it has sent.

| Step | Tx | Block |
|---|---|---|
| Deploy FreezeGame | `0xd08ef54405fa6a2a87aa2af8d10e81a82ac63b64d1637d20f942b92f31c96798` (contractAddress `0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3`) | 70702515 |
| Create live round #1 | `0x9a24a7e3d8c969c3dfe2488e898268c85a406b32a3ed20414c251e87fd64fe61` | 70702527 |
| Create historical replay round #2 | `0x973ef389e0839fb16d48ef3b8ac98d21c9ed1f08ebf79620a547f1c22d788b22` | 70702536 |
| Builder demo seal on #2 | `0x84c10e4d5f979b8d69d648aabd1f39e9f3e742b09e5994d475b260ee29cc6d8f` | 70702543 |
| Resolve #2 with historical thaw | `0x922a9b1e209164795e7de85c55b8045fd19b51fe90cb86d8ad49670a81808828` | 70703464 |
| Builder demo reveal on #2 | `0x84f15f2f876639d7d4874a1904704a98d1c49e98a414605db277e3867582785f` | 70703467 |

## Bytecode

- The deploy transaction's input is byte-for-byte the compiled artifact `contracts/out/FreezeGame.sol/FreezeGame.json`
  creation bytecode + ABI-encoded relayer `0x6B07…C052`.
- Runtime code at `0x539b…7Dc3` (16,291 hex chars, keccak `0x93fb5ba719b3910ac4581ca7eda5b07fd2d271b3527a89a55bae60627ca608da`)
  is identical to the runtime code of the same artifact deployed on a local chain with the same relayer.
- The artifact's metadata source hash for `src/FreezeGame.sol` (`0x9d07beed…02dd`) equals keccak of the file at commit
  `9289aae` (solc 0.8.28, optimizer 200 runs, via-IR). This is the code covered by `evidence/review/`.
- Explorer source verification has **not** been done (it publishes source; needs owner authorization).

## Contract state

| Check | Result |
|---|---|
| `relayer()` (immutable) | `0x6B07B966647A32e90deDa848f474f185135Cc052` |
| `roundCount()` | 2 |
| Round #1 params | source chain 8453, feed `0x04689a41629776563E6822F76f2e57D148d28513`, 8 decimals, symbol `NVDAc`, **replay = false**, anchor round `36893488147419105746` answer 12797880785 ($127.97880785) updatedAt 1797023428, evidence hash `0x330caae4…bf04` (= keccak of `evidence/live/nvda-anchor-2514.json`), freeze cutoff / commit deadline 1797202740 (Sun Dec 13 22:59 UTC), resolve deadline 1797289200 (Mon Dec 14 23:00 UTC), reveal deadline 1797382800 (Wed Dec 16 01:00 UTC) |
| Round #1 state | status 1 = **Open**, actualBps 0, commits 0, reveals 0, no thaw. **Unresolved; no outcome exists yet.** |
| `liveGameForAnchor(8453, feed, 36893488147419105746)` | 1 (one live game for this freeze) |
| Round #2 params | same feed/symbol, **replay = true**, anchor round `36893488147419105462` answer 13407948788 ($134.08), evidence hash `0x3f1f34de…263c` (= keccak of `evidence/replay/nvda-2026-12-04-anchor.json`), freeze cutoff 1796511708 (in the past, as required for replays) |
| Round #2 state | status 2 = **Resolved**, actualBps **217**, commits 1, reveals 1, thaw round `…5463` (= anchor + 1) answer 13699588251 ($136.99588251), thaw evidence hash `0x6456eaf5…bfc8` (= keccak of `evidence/replay/nvda-2026-12-04-thaw.json`) |
| Move arithmetic | (13699588251 − 13407948788) × 10000 / 13407948788 = 217 bps (truncated) |
| Round #2 entry for `0x6B07…C052` | commitment `0x757ac5d8…1857` = `commitmentFor(2, 0x6B07…C052, 200, salt)` recomputed from the locally kept salt; prediction 200 bps; revealed true; scored true; **983 points** |
| `pointsFor(200, 217)` | error 17 bps, 983 points |
| `stats(0x6B07…C052)` | 0 / 0 / 0 / 0 / 0 — the replay did not touch player statistics |
| Round #1 entry for `0x6B07…C052` | empty (the builder has not sealed in the live round) |

## Password handling

The wrapper read the password hidden from the terminal into a 0600 file inside a 0700 `mktemp -d /dev/shm/freeze.*`
directory under `umask 077`, with tracing off, and removed it on exit. After the run, `/dev/shm` contains no
`freeze.*` entry. `runbook-output.log` contains no password and no salt (checked by search).

## Frontend against the deployed contract (real Chromium, desktop 1280×860 and mobile 390×844, no wallet)

Configured build (`VITE_FREEZE_GAME`, `VITE_FREEZE_DEPLOY_BLOCK=70702515`, `VITE_REPLAY_ROUND=2`,
`VITE_DEMO_WALLETS=0x6B07…C052`), served locally; it reads Base mainnet and Base Sepolia public RPCs directly.
Observations: `real-chain-observations.json`, screenshots in this folder.

- Live tile: "Frozen · market closed", $127.98, proof line with mainnet feed, round …5746, block — both viewports.
- After a local draft, the page finds live round #1 on the deployed contract by its anchor and offers
  "Make it official: seal it on Base Sepolia … Sealing closes Sun, 5:59 PM EST" (no wallet: faucet hint).
- Local replay: +2.17%, $137.00, "You said +2.00%. Off by 0.17%. 983 points." — matches round #2 onchain.
- No horizontal overflow on either viewport.
- **Defect found:** the onchain replay cross-reference shows "Couldn't read the onchain replay round right now."
  `revealedPredictions()` calls `eth_getLogs` from the deploy block; `sepolia.base.org` rejects it with HTTP 413,
  `-32614 "eth_getLogs is limited to a 200 range"`. Only that panel is affected; it fails closed with an honest
  message. Not fixed (code changes were not authorized at this stage).

Not covered here: a real wallet extension sealing on Base Sepolia, Safari/iOS/Firefox, screen readers.

## Update: replay panel RPC fix (owner-approved)

`web/src/chain.ts` now reads event history (`revealedPredictions`) through `https://base-sepolia-rpc.publicnode.com`
(no 200-block `eth_getLogs` cap; CORS `*`); contract state reads stay on `sepolia.base.org`. Frontend-only change;
the contract is unchanged, so no redeployment. Re-tested in real Chromium on desktop and mobile against the deployed
contract (`evidence/release/final-observations.json`): the `eth_getLogs` request returns 200 and the panel shows
"This replay was also played on Base Sepolia as round #2 (marked replay onchain), resolved, settled at +2.17%.
1 revealed guess onchain (1 from the builder's labelled demo wallets)" with the histogram; no console errors.
Regression after the change: forge 22/22, relay 10/10, web 6/6, build OK, local e2e PASS (983 points).
