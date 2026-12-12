import type { Address, Hex } from "viem";
import {
  FEEDS,
  GAME_ADDRESS,
  connect,
  explorer,
  getEntry,
  hasWallet,
  listRounds,
  newSalt,
  readFeed,
  revealOnchain,
  revealedPredictions,
  sealOnchain,
  type FeedRead,
  type GameRound,
} from "./chain";
import { STATE_COPY, actualBps, classify, formatAge, formatBps, pointsFor, type FeedState } from "./feed";
import replayAnchor from "./data/nvda-2026-12-04-anchor.json";
import replayThaw from "./data/nvda-2026-12-04-thaw.json";

const SYMBOL = "NVDAc" as const;
const DEMO_WALLETS = new Set(
  String(import.meta.env.VITE_DEMO_WALLETS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);
const REPLAY_ROUND = import.meta.env.VITE_REPLAY_ROUND ? BigInt(import.meta.env.VITE_REPLAY_ROUND) : null;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const usd = (answer: bigint, decimals: number) =>
  (Number(answer) / 10 ** decimals).toLocaleString("en-US", { style: "currency", currency: "USD" });
const etTime = (unix: number) =>
  new Date(unix * 1000).toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
const now = () => Math.floor(Date.now() / 1000);

// ------------------------------------------------------------------ live tile

let live: FeedRead | null = null;
let liveState: FeedState = "RPC_FAILURE";
let liveRound: GameRound | null = null;

async function loadLive() {
  const tile = $("live-tile");
  try {
    live = await readFeed(SYMBOL);
    liveState = classify(live.updatedAt, live.pendingMultiplierAt, now()).state;
  } catch {
    live = null;
    liveState = "RPC_FAILURE";
  }
  tile.classList.remove("is-loading", "frozen", "state-live", "state-warn");
  const copy = STATE_COPY[liveState];
  $("live-badge").textContent = copy.badge;
  $("live-line").textContent = copy.line;
  if (!live) {
    $("live-price").textContent = "—";
    $("live-meta").textContent = "";
    tile.classList.add("state-warn");
    updateSealAvailability();
    return;
  }
  $("live-price").textContent = usd(live.answer, live.decimals);
  const age = now() - live.updatedAt;
  if (liveState === "FROZEN_SCHEDULED_CLOSURE") {
    tile.classList.add("frozen");
    $("live-meta").textContent =
      `Frozen for ${formatAge(age)}. Usually wakes around Sun 8:00 PM ET, when overnight trading opens. Not guaranteed.`;
  } else if (liveState === "FROZEN_CORPORATE_ACTION") {
    tile.classList.add("frozen", "state-warn");
    $("live-meta").textContent = `No update for ${formatAge(age)}.`;
  } else if (liveState === "STALE_UNEXPECTED") {
    tile.classList.add("state-warn");
    $("live-meta").textContent = `No update for ${formatAge(age)}.`;
  } else {
    tile.classList.add("state-live");
    $("live-meta").textContent = `Updated ${formatAge(age)} ago.`;
  }
  const f = FEEDS[SYMBOL];
  $("live-proof").innerHTML =
    `Feed <a href="${explorer.mainnetAddress(f.feed)}" target="_blank" rel="noopener">${f.feed}</a> ("${live.description}") on Base mainnet · ` +
    `round ${live.roundId} · updated ${new Date(live.updatedAt * 1000).toISOString()} · read at block ${live.block}`;
  updateGuessPrice();
  await loadLiveRound();
  updateSealAvailability();
}

async function loadLiveRound() {
  liveRound = null;
  if (!GAME_ADDRESS || !live) return;
  try {
    const rounds = await listRounds();
    liveRound =
      rounds.find((r) => !r.params.replay && r.params.anchor.roundId === live!.roundId) ?? null;
  } catch {
    liveRound = null;
  }
}

// ------------------------------------------------------------------ guessing + sealing

const guess = $<HTMLInputElement>("guess");
const draftKey = () => (live ? `freeze:draft:${SYMBOL}:${live.roundId}` : "");
const sealKey = (id: bigint, a: string) => `freeze:seal:${GAME_ADDRESS}:${id}:${a.toLowerCase()}`;

function updateGuessPrice() {
  const bps = Number(guess.value);
  guess.setAttribute("aria-valuetext", spoken(bps));
  $("guess-out").textContent = formatBps(bps).replace(/(\.\d)\d%$/, "$1%");
  if (live) {
    const implied = (live.answer * BigInt(10_000 + bps)) / 10_000n;
    $("guess-price").textContent = `≈ ${usd(implied, live.decimals)} when it wakes`;
  }
}
guess.addEventListener("input", updateGuessPrice);
const spoken = (bps: number) => (bps === 0 ? "no change" : `${bps > 0 ? "up" : "down"} ${(Math.abs(bps) / 100).toFixed(1)} percent`);

function updateSealAvailability() {
  const btn = $<HTMLButtonElement>("seal-btn");
  const open = liveState === "FROZEN_SCHEDULED_CLOSURE";
  btn.disabled = !open;
  btn.textContent = open ? "Seal my guess" : "Sealing opens when the market closes";
  const saved = draftKey() && localStorage.getItem(draftKey());
  if (saved) showSealed(JSON.parse(saved).bps);
}

$("seal-btn").addEventListener("click", () => {
  const bps = Number(guess.value);
  localStorage.setItem(draftKey(), JSON.stringify({ bps, at: now() }));
  showSealed(bps);
  $("sealed").focus();
});

$("unseal-btn").addEventListener("click", () => {
  localStorage.removeItem(draftKey());
  $("sealed").hidden = true;
  $("seal-btn").hidden = false;
  guess.disabled = false;
  guess.focus();
});

function showSealed(bps: number) {
  guess.value = String(bps);
  updateGuessPrice();
  guess.disabled = true;
  $("seal-btn").hidden = true;
  $("sealed").hidden = false;
  $("sealed-value").textContent = formatBps(bps);
  renderOnchain(bps);
}

function renderOnchain(bps: number) {
  const box = $("onchain");
  if (!GAME_ADDRESS) {
    box.innerHTML = `Onchain sealing isn't available in this build.`;
    return;
  }
  if (!liveRound) {
    box.innerHTML = `This weekend's onchain round hasn't been published yet. Your draft stays on this device.`;
    return;
  }
  const r = liveRound;
  const closes = Number(r.params.commitDeadline);
  const revealUntil = Number(r.params.revealDeadline);
  const status = Number(r.state.status);
  if (status === 3) {
    box.innerHTML = `This round was cancelled under the published rules. Nothing to score.`;
    return;
  }
  if (now() <= closes) {
    box.innerHTML =
      `<p>Make it official: seal it on Base Sepolia, a free test network. Sealing closes ${etTime(closes)}.</p>` +
      (hasWallet()
        ? `<button id="seal-chain" class="ghost">Seal it onchain</button>`
        : `<p class="help">Needs a browser wallet with a little Base Sepolia test ETH (free from a faucet).</p>`);
    $("seal-chain")?.addEventListener("click", () => sealChain(r.id, bps));
  } else if (now() <= revealUntil) {
    box.innerHTML =
      `<p>Sealing is closed. If you sealed onchain, open your seal now.</p><button id="reveal-chain" class="ghost">Open my seal</button>` +
      keyLoader();
    $("reveal-chain")?.addEventListener("click", () => revealChain(r.id));
    wireKeyLoader(r.id);
  } else {
    box.innerHTML = `The reveal window for this round has ended.`;
  }
}

async function sealChain(id: bigint, bps: number) {
  const box = $("onchain");
  try {
    box.innerHTML = `Connecting wallet…`;
    const { wallet, account } = await connect();
    const existing = await getEntry(id, account);
    if (existing.commitment !== "0x" + "0".repeat(64)) {
      box.innerHTML = `This wallet already sealed a guess for this round.`;
      return;
    }
    const salt = newSalt();
    // Save the secret BEFORE sending, so a closed tab can't lose it.
    localStorage.setItem(sealKey(id, account), JSON.stringify({ bps, salt, account, id: String(id) }));
    box.innerHTML = `Confirm in your wallet…`;
    const { hash } = await sealOnchain(wallet, account, id, bps, salt);
    const rec = { bps, salt, account, id: String(id), tx: hash };
    localStorage.setItem(sealKey(id, account), JSON.stringify(rec));
    const blob = URL.createObjectURL(new Blob([JSON.stringify(rec, null, 1)], { type: "application/json" }));
    box.innerHTML =
      `<p class="ok">Sealed onchain ✓ <a href="${explorer.tx(hash)}" target="_blank" rel="noopener">view transaction</a></p>` +
      `<p class="help">Your guess is hidden until you open it. Keep this device, or <a href="${blob}" download="freeze-seal-${id}.json">download your seal key</a>; you need it to open your seal.</p>`;
  } catch (e) {
    box.innerHTML = `Not sealed onchain: ${firstLine(e)}. Your draft is still saved here.`;
  }
}

const keyLoader = () =>
  `<p class="help"><label for="seal-file">Sealed on another device? Load your seal key file:</label> ` +
  `<input id="seal-file" type="file" accept="application/json,.json" /></p><p id="seal-file-msg" class="help" role="status"></p>`;

function wireKeyLoader(id: bigint) {
  $<HTMLInputElement>("seal-file")?.addEventListener("change", async (ev) => {
    const msg = $("seal-file-msg");
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const rec = JSON.parse(await file.text()) as { bps: number; salt: string; account: string; id: string };
      if (String(rec.id) !== String(id)) throw new Error(`that key is for round #${rec.id}, not #${id}`);
      if (!/^0x[0-9a-fA-F]{64}$/.test(rec.salt) || !Number.isInteger(rec.bps)) throw new Error("that file isn't a seal key");
      localStorage.setItem(sealKey(id, rec.account), JSON.stringify(rec));
      msg.textContent = `Seal key loaded for ${rec.account.slice(0, 6)}…${rec.account.slice(-4)}. Now open your seal.`;
    } catch (e) {
      msg.textContent = `Couldn't use that file: ${(e as Error).message}.`;
    }
  });
}

const firstLine = (e: unknown) => (e as Error).message.split("\n")[0].replace(/\.$/, "");

async function revealChain(id: bigint) {
  const box = $("onchain");
  try {
    const { wallet, account } = await connect();
    const entry = await getEntry(id, account);
    if (entry.revealed) {
      box.innerHTML = `<p class="ok">Already opened ✓ Your sealed guess was ${formatBps(Number(entry.predictionBps))}.</p>`;
      return;
    }
    const raw = localStorage.getItem(sealKey(id, account));
    if (!raw) {
      box.innerHTML =
        `<p>No seal key for this wallet on this device. If you downloaded it when you sealed, load it, then open your seal.</p>` +
        keyLoader() +
        `<button id="reveal-chain" class="ghost">Open my seal</button>`;
      wireKeyLoader(id);
      $("reveal-chain")?.addEventListener("click", () => revealChain(id));
      return;
    }
    const rec = JSON.parse(raw) as { bps: number; salt: Hex };
    const hash = await revealOnchain(wallet, account as Address, id, rec.bps, rec.salt);
    box.innerHTML = `<p class="ok">Opened ✓ <a href="${explorer.tx(hash)}" target="_blank" rel="noopener">view transaction</a></p>`;
  } catch (e) {
    box.innerHTML = `Couldn't open the seal: ${firstLine(e)}.`;
  }
}

$("challenge-btn").addEventListener("click", async () => {
  const closes = liveRound ? ` before ${etTime(Number(liveRound.params.commitDeadline))}` : "";
  const text = `I sealed my guess for where NVIDIA's frozen price wakes up. Seal yours${closes}: ${location.origin}${location.pathname}`;
  try {
    await navigator.clipboard.writeText(text);
    $("challenge-msg").textContent = "Challenge copied. Your number isn't in it; it stays sealed.";
  } catch {
    $("challenge-msg").textContent = text;
  }
});

// ------------------------------------------------------------------ historical replay

const A = BigInt(replayAnchor.anchorRound.answer);
const T = BigInt(replayThaw.thawRound.answer);
const DEC = replayAnchor.decimals;
const ACTUAL = actualBps(A, T);
const rpGuess = $<HTMLInputElement>("rp-guess");

$("rp-anchor-price").textContent = usd(A, DEC);
$("rp-price").textContent = usd(A, DEC);
rpGuess.addEventListener("input", () => {
  $("rp-out").textContent = formatBps(Number(rpGuess.value)).replace(/(\.\d)\d%$/, "$1%");
  rpGuess.setAttribute("aria-valuetext", spoken(Number(rpGuess.value)));
});

$("thaw-btn").addEventListener("click", () => {
  const tile = $("replay-tile");
  const btn = $<HTMLButtonElement>("thaw-btn");
  if (tile.classList.contains("thawed")) {
    tile.classList.remove("thawed", "cracking");
    tile.classList.add("frozen");
    $("rp-price").textContent = usd(A, DEC);
    $("rp-badge").textContent = "Frozen 50h · Dec 4–7";
    $("rp-result").innerHTML = "";
    rpGuess.disabled = false;
    btn.textContent = "Thaw it";
    return;
  }
  rpGuess.disabled = true;
  btn.disabled = true;
  tile.classList.add("cracking");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  setTimeout(() => {
    tile.classList.remove("frozen");
    tile.classList.add("thawed");
    $("rp-badge").textContent = "Woke up Sun 8:00 PM ET";
    const start = performance.now();
    const dur = reduce ? 0 : 1200;
    const step = (t: number) => {
      const k = dur ? Math.min(1, (t - start) / dur) : 1;
      const eased = 1 - Math.pow(1 - k, 3);
      const v = A + ((T - A) * BigInt(Math.round(eased * 1000))) / 1000n;
      $("rp-price").textContent = usd(v, DEC);
      if (k < 1) requestAnimationFrame(step);
      else showReplayResult();
    };
    requestAnimationFrame(step);
  }, reduce ? 0 : 700);
});

function showReplayResult() {
  const mine = Number(rpGuess.value);
  const { errorBps, points } = pointsFor(mine, ACTUAL);
  const el = $("rp-result");
  el.innerHTML =
    `<p class="big">${formatBps(ACTUAL)}</p>` +
    `<p>It woke up at ${usd(T, DEC)} on the first update after the freeze.</p>` +
    `<p class="score">You said ${formatBps(mine)}. Off by ${(errorBps / 100).toFixed(2)}%. <strong>${points} points.</strong></p>`;
  const btn = $<HTMLButtonElement>("thaw-btn");
  btn.disabled = false;
  btn.textContent = "Freeze it again";
}

async function loadReplayOnchain() {
  const box = $("rp-onchain");
  if (!GAME_ADDRESS || REPLAY_ROUND === null) {
    box.textContent = "";
    return;
  }
  try {
    const rounds = await listRounds();
    const r = rounds.find((x) => x.id === REPLAY_ROUND);
    if (!r || !r.params.replay) return;
    const preds = await revealedPredictions(r.id);
    const demo = preds.filter((p) => DEMO_WALLETS.has(p.player.toLowerCase())).length;
    const statusName = ["", "open", "resolved", "cancelled"][Number(r.state.status)];
    let html =
      `<p>This replay was also played on Base Sepolia as <a href="${explorer.address(GAME_ADDRESS)}" target="_blank" rel="noopener">round #${r.id}</a> (marked <em>replay</em> onchain), ${statusName}` +
      (Number(r.state.status) === 2 ? `, settled at ${formatBps(Number(r.state.actualBps))}.` : ".") +
      `</p>`;
    if (preds.length) {
      html +=
        `<p>${preds.length} revealed ${preds.length === 1 ? "guess" : "guesses"} onchain` +
        (demo ? ` (${demo} from the builder's labelled demo wallets)` : "") +
        `:</p>` +
        histogram(preds.map((p) => p.bps), Number(r.state.actualBps));
    } else {
      html += `<p>No one has revealed a guess on that round yet.</p>`;
    }
    box.innerHTML = html;
  } catch {
    box.textContent = "Couldn't read the onchain replay round right now.";
  }
}

function histogram(values: number[], truth: number): string {
  const buckets = new Array(21).fill(0);
  const idx = (bps: number) => Math.max(0, Math.min(20, Math.round(bps / 100) + 10));
  values.forEach((v) => buckets[idx(v)]++);
  const max = Math.max(1, ...buckets);
  const bars = buckets
    .map((n, i) => `<span class="${i === idx(truth) ? "truth" : ""}" style="height:${(n / max) * 100}%" title="${i - 10}%: ${n}"></span>`)
    .join("");
  return `<div class="dist" role="img" aria-label="Distribution of revealed guesses from -10% to +10%; the highlighted bar is where it actually woke up">${bars}</div><div class="scale"><span>−10%</span><span>highlighted = woke up ${formatBps(truth)} · height = guesses</span><span>+10%</span></div>`;
}

// ------------------------------------------------------------------ boot

updateGuessPrice();
loadLive();
loadReplayOnchain();
setInterval(loadLive, 60_000);
