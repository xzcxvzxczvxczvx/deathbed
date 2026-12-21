// Thin CoinGecko price fetcher. Used to convert USD → native-token amount
// for ETH / BNB / TRX / SOL / BTC / LTC / DOGE sends. Cached in-process
// for 60s so a run that pays out N affiliates on the same chain only
// pings CoinGecko once per chain.
const CACHE = new Map<string, { value: number; expiresAt: number }>();
const TTL_MS = 60_000;

const COINGECKO_IDS: Record<string, string> = {
  eth: "ethereum",
  "bnb-bsc": "binancecoin",
  tron: "tron",
  sol: "solana",
  btc: "bitcoin",
  ltc: "litecoin",
  doge: "dogecoin",
};

export async function usdPrice(chain: string): Promise<number> {
  const id = COINGECKO_IDS[chain];
  if (!id) throw new Error(`no price feed for chain ${chain}`);
  const now = Date.now();
  const cached = CACHE.get(id);
  if (cached && cached.expiresAt > now) return cached.value;
  const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd`);
  if (!r.ok) throw new Error(`CoinGecko ${r.status}`);
  const j = (await r.json()) as Record<string, { usd: number }>;
  const v = j[id]?.usd;
  if (typeof v !== "number" || v <= 0) throw new Error(`bad price response for ${id}`);
  CACHE.set(id, { value: v, expiresAt: now + TTL_MS });
  return v;
}

// USD amount → token native units (smallest indivisible unit).
// decimals: ETH/BNB = 18, TRX = 6, SOL = 9, BTC/LTC/DOGE = 8.
export async function usdToNativeUnits(chain: string, amountUsd: number, decimals: number): Promise<bigint> {
  const px = await usdPrice(chain);
  const tokenAmount = amountUsd / px;
  return BigInt(Math.round(tokenAmount * 10 ** decimals));
}
