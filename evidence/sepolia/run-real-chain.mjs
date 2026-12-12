// Real-chain browser check: configured build vs deployed Base Sepolia contract + Base mainnet feed. No wallet. Records what it sees.
import { chromium } from "/tmp/claude-1000/s/995628276750/scratchpad/pw/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const OUT = process.env.OUT; fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const res = {};
for (const [name, opts] of [["desktop", { viewport: { width: 1280, height: 860 } }], ["mobile", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const ctx = await browser.newContext(opts); const p = await ctx.newPage(); const errs = []; const rpc = new Set();
  p.on("pageerror", e => errs.push("pageerror " + e.message)); p.on("console", m => m.type() === "error" && errs.push(m.text()));
  p.on("request", r => { const u = new URL(r.url()); if (u.host !== "localhost:5201") rpc.add(u.host); });
  const t0 = Date.now(); await p.goto("http://localhost:5201/");
  await p.waitForFunction(() => !document.getElementById("live-tile").classList.contains("is-loading"), null, { timeout: 30000 });
  const tLive = Date.now() - t0;
  await p.waitForFunction(() => document.getElementById("rp-onchain").innerText.trim().length > 0 && !/loading|reading/i.test(document.getElementById("rp-onchain").innerText), null, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(2500);
  const t = id => p.$eval("#" + id, e => e.innerText.trim()).catch(() => "(missing)");
  const r = res[name] = { msToLiveTile: tLive, badge: await t("live-badge"), price: await t("live-price"), line: await t("live-line"), meta: await t("live-meta"), proof: await t("live-proof"), onchain: await t("onchain"), replayTitle: await t("replay-title"), rpOnchain: await t("rp-onchain") };
  r.hosts = [...rpc]; r.overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  r.links = await p.$$eval("a[href]", as => as.map(a => a.href).filter(h => /basescan|sepolia/.test(h)));
  r.firstScreenText = await p.evaluate(() => document.body.innerText.slice(0, 400));
  await p.screenshot({ path: `${OUT}/${name}-real-1-top.png` });
  await p.screenshot({ path: `${OUT}/${name}-real-2-full.png`, fullPage: true });
  await p.$eval("#rp-guess", e => { e.value = "200"; e.dispatchEvent(new Event("input", { bubbles: true })); });
  await p.locator("#replay-tile").scrollIntoViewIfNeeded(); await p.click("#thaw-btn");
  await p.waitForFunction(() => document.getElementById("rp-result").innerText.trim().length > 0, null, { timeout: 8000 });
  r.replayResult = await t("rp-result"); r.rpBadge = await t("rp-badge");
  await p.locator("#replay-tile").screenshot({ path: `${OUT}/${name}-real-3-thawed.png` });
  r.errors = errs; await ctx.close();
}
fs.writeFileSync(`${OUT}/real-chain-observations.json`, JSON.stringify(res, null, 2)); console.log(JSON.stringify(res, null, 2));
await browser.close();
