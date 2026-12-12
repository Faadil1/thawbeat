# Thawbeat release checklist

**Executed 2026-12-12 with owner authorization:** GitHub https://github.com/Faadil1/thawbeat (public) · Sourcify exact
match https://repo.sourcify.dev/84532/0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3 · Vercel (Hobby) https://thawbeat.vercel.app.
Public-URL validation: `evidence/release/public/PUBLIC-RELEASE.md`. Not done: X post, hackathon form.

State at preparation (2026-12-12): local repo only, no remote. FreezeGame is deployed on Base Sepolia at
`0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3`; live round #1 open, historical replay #2 resolved.

## 1. GitHub publication

- [ ] Owner approves publication of the repository as public.
- [ ] Author identity: new commits use the GitHub account's noreply address
      `Faadil1 <190917005+Faadil1@users.noreply.github.com>` (from `gh api user`). The first five commits carry the
      placeholder `faadil <noreply@users.noreply.github.com>`; they are left as-is because the evidence cites commit
      `9289aae` as the reviewed and deployed source. Rewriting them would change that hash.
- [ ] Re-run the secret scan (done before commit `9c6cd05`: only forge-std library text, Anvil's public dev key in
      local-only scripts and a throwaway local keystore password matched). `deployments/*.local.json` (the demo salt)
      is gitignored.
- [ ] `gh repo create Faadil1/thawbeat --public --source ~/src/the-freeze --remote origin --push` (the local folder keeps
      its working name; the public repository is `thawbeat`)
- [ ] Open the repo page and check README renders, `evidence/` is present and no `.local.json` file is listed.

## 2. Contract source verification (Sourcify, no API key)

Publishes the contract source and metadata. The standard-JSON input was generated locally (1 source, solc 0.8.28,
optimizer 200, via-IR, cancun) without submitting anything.

```
cd ~/src/the-freeze/contracts
forge verify-contract 0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3 src/FreezeGame.sol:FreezeGame \
  --chain 84532 --verifier sourcify \
  --constructor-args $(cast abi-encode "c(address)" 0x6B07B966647A32e90deDa848f474f185135Cc052) --watch
```

Then check https://repo.sourcify.dev/84532/0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3 and the contract tab on
https://sepolia.basescan.org/address/0x539b5d6998328Cd916b0F4755E86958d2EC27Dc3.

## 3. Frontend on Vercel

- Project root directory: `web`. `web/vercel.json` sets framework Vite, `npm ci`, `npm run build`, output `dist`,
  and basic security headers.
- Build settings are public and committed in `web/.env.production` (contract address, deploy block, replay round
  #2, the labelled demo wallet). No secrets, no server, no environment variables to add in the dashboard.
- The browser reads `mainnet.base.org`, `sepolia.base.org` and `base-sepolia-rpc.publicnode.com` (event history),
  all with CORS `*`.
- [ ] Owner approves a public deployment, then either imports the GitHub repo in the Vercel dashboard (root `web`)
      or runs `cd ~/src/the-freeze/web && npx vercel --prod` from their own logged-in account.
- [ ] After deploy: run `evidence/release/run-final.mjs` against the hosted URL (replace `http://localhost:5201/`) and
      check the live tile, the onchain replay panel and no console errors on desktop and mobile.

Static hosting cannot run the relay. Resolving live round #1 needs the owner's keystore on their machine, between
the thaw (expected Mon Dec 14 ~01:00 UTC) and the resolve deadline (Mon Dec 14 23:00 UTC); otherwise anyone can
expire it under the published rules.

## 4. Submission (owner)

- [ ] Record the demo video (script in `SUBMISSION.md`).
- [ ] Post on X tagging @buildonbase with the video, hosted URL and repo URL.
- [ ] Submit the form (draft answers in `SUBMISSION.md`) before 2026-12-12 23:59 UTC.
