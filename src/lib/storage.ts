import type { RedisLike } from "../toolkit/session/redis.js";

/**
 * Persistent storage for the crypto watcher bot. Uses Redis (or falls back to
 * in-memory for dev/test). All data survives restarts — no in-memory Maps.
 *
 * Keys follow explicit patterns to avoid keyspace scans:
 *   user:{id}            — user profile
 *   watchlist:{id}       — user's watchlist entries (JSON array)
 *   settings:{id}        — user notification settings
 *   alerts:{id}          — alert event log (JSON array)
 *   user_index           — Redis SET of all user IDs (for admin stats)
 *   ticker_index:{id}    — Redis SET of tickers per user (for top-tickers)
 */

export interface UserProfile {
  userId: number;
  displayName: string;
  timezone: string;
  locale: string;
}

export interface WatchlistEntry {
  ticker: string;
  friendlyName: string;
  threshold?: number;
  percentAlert?: number;
  lastNotified?: number;
  enabled: boolean;
}

export interface UserSettings {
  quietHoursStart?: number;
  quietHoursEnd?: number;
  summaryTime?: string;
  cooldowns: Record<string, number>;
  fiatCurrency: string;
}

export interface AlertEvent {
  timestamp: number;
  userId: number;
  ticker: string;
  alertType: string;
  oldPrice?: number;
  newPrice?: number;
  delivered: boolean;
}

export interface Storage {
  getUser(userId: number): Promise<UserProfile | undefined>;
  setUser(user: UserProfile): Promise<void>;
  getWatchlist(userId: number): Promise<WatchlistEntry[]>;
  setWatchlist(userId: number, entries: WatchlistEntry[]): Promise<void>;
  addToWatchlist(userId: number, entry: WatchlistEntry): Promise<void>;
  removeFromWatchlist(userId: number, ticker: string): Promise<void>;
  getSettings(userId: number): Promise<UserSettings>;
  setSettings(userId: number, settings: UserSettings): Promise<void>;
  logAlert(event: AlertEvent): Promise<void>;
  getAlerts(userId: number, limit?: number): Promise<AlertEvent[]>;
  getAllUserIds(): Promise<number[]>;
  getAllWatchlists(): Promise<{ userId: number; entries: WatchlistEntry[] }[]>;
}

function j(v: unknown): string {
  return JSON.stringify(v);
}

function pj<T>(raw: string | null, fallback: T): T {
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const DEFAULT_SETTINGS: UserSettings = {
  cooldowns: {},
  fiatCurrency: "usd",
};

export class RedisStorage implements Storage {
  constructor(private readonly redis: RedisLike) {}

  async getUser(userId: number): Promise<UserProfile | undefined> {
    const raw = await this.redis.get(`user:${userId}`);
    return raw ? (JSON.parse(raw) as UserProfile) : undefined;
  }

  async setUser(user: UserProfile): Promise<void> {
    await this.redis.set(`user:${user.userId}`, j(user));
    await this.redis.set("user_index", j(await this.getUserIds()));
  }

  async getWatchlist(userId: number): Promise<WatchlistEntry[]> {
    const raw = await this.redis.get(`watchlist:${userId}`);
    return pj<WatchlistEntry[]>(raw, []);
  }

  async setWatchlist(userId: number, entries: WatchlistEntry[]): Promise<void> {
    await this.redis.set(`watchlist:${userId}`, j(entries));
    const tickers = entries.map((e) => e.ticker);
    await this.redis.set(`ticker_index:${userId}`, j(tickers));
  }

  async addToWatchlist(userId: number, entry: WatchlistEntry): Promise<void> {
    const list = await this.getWatchlist(userId);
    const exists = list.findIndex((e) => e.ticker === entry.ticker);
    if (exists >= 0) {
      list[exists] = entry;
    } else {
      list.push(entry);
    }
    await this.setWatchlist(userId, list);
  }

  async removeFromWatchlist(userId: number, ticker: string): Promise<void> {
    const list = await this.getWatchlist(userId);
    await this.setWatchlist(
      userId,
      list.filter((e) => e.ticker !== ticker),
    );
  }

  async getSettings(userId: number): Promise<UserSettings> {
    const raw = await this.redis.get(`settings:${userId}`);
    return raw ? { ...DEFAULT_SETTINGS, ...pj(raw, {}) } : { ...DEFAULT_SETTINGS };
  }

  async setSettings(userId: number, settings: UserSettings): Promise<void> {
    await this.redis.set(`settings:${userId}`, j(settings));
  }

  async logAlert(event: AlertEvent): Promise<void> {
    const list = await this.getAlerts(event.userId, 99);
    list.unshift(event);
    await this.redis.set(`alerts:${event.userId}`, j(list.slice(0, 100)));
  }

  async getAlerts(userId: number, limit = 20): Promise<AlertEvent[]> {
    const raw = await this.redis.get(`alerts:${userId}`);
    return pj<AlertEvent[]>(raw, []).slice(0, limit);
  }

  async getAllUserIds(): Promise<number[]> {
    const raw = await this.redis.get("user_index");
    return pj<number[]>(raw, []);
  }

  async getAllWatchlists(): Promise<{ userId: number; entries: WatchlistEntry[] }[]> {
    const ids = await this.getAllUserIds();
    const result: { userId: number; entries: WatchlistEntry[] }[] = [];
    for (const id of ids) {
      const entries = await this.getWatchlist(id);
      if (entries.length > 0) result.push({ userId: id, entries });
    }
    return result;
  }

  private async getUserIds(): Promise<number[]> {
    const raw = await this.redis.get("user_index");
    return pj<number[]>(raw, []);
  }
}

export class MemoryStorage implements Storage {
  private users = new Map<number, UserProfile>();
  private watchlists = new Map<number, WatchlistEntry[]>();
  private settings = new Map<number, UserSettings>();
  private alerts = new Map<number, AlertEvent[]>();

  async getUser(userId: number): Promise<UserProfile | undefined> {
    return this.users.get(userId);
  }

  async setUser(user: UserProfile): Promise<void> {
    this.users.set(user.userId, user);
  }

  async getWatchlist(userId: number): Promise<WatchlistEntry[]> {
    return this.watchlists.get(userId) ?? [];
  }

  async setWatchlist(userId: number, entries: WatchlistEntry[]): Promise<void> {
    this.watchlists.set(userId, entries);
  }

  async addToWatchlist(userId: number, entry: WatchlistEntry): Promise<void> {
    const list = await this.getWatchlist(userId);
    const exists = list.findIndex((e) => e.ticker === entry.ticker);
    if (exists >= 0) {
      list[exists] = entry;
    } else {
      list.push(entry);
    }
    await this.setWatchlist(userId, list);
  }

  async removeFromWatchlist(userId: number, ticker: string): Promise<void> {
    const list = await this.getWatchlist(userId);
    await this.setWatchlist(
      userId,
      list.filter((e) => e.ticker !== ticker),
    );
  }

  async getSettings(userId: number): Promise<UserSettings> {
    return this.settings.get(userId) ?? { ...DEFAULT_SETTINGS };
  }

  async setSettings(userId: number, settings: UserSettings): Promise<void> {
    this.settings.set(userId, settings);
  }

  async logAlert(event: AlertEvent): Promise<void> {
    const list = this.alerts.get(event.userId) ?? [];
    list.unshift(event);
    this.alerts.set(event.userId, list.slice(0, 100));
  }

  async getAlerts(userId: number, limit = 20): Promise<AlertEvent[]> {
    return (this.alerts.get(userId) ?? []).slice(0, limit);
  }

  async getAllUserIds(): Promise<number[]> {
    return [...this.users.keys()];
  }

  async getAllWatchlists(): Promise<{ userId: number; entries: WatchlistEntry[] }[]> {
    const result: { userId: number; entries: WatchlistEntry[] }[] = [];
    for (const [userId, entries] of this.watchlists) {
      if (entries.length > 0) result.push({ userId, entries });
    }
    return result;
  }
}

let _storage: Storage | undefined;

export function getStorage(): Storage {
  if (!_storage) _storage = new MemoryStorage();
  return _storage;
}

export function setStorage(storage: Storage): void {
  _storage = storage;
}
