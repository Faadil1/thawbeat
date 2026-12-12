// Browser validation of The Freeze in real Chromium. Records observations; never asserts success it didn't see.
import { chromium } from "/tmp/claude-1000/s/995628276750/scratchpad/pw/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const OUT = process.env.OUT; fs.mkdirSync(OUT, { recursive: true });
const ANVIL = "http://127.0.0.1:8547";
const log = []; const note = (k, v) => { log.push({ k, v }); console.log(k, "=>", typeof v === "string" ? v : JSON.stringify(v)); };
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const DESK = { viewport: { width: 1280, height: 860 } };
const MOB = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const routeSepolia = async (ctx) => ctx.route("https://sepolia.base.org/**", async (r) => {
  const res = await fetch(ANVIL, { method: "POST", headers: { "content-type": "application/json" }, body: r.request().postData() });
  r.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*" }, body: await res.text() });
});
async function page(ctxOpts, url, { setup } = {}) {
  const ctx = await browser.newContext(ctxOpts); if (setup) await setup(ctx);
  const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push("pageerror " + e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await p.goto(url); await p.waitForFunction(() => !document.getElementById("live-tile").classList.contains("is-loading"), null, { timeout: 30000 });
  return { ctx, p, errs };
}
const txt = (p, id) => p.$eval("#" + id, (e) => e.innerText.trim());
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const minFont = (p) => p.evaluate(() => { let m = 99, w = ""; for (const e of document.querySelectorAll("body *")) { if (!e.offsetParent || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue; const s = parseFloat(getComputedStyle(e).fontSize); if (s < m) { m = s; w = e.tagName + "#" + e.id + "." + e.className + ": " + e.textContent.trim().slice(0, 40); } } return { px: m, where: w }; });

// ---- 1. production build, no wallet, desktop + mobile
for (const [name, opts] of [["desktop", DESK], ["mobile", MOB]]) {
  const { ctx, p, errs } = await page(opts, "http://localhost:5199/");
  note(`${name}.live.badge`, await txt(p, "live-badge")); note(`${name}.live.price`, await txt(p, "live-price"));
  note(`${name}.live.line`, await txt(p, "live-line")); note(`${name}.live.proof`, await txt(p, "live-proof"));
  note(`${name}.onchain.box(before seal)`, await txt(p, "onchain").catch(() => "(hidden)"));
  note(`${name}.h-overflow-px`, await overflow(p)); note(`${name}.min-font`, await minFont(p));
  await p.screenshot({ path: `${OUT}/${name}-1-initial.png`, fullPage: true });
  // slider via keyboard
  await p.focus("#guess"); for (let i = 0; i < 5; i++) await p.keyboard.press("ArrowRight");
  note(`${name}.slider.after5Right`, { value: await p.$eval("#guess", e => e.value), out: await txt(p, "guess-out"), price: await txt(p, "guess-price"), valuetext: await p.$eval("#guess", e => e.getAttribute("aria-valuetext")) });
  if (name === "mobile") { const bb = await p.$eval("#guess", e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); await p.touchscreen.tap(bb[0] + bb[2] * 0.25, bb[1] + bb[3] / 2); note("mobile.slider.afterTapAt25%", await txt(p, "guess-out")); }
  await p.click("#seal-btn");
  note(`${name}.sealed.visible`, await p.isVisible("#sealed")); note(`${name}.sealed.value`, await txt(p, "sealed-value"));
  note(`${name}.focus.afterSeal`, await p.evaluate(() => document.activeElement?.id || document.activeElement?.tagName));
  note(`${name}.onchain.box`, await txt(p, "onchain"));
  await p.reload(); await p.waitForTimeout(1500);
  note(`${name}.draft.persistsAfterReload`, { sealed: await p.isVisible("#sealed"), value: await txt(p, "sealed-value"), sliderDisabled: await p.$eval("#guess", e => e.disabled) });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://localhost:5199" });
  await p.click("#challenge-btn"); await p.waitForTimeout(300);
  const clip = await p.evaluate(() => navigator.clipboard.readText().catch(e => "ERR " + e.message));
  note(`${name}.challenge.msg`, await txt(p, "challenge-msg")); note(`${name}.challenge.clipboard`, clip);
  note(`${name}.challenge.leaksGuess`, /\+?0\.5|50 ?bps|\+0\.50/.test(clip));
  await p.screenshot({ path: `${OUT}/${name}-2-sealed.png`, fullPage: true });
  await p.click("#unseal-btn"); note(`${name}.unseal.sliderEnabled`, !(await p.$eval("#guess", e => e.disabled)));
  // replay
  await p.$eval("#rp-guess", (e) => { e.value = "200"; e.dispatchEvent(new Event("input", { bubbles: true })); });
  await p.locator("#replay-tile").scrollIntoViewIfNeeded();
  await p.click("#thaw-btn"); await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/${name}-3-cracking.png` });
  await p.waitForFunction(() => document.getElementById("rp-result").innerText.trim().length > 0, null, { timeout: 8000 });
  note(`${name}.replay.badge`, await txt(p, "rp-badge")); note(`${name}.replay.price`, await txt(p, "rp-price")); note(`${name}.replay.result`, await txt(p, "rp-result"));
  note(`${name}.replay.sectionLabel`, await p.$eval("#replay-title", e => e.closest("section").innerText.split("\n").slice(0, 3).join(" | ")));
  await p.locator("#replay-tile").screenshot({ path: `${OUT}/${name}-4-thawed-tile.png` });
  await p.screenshot({ path: `${OUT}/${name}-5-replay-full.png`, fullPage: true });
  note(`${name}.errors`, errs); await ctx.close();
}

// ---- 2. keyboard order + focus visibility (desktop)
{ const { ctx, p } = await page(DESK, "http://localhost:5199/");
  const order = []; for (let i = 0; i < 14; i++) { await p.keyboard.press("Tab"); order.push(await p.evaluate(() => { const a = document.activeElement; const s = getComputedStyle(a); return `${a.tagName.toLowerCase()}#${a.id || ""}[${(a.getAttribute("aria-label") || a.innerText || "").trim().slice(0, 24)}] outline=${s.outlineStyle}/${s.outlineWidth}`; })); }
  note("keyboard.tabOrder", order);
  // operate everything by keyboard: guess, seal, thaw
  await p.focus("#guess"); await p.keyboard.press("End"); note("keyboard.End", await txt(p, "guess-out"));
  await p.focus("#seal-btn"); await p.keyboard.press("Enter"); note("keyboard.sealByEnter", await p.isVisible("#sealed"));
  await p.focus("#thaw-btn"); await p.keyboard.press("Space");
  await p.waitForFunction(() => document.getElementById("rp-result").innerText.trim().length > 0, null, { timeout: 8000 }).then(() => note("keyboard.thawBySpace", true)).catch(() => note("keyboard.thawBySpace", false));
  await ctx.close(); }

// ---- 3. reduced motion
{ const { ctx, p } = await page({ ...DESK, reducedMotion: "reduce" }, "http://localhost:5199/");
  const t0 = Date.now(); await p.click("#thaw-btn");
  await p.waitForFunction(() => document.getElementById("rp-result").innerText.trim().length > 0, null, { timeout: 8000 });
  note("reducedMotion.msToResult", Date.now() - t0); await ctx.close(); }

// ---- 4. RPC failure (mainnet blocked)
{ const ctx = await browser.newContext(DESK); await ctx.route("https://mainnet.base.org/**", (r) => r.abort());
  const p = await ctx.newPage(); await p.goto("http://localhost:5199/");
  await p.waitForFunction(() => !document.getElementById("live-tile").classList.contains("is-loading"), null, { timeout: 60000 }).catch(() => {});
  note("rpcFail.badge", await txt(p, "live-badge")); note("rpcFail.line", await txt(p, "live-line")); note("rpcFail.price", await txt(p, "live-price"));
  note("rpcFail.canStillSealDraft", await p.isEnabled("#seal-btn"));
  await p.screenshot({ path: `${OUT}/rpcfail.png` }); await ctx.close(); }

fs.writeFileSync(`${OUT}/log-part1.json`, JSON.stringify(log, null, 1));
await browser.close();
