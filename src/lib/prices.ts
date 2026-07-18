/**
 * CoinGecko price API integration. Fetches real cryptocurrency prices with
 * caching to respect rate limits. The free API requires no key but enforces
 * ~30 req/min — we cache aggressively (60s) to stay well under.
 */

export interface PriceData {
  ticker: string;
  price: number;
  change24h: number;
  timestamp: number;
  status: "ok" | "error";
}

const COINGECKO_BASE = "https://api.coingecko.com/api/v3";
const CACHE_TTL_MS = 60_000;
const priceCache = new Map<string, PriceData>();

const POPULAR_COINS: Record<string, { id: string; name: string }> = {
  BTC: { id: "bitcoin", name: "Bitcoin" },
  ETH: { id: "ethereum", name: "Ethereum" },
  TON: { id: "the-open-network", name: "Toncoin" },
  SOL: { id: "solana", name: "Solana" },
  DOGE: { id: "dogecoin", name: "Dogecoin" },
  XRP: { id: "ripple", name: "XRP" },
  ADA: { id: "cardano", name: "Cardano" },
  DOT: { id: "polkadot", name: "Polkadot" },
};

export function getPopularCoins(): Record<string, { id: string; name: string }> {
  return { ...POPULAR_COINS };
}

export function getCoinGeckoId(ticker: string): string | undefined {
  return POPULAR_COINS[ticker.toUpperCase()]?.id;
}

export function getCoinName(ticker: string): string {
  return POPULAR_COINS[ticker.toUpperCase()]?.name ?? ticker.toUpperCase();
}

export async function fetchPrice(
  ticker: string,
  fiat = "usd",
  nowFn?: () => number,
): Promise<PriceData> {
  const key = `${ticker.toUpperCase()}:${fiat}`;
  const now = nowFn ? nowFn() : Date.now();
  const cached = priceCache.get(key);
  if (cached && now - cached.timestamp < CACHE_TTL_MS) return cached;

  const cgId = getCoinGeckoId(ticker);
  if (!cgId) {
    return {
      ticker: ticker.toUpperCase(),
      price: 0,
      change24h: 0,
      timestamp: now,
      status: "error",
    };
  }

  try {
    const url = `${COINGECKO_BASE}/simple/price?ids=${cgId}&vs_currencies=${fiat}&include_24hr_change=true`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Record<string, Record<string, number>>;

    const coinData = data[cgId];
    if (!coinData) throw new Error("no data");

    const price = coinData[fiat] ?? 0;
    const change24h = coinData[`${fiat}_24h_change`] ?? 0;

    const result: PriceData = {
      ticker: ticker.toUpperCase(),
      price,
      change24h,
      timestamp: now,
      status: "ok",
    };
    priceCache.set(key, result);
    return result;
  } catch {
    if (cached) return cached;
    return {
      ticker: ticker.toUpperCase(),
      price: 0,
      change24h: 0,
      timestamp: now,
      status: "error",
    };
  }
}

export async function fetchPrices(
  tickers: string[],
  fiat = "usd",
  nowFn?: () => number,
): Promise<PriceData[]> {
  const results: PriceData[] = [];
  for (const ticker of tickers) {
    results.push(await fetchPrice(ticker, fiat, nowFn));
  }
  return results;
}

export function formatPrice(price: number, currency = "USD"): string {
  if (price === 0) return "N/A";
  if (price >= 1) return `$${price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `$${price.toFixed(6)}`;
}

export function formatChange(change: number): string {
  const sign = change >= 0 ? "+" : "";
  return `${sign}${change.toFixed(1)}%`;
}
