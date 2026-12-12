// Thawbeat PUBLIC URL pass: https://thawbeat.vercel.app against Base mainnet feed + deployed Base Sepolia contract: deployed Base Sepolia contract + Base mainnet feed, no wallet. Records observations + screenshots.
import { chromium } from "/tmp/claude-1000/s/995628276750/scratchpad/pw/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const OUT = process.env.OUT; fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const res = {};
for (const [name, opts] of [["desktop", { viewport: { width: 1280, height: 860 } }], ["mobile", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const ctx = await browser.newContext(opts); const p = await ctx.newPage(); const errs = []; const logs = [];
  p.on("pageerror", e => errs.push("pageerror " + e.message)); p.on("console", m => m.type() === "error" && errs.push(m.text()));
  p.on("response", async r => { if (/publicnode|sepolia\.base\.org/.test(r.url()) && (r.request().postData() || "").includes("eth_getLogs")) logs.push({ host: new URL(r.url()).host, status: r.status(), n: (() => { try { return JSON.parse("[]").length } catch { return -1 } })() }); });
  const R = res[name] = {};
  await p.goto("https://thawbeat.vercel.app/");
  await p.waitForFunction(() => !document.getElementById("live-tile").classList.contains("is-loading"), null, { timeout: 30000 });
  await p.waitForFunction(() => { const t = document.getElementById("rp-onchain").innerText; return t.trim().length > 0; }, null, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const t = id => p.$eval("#" + id, e => e.innerText.trim()).catch(() => "(missing)");
  R.rpOnchain = await t("rp-onchain"); R.chartLabel = await p.$eval("#rp-onchain .scale span:nth-child(2)", e => e.innerText).catch(() => "(none)"); R.rpOnchainLinks = await p.$$eval("#rp-onchain a", a => a.map(x => x.href));
  R.aboveFold = await p.evaluate(() => [...document.querySelectorAll("h1,#live-price,#guess,#seal-btn")].map(e => ({ id: e.id || e.tagName, bottom: Math.round(e.getBoundingClientRect().bottom), visible: e.getBoundingClientRect().bottom <= innerHeight })));
  await p.screenshot({ path: `${OUT}/${name}-01-first-screen.png` });
  R.wordmark = await t("app").then(x => x.split("\n")[0]); R.title = await p.title();
  R.jump = await p.$eval("a.jump", a => ({ text: a.innerText, h: Math.round(a.getBoundingClientRect().height), visible: a.getBoundingClientRect().bottom <= innerHeight }));
  await p.click("a.jump"); await p.waitForTimeout(1200);
  R.jumpLanded = await p.evaluate(() => { const r = document.getElementById("replay").getBoundingClientRect(); return { top: Math.round(r.top), inView: r.top < innerHeight && r.bottom > 0, hash: location.hash }; });
  await p.screenshot({ path: `${OUT}/${name}-01b-after-thaw-link.png` });
  await p.evaluate(() => scrollTo(0, 0));
  await p.focus("#guess"); for (let i = 0; i < 12; i++) await p.keyboard.press("ArrowLeft");
  R.slider = { out: await t("guess-out"), price: await t("guess-price"), valuetext: await p.$eval("#guess", e => e.getAttribute("aria-valuetext")) };
  await p.click("#seal-btn"); await p.waitForTimeout(400);
  R.draft = { sealed: await t("sealed-value"), onchainBox: await t("onchain") };
  await p.locator("#play").screenshot({ path: `${OUT}/${name}-02-guest-draft-vs-onchain.png` });
  await p.locator("#replay-tile").scrollIntoViewIfNeeded();
  await p.locator("section:has(#replay-tile)").screenshot({ path: `${OUT}/${name}-03-replay-before-thaw.png` });
  await p.$eval("#rp-guess", e => { e.value = "200"; e.dispatchEvent(new Event("input", { bubbles: true })); });
  await p.click("#thaw-btn"); await p.waitForTimeout(350);
  await p.locator("#replay-tile").screenshot({ path: `${OUT}/${name}-04-thaw-in-progress.png` });
  await p.waitForFunction(() => document.getElementById("rp-result").innerText.trim().length > 0, null, { timeout: 8000 });
  R.replayResult = await t("rp-result");
  await p.locator("section:has(#replay-tile)").screenshot({ path: `${OUT}/${name}-05-thawed-with-onchain-evidence.png` });
  await p.screenshot({ path: `${OUT}/${name}-06-full-page.png`, fullPage: true });
  R.overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  R.minFont = await p.evaluate(() => { let m = 99, w = ""; for (const e of document.querySelectorAll("body *")) { if (!e.offsetParent || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue; const s = parseFloat(getComputedStyle(e).fontSize); if (s < m) { m = s; w = e.tagName + ": " + e.textContent.trim().slice(0, 40); } } return { px: m, where: w }; });
  R.tapTargets = await p.evaluate(() => [...document.querySelectorAll("button,a,input,summary")].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return { el: (e.id || e.tagName) + ":" + (e.innerText || "").slice(0, 20), h: Math.round(r.height) }; }).filter(x => x.h < 24));
  R.allLinks = await p.$$eval("a[href]", as => [...new Set(as.map(a => a.href))]);
  R.getLogs = logs; R.errors = errs; await ctx.close();
  // Wallet connection interface with an injected test provider that declines every request (no signing possible).
  { const c2 = await browser.newContext(opts); await c2.addInitScript(() => { window.__calls = []; window.ethereum = { request: async (a) => { window.__calls.push(a.method); const e = new Error("User rejected the request."); e.code = 4001; throw e; } }; });
    const q = await c2.newPage(); const e2 = []; q.on("pageerror", e => e2.push(e.message));
    await q.goto("https://thawbeat.vercel.app/"); await q.waitForFunction(() => !document.getElementById("live-tile").classList.contains("is-loading"), null, { timeout: 30000 }); await q.waitForTimeout(1500);
    await q.click("#seal-btn"); await q.waitForTimeout(600);
    R.wallet = { buttonText: await q.$eval("#seal-chain", b => b.innerText).catch(() => "(no seal-chain button)") };
    await q.click("#seal-chain").catch(() => {}); await q.waitForTimeout(1500);
    R.wallet.afterClick = await q.$eval("#onchain", e => e.innerText.trim()); R.wallet.providerCalls = await q.evaluate(() => window.__calls);
    R.wallet.draftKept = await q.$eval("#sealed-value", e => e.innerText); R.wallet.pageErrors = e2;
    await q.locator("#play").screenshot({ path: `${OUT}/${name}-07-wallet-declined.png` }); await c2.close(); }
}
// keyboard-only order + reduced motion (desktop)
{ const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, reducedMotion: "reduce" }); const p = await ctx.newPage();
  await p.goto("https://thawbeat.vercel.app/"); await p.waitForFunction(() => !document.getElementById("live-tile").classList.contains("is-loading"));
  const order = []; for (let i = 0; i < 12; i++) { await p.keyboard.press("Tab"); order.push(await p.evaluate(() => { const e = document.activeElement; return (e.id || e.tagName) + (e.innerText ? ":" + e.innerText.trim().slice(0, 18) : ""); })); }
  res.keyboardOrder = order;
  await p.$eval("#rp-guess", e => { e.value = "200"; e.dispatchEvent(new Event("input", { bubbles: true })); });
  const t0 = Date.now(); await p.click("#thaw-btn"); await p.waitForFunction(() => document.getElementById("rp-result").innerText.trim().length > 0); res.reducedMotionResultMs = Date.now() - t0;
  await ctx.close(); }
fs.writeFileSync(`${OUT}/public-observations.json`, JSON.stringify(res, null, 2)); console.log(JSON.stringify(res, null, 2));
await browser.close();
