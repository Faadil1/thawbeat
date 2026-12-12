import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  parseAbi,
  type Address,
  type Hex,
  type WalletClient,
} from "viem";
import { base, baseSepolia } from "viem/chains";
import { freezeGameAbi } from "./abi";

export const FEEDS = {
  NVDAc: {
    label: "NVIDIA",
    ticker: "NVDA",
    feed: "0x04689a41629776563E6822F76f2e57D148d28513" as Address,
    token: "0xb20000000000000000000078ee7ce2fE4908108C" as Address,
  },
} as const;
export type Symbol = keyof typeof FEEDS;

export const GAME_ADDRESS = (import.meta.env.VITE_FREEZE_GAME || "") as Address | "";
export const GAME_DEPLOY_BLOCK = BigInt(import.meta.env.VITE_FREEZE_DEPLOY_BLOCK || "0");

export const mainnet = createPublicClient({ chain: base, transport: http("https://mainnet.base.org") });
export const sepolia = createPublicClient({ chain: baseSepolia, transport: http("https://sepolia.base.org") });
// Event history only: sepolia.base.org caps eth_getLogs at a 200-block range, so log scans use a public
// Base Sepolia RPC without that cap. Reads of contract state still go through sepolia.base.org.
const sepoliaLogs = createPublicClient({ chain: baseSepolia, transport: http("https://base-sepolia-rpc.publicnode.com") });

const feedAbi = parseAbi([
  "function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)",
  "function decimals() view returns (uint8)",
  "function description() view returns (string)",
]);
const tokenAbi = parseAbi(["function effectiveAt() view returns (uint256)"]);

export interface FeedRead {
  roundId: bigint;
  answer: bigint;
  updatedAt: number;
  decimals: number;
  description: string;
  pendingMultiplierAt: bigint;
  block: bigint;
}

/** Reads the live mainnet feed. Throws on any RPC failure; the caller shows RPC_FAILURE. */
export async function readFeed(symbol: Symbol): Promise<FeedRead> {
  const f = FEEDS[symbol];
  const block = (await mainnet.getBlockNumber()) - 5n; // load-balanced RPC: stay behind the tip
  const [round, decimals, description, pendingMultiplierAt] = await Promise.all([
    mainnet.readContract({ address: f.feed, abi: feedAbi, functionName: "latestRoundData", blockNumber: block }),
    mainnet.readContract({ address: f.feed, abi: feedAbi, functionName: "decimals", blockNumber: block }),
    mainnet.readContract({ address: f.feed, abi: feedAbi, functionName: "description", blockNumber: block }),
    mainnet.readContract({ address: f.token, abi: tokenAbi, functionName: "effectiveAt", blockNumber: block }),
  ]);
  return {
    roundId: round[0],
    answer: round[1],
    updatedAt: Number(round[3]),
    decimals,
    description,
    pendingMultiplierAt,
    block,
  };
}

// ------------------------------------------------------------------ game reads

export type GameRound = Awaited<ReturnType<typeof getRound>>;

export async function getRound(id: bigint) {
  if (!GAME_ADDRESS) throw new Error("not deployed");
  const [params, state] = await sepolia.readContract({
    address: GAME_ADDRESS,
    abi: freezeGameAbi,
    functionName: "getRound",
    args: [id],
  });
  return { id, params, state };
}

export async function listRounds(): Promise<GameRound[]> {
  if (!GAME_ADDRESS) return [];
  const n = await sepolia.readContract({ address: GAME_ADDRESS, abi: freezeGameAbi, functionName: "roundCount" });
  const out: GameRound[] = [];
  for (let i = 1n; i <= n; i++) out.push(await getRound(i));
  return out;
}

/** Predictions actually revealed onchain for a round. Never padded with demo data. */
export async function revealedPredictions(id: bigint): Promise<{ player: Address; bps: number }[]> {
  if (!GAME_ADDRESS) return [];
  const logs = await sepoliaLogs.getContractEvents({
    address: GAME_ADDRESS,
    abi: freezeGameAbi,
    eventName: "Revealed",
    args: { gameRoundId: id },
    fromBlock: GAME_DEPLOY_BLOCK,
  });
  return logs.map((l) => ({ player: l.args.player as Address, bps: Number(l.args.predictionBps) }));
}

export async function getEntry(id: bigint, player: Address) {
  if (!GAME_ADDRESS) throw new Error("not deployed");
  return sepolia.readContract({ address: GAME_ADDRESS, abi: freezeGameAbi, functionName: "getEntry", args: [id, player] });
}

// ------------------------------------------------------------------ wallet (optional)

declare global {
  interface Window {
    ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };
  }
}

export function hasWallet(): boolean {
  return typeof window !== "undefined" && !!window.ethereum;
}

export async function connect(): Promise<{ wallet: WalletClient; account: Address }> {
  if (!window.ethereum) throw new Error("No browser wallet found.");
  const wallet = createWalletClient({ chain: baseSepolia, transport: custom(window.ethereum) });
  const [account] = await wallet.requestAddresses();
  try {
    await wallet.switchChain({ id: baseSepolia.id });
  } catch {
    await wallet.addChain({ chain: baseSepolia });
    await wallet.switchChain({ id: baseSepolia.id });
  }
  return { wallet, account };
}

export function newSalt(): Hex {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return ("0x" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")) as Hex;
}

export async function sealOnchain(wallet: WalletClient, account: Address, id: bigint, bps: number, salt: Hex) {
  if (!GAME_ADDRESS) throw new Error("not deployed");
  // Ask the contract for the exact commitment so the browser can never compute a mismatching one.
  const commitment = await sepolia.readContract({
    address: GAME_ADDRESS,
    abi: freezeGameAbi,
    functionName: "commitmentFor",
    args: [id, account, bps, salt],
  });
  const hash = await wallet.writeContract({
    account,
    chain: baseSepolia,
    address: GAME_ADDRESS,
    abi: freezeGameAbi,
    functionName: "seal",
    args: [id, commitment],
  });
  const receipt = await sepolia.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("Seal transaction reverted.");
  return { hash, commitment };
}

export async function revealOnchain(wallet: WalletClient, account: Address, id: bigint, bps: number, salt: Hex) {
  if (!GAME_ADDRESS) throw new Error("not deployed");
  const hash = await wallet.writeContract({
    account,
    chain: baseSepolia,
    address: GAME_ADDRESS,
    abi: freezeGameAbi,
    functionName: "reveal",
    args: [id, bps, salt],
  });
  const receipt = await sepolia.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("Reveal transaction reverted.");
  return hash;
}

export const explorer = {
  tx: (h: string) => `https://sepolia.basescan.org/tx/${h}`,
  address: (a: string) => `https://sepolia.basescan.org/address/${a}`,
  mainnetAddress: (a: string) => `https://basescan.org/address/${a}`,
};
