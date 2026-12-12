import { chromium } from "/tmp/claude-1000/s/995628276750/scratchpad/pw/node_modules/playwright-core/index.mjs";
import { execSync } from "node:child_process";
const OUT = process.env.OUT, ANVIL = "http://127.0.0.1:8547", URL_ = "http://localhost:5299/";
const GAME = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const ACCT = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"; // anvil dev account 2 (unlocked on anvil)
const note = (k, v) => console.log(k, "=>", typeof v === "string" ? v : JSON.stringify(v));
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const rpc = async (m, p = []) => (await (await fetch(ANVIL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: m, params: p }) })).json()).result;
async function ctxWith({ wallet, startChain = "0x1", mode = "ok", clockAt } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route("https://sepolia.base.org/**", async (r) => { const res = await fetch(ANVIL, { method: "POST", headers: { "content-type": "application/json" }, body: r.request().postData() }); r.fulfill({ status: 200, contentType: "application/json", body: await res.text() }); });
  await ctx.exposeFunction("__anvil", async (body) => { const res = await fetch(ANVIL, { method: "POST", headers: { "content-type": "application/json" }, body }); return res.text(); });
  if (wallet) await ctx.addInitScript(([acct, startChain, mode]) => {
    let chain = startChain; window.__calls = [];
    const err = (code, message) => Object.assign(new Error(message), { code });
    window.ethereum = { isMetaMask: false, on() {}, removeListener() {}, async request({ method, params }) {
      window.__calls.push(method + (params && method.startsWith("wallet_") ? " " + JSON.stringify(params[0]?.chainId ?? "") : ""));
      if (method === "eth_requestAccounts" || method === "eth_accounts") return [acct];
      if (method === "eth_chainId") return chain;
      if (method === "wallet_switchEthereumChain") { if (mode === "needsAdd" && !window.__added) throw err(4902, "Unrecognized chain"); if (mode === "refuseSwitch") throw err(4001, "User rejected the request."); chain = params[0].chainId; return null; }
      if (method === "wallet_addEthereumChain") { window.__added = true; return null; }
      if (method === "eth_sendTransaction" && mode === "rejectTx") throw err(4001, "User rejected the request.");
      if (chain !== "0x14a34" && method === "eth_sendTransaction") throw err(-32000, "wrong chain");
      const r = JSON.parse(await window.__anvil(JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })));
      if (r.error) throw err(r.error.code, r.error.message); return r.result;
    } };
  }, [ACCT, startChain, mode]);
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  if (clockAt) await p.clock.install({ time: clockAt * 1000 });
  await p.goto(URL_); await p.waitForFunction(() => !document.getElementById("live-tile").classList.contains("is-loading"), null, { timeout: 30000 });
  await p.waitForTimeout(1500); return { ctx, p, errs };
}
const txt = (p, id) => p.$eval("#" + id, (e) => e.innerText.trim());
const sealDraft = async (p, steps) => { if (await p.isVisible("#seal-btn")) { await p.focus("#guess"); for (let i = 0; i < steps; i++) await p.keyboard.press("ArrowRight"); await p.click("#seal-btn"); } };

// A. no wallet, contract configured
{ const { ctx, p } = await ctxWith({}); await sealDraft(p, 3); note("A.noWallet.onchain", await txt(p, "onchain"));
  await p.$eval("#live-proof", e => e.closest("details").open = true); note("A.proofLine", await txt(p, "live-proof"));
  await p.locator("#rp-onchain").scrollIntoViewIfNeeded(); note("A.replayOnchainPanel", await txt(p, "rp-onchain"));
  await p.screenshot({ path: `${OUT}/stand-A-nowallet.png`, fullPage: true }); await ctx.close(); }
// B. wallet user rejects the switch to Base Sepolia
{ const { ctx, p } = await ctxWith({ wallet: true, mode: "refuseSwitch" }); await sealDraft(p, 3); await p.click("#seal-chain"); await p.waitForTimeout(2000);
  note("B.refuseSwitch.onchain", await txt(p, "onchain")); note("B.calls", await p.evaluate(() => window.__calls)); note("B.draftStillSealed", await p.isVisible("#sealed")); await ctx.close(); }
// C. wallet on wrong network; chain unknown -> add then switch; user rejects the tx
{ const { ctx, p } = await ctxWith({ wallet: true, mode: "needsAdd" }); await sealDraft(p, 3);
  await p.evaluate(() => { window.__realMode = 1; }); 
  await ctx.close(); }
{ const { ctx, p } = await ctxWith({ wallet: true, mode: "rejectTx" }); await sealDraft(p, 3); await p.click("#seal-chain"); await p.waitForTimeout(2500);
  note("C.rejectTx.onchain", await txt(p, "onchain")); note("C.calls", await p.evaluate(() => window.__calls));
  note("C.savedSaltBeforeSend(localStorage keys)", await p.evaluate(() => Object.keys(localStorage))); await ctx.close(); }
// D. happy path: wrong network (0x1) -> unknown chain -> add -> switch -> seal onchain
let sealedBps;
{ const { ctx, p, errs } = await ctxWith({ wallet: true, mode: "needsAdd" }); await sealDraft(p, 7); sealedBps = await txt(p, "sealed-value");
  await p.click("#seal-chain"); await p.waitForFunction(() => /Sealed onchain|Not sealed/.test(document.getElementById("onchain").innerText), null, { timeout: 30000 });
  note("D.seal.onchain", await txt(p, "onchain")); note("D.calls", await p.evaluate(() => window.__calls));
  const ls = await p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith("freeze:seal:"))));
  note("D.sealRecord", ls); note("D.errors", errs);
  const entry = execSync(`cast call ${GAME} 'getEntry(uint256,address)((bytes32,int32,bool,bool,uint16))' 1 ${ACCT} --rpc-url ${ANVIL}`).toString().trim();
  note("D.onchainEntry", entry);
  await p.screenshot({ path: `${OUT}/stand-D-sealed.png`, fullPage: true });
  // E. duplicate seal from same wallet after reload
  await p.reload(); await p.waitForTimeout(3000);
  if (await p.isVisible("#seal-chain")) { await p.click("#seal-chain"); await p.waitForTimeout(2500); }
  note("E.duplicate.onchain", await txt(p, "onchain"));
  // F. reveal after the commit deadline (browser clock + chain time moved forward together)
  const r1 = execSync(`cast call ${GAME} 'getRound(uint256)' 1 --rpc-url ${ANVIL}`).toString(); // ensure exists
  const storage = await ctx.storageState(); await ctx.close();
  const chainNow = Number((await rpc("eth_getBlockByNumber", ["latest", false])).timestamp);
  await rpc("evm_increaseTime", [3700]); await rpc("evm_mine");
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, storageState: storage }); await ctx2.close();
  globalThis.__storage = storage; globalThis.__revealAt = chainNow + 3700; }
// F. reveal with the key on this device
{ const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, storageState: globalThis.__storage }); await ctx.close(); }
for (const [label, clearKey] of [["F.lostKey", true], ["G.withKey", false]]) {
  const { ctx, p, errs } = await ctxWith({ wallet: true, startChain: "0x14a34", clockAt: globalThis.__revealAt });
  const st = globalThis.__storage.origins.find(o => o.origin === "http://localhost:5299");
  await p.evaluate(([items, clearKey]) => { for (const { name, value } of items) if (!(clearKey && name.startsWith("freeze:seal:"))) localStorage.setItem(name, value); }, [st.localStorage, clearKey]);
  await p.reload(); await p.waitForTimeout(3000);
  note(`${label}.onchainBox`, await txt(p, "onchain"));
  if (await p.isVisible("#reveal-chain")) { await p.click("#reveal-chain"); await p.waitForFunction(() => /Opened|Couldn't|No seal key/.test(document.getElementById("onchain").innerText), null, { timeout: 30000 }).catch(() => {}); }
  note(`${label}.afterReveal`, await txt(p, "onchain"));
  if (clearKey) {
    const rec = st.localStorage.find(x => x.name.startsWith("freeze:seal:"));
    const fs = await import("node:fs"); const f = `${OUT}/seal-key.json`;
    const wrong = JSON.parse(rec.value); wrong.id = "9"; fs.writeFileSync(f, JSON.stringify(wrong));
    await p.setInputFiles("#seal-file", f); await p.waitForTimeout(300); note("F.wrongKeyFile", await txt(p, "seal-file-msg"));
    const g = `${OUT}/seal-key-good.json`; fs.writeFileSync(g, rec.value); await p.setInputFiles("#seal-file", g); await p.waitForTimeout(300); note("F.keyFileLoaded", await txt(p, "seal-file-msg"));
    await p.click("#reveal-chain"); await p.waitForFunction(() => /Opened|Couldn't/.test(document.getElementById("onchain").innerText), null, { timeout: 30000 }).catch(() => {});
    note("F.revealAfterKeyFile", await txt(p, "onchain"));
    note("F.onchainEntry", execSync(`cast call ${GAME} 'getEntry(uint256,address)((bytes32,int32,bool,bool,uint16))' 1 ${ACCT} --rpc-url ${ANVIL}`).toString().trim());
    await p.screenshot({ path: `${OUT}/stand-F-recovered.png`, fullPage: true }); await ctx.close(); continue;
  } note(`${label}.errors`, errs);
  await p.screenshot({ path: `${OUT}/stand-${label}.png`, fullPage: true }); await ctx.close();
}
note("G.onchainEntryAfterReveal", execSync(`cast call ${GAME} 'getEntry(uint256,address)((bytes32,int32,bool,bool,uint16))' 1 ${ACCT} --rpc-url ${ANVIL}`).toString().trim());
note("D.sealedDraftValue", sealedBps);
await browser.close();
