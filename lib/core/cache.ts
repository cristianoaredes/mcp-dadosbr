import { CacheEntry, Cache } from "../types/index.js";
import { CACHE } from "../shared/utils/constants.js";

export const MIN_KV_EXPIRATION_TTL_SECONDS = 60;

export interface KVPutOptions {
  expiration?: number;
  expirationTtl?: number;
  metadata?: unknown;
}

/**
 * Interface for Cloudflare KV storage
 */
interface KVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: KVPutOptions): Promise<void>;
  delete(key: string): Promise<void>;
}

export class MemoryCache implements Cache {
  private cache = new Map<string, CacheEntry>();
  private maxSize: number;
  private ttl: number;
  private cleanupInterval?: ReturnType<typeof setInterval>;

  constructor(
    maxSize: number = CACHE.DEFAULT_SIZE,
    ttl: number = CACHE.DEFAULT_TTL_MS
  ) {
    this.maxSize = Number.isFinite(maxSize) && maxSize > 0 ? Math.floor(maxSize) : 0;
    this.ttl = Number.isFinite(ttl) && ttl > 0
      ? Math.min(ttl, CACHE.MAX_TTL_MS)
      : CACHE.DEFAULT_TTL_MS;

    // Optional: Start background cleanup
    if (typeof process !== "undefined" && process.env?.MCP_CACHE_BACKGROUND_CLEANUP === "true") {
      this.startBackgroundCleanup();
    }
  }

  get<T = unknown>(key: string): T | null {
    // Lazy expiration - only check when accessed
    const entry = this.cache.get(key);
    if (!entry) return null;

    // Check expiration
    if (Date.now() > entry.expires) {
      this.cache.delete(key);
      return null;
    }

    // O(1) LRU refresh via Map insertion order
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.data as T;
  }

  set<T = unknown>(key: string, data: T, ttlMs?: number): void {
    if (this.maxSize <= 0) {
      return;
    }

    const exists = this.cache.has(key);
    if (exists) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxSize) {
      this.evictLRU();
    }

    const effectiveTtl =
      ttlMs !== undefined && Number.isFinite(ttlMs) && ttlMs > 0
        ? Math.min(ttlMs, this.ttl)
        : this.ttl;

    // Set entry at the most-recently-used tail
    this.cache.set(key, {
      data,
      expires: Date.now() + effectiveTtl,
    });
  }

  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  private startBackgroundCleanup(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, CACHE.CLEANUP_INTERVAL_MS);

    // Prevent interval from keeping process alive
    this.cleanupInterval.unref?.();
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expires) {
        this.cache.delete(key);
      }
    }
  }

  private evictLRU(): void {
    const oldestKey = this.cache.keys().next().value;
    if (oldestKey !== undefined) {
      this.cache.delete(oldestKey);
    }
  }

  clear(): void {
    // Stop background cleanup if running
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = undefined;
    }

    this.cache.clear();
  }

  entries(): [string, unknown][] {
    this.cleanup();
    return Array.from(this.cache.entries()).map(([key, entry]) => [
      key,
      entry.data,
    ]);
  }
}

// KV Cache adapter for Cloudflare Workers
export class KVCache implements Cache {
  private readonly ttl: number;

  constructor(private kv: KVNamespace, ttl: number = CACHE.DEFAULT_TTL_MS) {
    this.ttl = Number.isFinite(ttl) && ttl > 0
      ? Math.min(ttl, CACHE.MAX_TTL_MS)
      : MIN_KV_EXPIRATION_TTL_SECONDS * 1000;
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    const cached = await this.kv.get(key);
    if (!cached) {
      return null;
    }

    try {
      const parsed = JSON.parse(cached) as { expires?: unknown; data?: T } | null;
      if (!parsed || typeof parsed !== "object" || typeof parsed.expires !== "number") {
        return null;
      }
      if (Date.now() < parsed.expires) {
        return parsed.data ?? null;
      }
    } catch {
      return null;
    }

    return null;
  }

  async set<T = unknown>(key: string, data: T, ttlMs?: number): Promise<void> {
    const requestedTtlMs =
      ttlMs !== undefined && Number.isFinite(ttlMs) && ttlMs > 0
        ? Math.min(ttlMs, this.ttl)
        : this.ttl;
    const effectiveTtlMs =
      Number.isFinite(requestedTtlMs) && requestedTtlMs > 0
        ? requestedTtlMs
        : MIN_KV_EXPIRATION_TTL_SECONDS * 1000;
    // Cloudflare KV rejects expirationTtl values below 60 seconds
    const expirationTtl = Math.max(
      MIN_KV_EXPIRATION_TTL_SECONDS,
      Math.ceil(effectiveTtlMs / 1000)
    );

    await this.kv.put(
      key,
      JSON.stringify({
        data,
        expires: Date.now() + effectiveTtlMs,
      }),
      { expirationTtl }
    );
  }

  async delete(key: string): Promise<boolean> {
    await this.kv.delete(key);
    return true;
  }

  async clear(): Promise<void> {
    // KV doesn't have a clear all method
    // This would need to be implemented per use case
  }
}
