/**
 * Simple in-memory rate limiter for local instances
 * Prevents abuse of external APIs by limiting requests per client
 */

import { TIMEOUTS } from "../config/timeouts.js";
import { createLogger } from "./logger.js";

const rateLimiterLogger = createLogger("rate-limiter");

export interface RateLimiterConfig {
  windowMs: number;      // Time window in milliseconds
  maxRequests: number;   // Max requests per window per client
  maxClients?: number;   // Maximum tracked clients to bound memory (default: 10000)
  enableCleanupTimer?: boolean; // Optional periodic cleanup timer (default: true)
}

interface ClientRecord {
  count: number;
  resetTime: number;
}

export class RateLimiter {
  private clients = new Map<string, ClientRecord>();
  private config: RateLimiterConfig;
  private cleanupTimer?: ReturnType<typeof setInterval>;
  private lastCleanupAt = 0;

  constructor(config: RateLimiterConfig) {
    this.config = config;

    // Cleanup old entries periodically unless disabled (e.g. per-session limiters or Workers)
    if (config.enableCleanupTimer !== false) {
      this.cleanupTimer = setInterval(() => this.cleanup(), TIMEOUTS.RATE_LIMIT_CLEANUP_MS);
      this.cleanupTimer.unref?.();
    }
  }

  /**
   * Check if client is within rate limit
   * @param clientId - Client identifier (usually IP address)
   * @returns true if request is allowed, false if rate limited
   */
  checkLimit(clientId: string): boolean {
    const now = Date.now();
    const record = this.clients.get(clientId);

    // No record or window expired - allow and create/reset
    if (!record || now >= record.resetTime) {
      const maxClients = this.config.maxClients ?? 10_000;
      if (record) {
        // Delete before re-inserting so Map insertion order moves to newest.
        this.clients.delete(clientId);
      } else if (this.clients.size >= maxClients) {
        // Throttle full O(N) sweeps under cardinality floods.
        const minCleanupIntervalMs = Math.min(TIMEOUTS.RATE_LIMIT_CLEANUP_MS, Math.max(1000, this.config.windowMs / 4));
        if (now - this.lastCleanupAt >= minCleanupIntervalMs) {
          this.cleanup();
        }
        if (this.clients.size >= maxClients) {
          const oldestKey = this.clients.keys().next().value;
          if (oldestKey !== undefined) {
            this.clients.delete(oldestKey);
          }
        }
      }
      this.clients.set(clientId, {
        count: 1,
        resetTime: now + this.config.windowMs
      });
      return true;
    }

    // Within window - check count
    if (record.count < this.config.maxRequests) {
      record.count++;
      return true;
    }

    // Rate limit exceeded
    return false;
  }

  /**
   * Get remaining requests for a client
   * @param clientId - Client identifier
   * @returns number of remaining requests, or maxRequests if no record
   */
  getRemaining(clientId: string): number {
    const now = Date.now();
    const record = this.clients.get(clientId);

    if (!record || now >= record.resetTime) {
      return this.config.maxRequests;
    }

    return Math.max(0, this.config.maxRequests - record.count);
  }

  /**
   * Get time until reset for a client
   * @param clientId - Client identifier
   * @returns milliseconds until reset, or 0 if no limit
   */
  getResetTime(clientId: string): number {
    const now = Date.now();
    const record = this.clients.get(clientId);

    if (!record || now >= record.resetTime) {
      return 0;
    }

    return record.resetTime - now;
  }

  /**
   * Cleanup expired entries to prevent memory leak
   */
  private cleanup(): void {
    const now = Date.now();
    this.lastCleanupAt = now;
    let cleanedCount = 0;

    for (const [clientId, record] of this.clients.entries()) {
      if (now >= record.resetTime) {
        this.clients.delete(clientId);
        cleanedCount++;
      }
    }

    // Only log cleanup in debug mode to avoid exposing client tracking info
    if (cleanedCount > 0 && typeof process !== "undefined" && process.env?.NODE_ENV !== "production") {
      rateLimiterLogger.debug("rate_limiter.cleanup", { cleanedCount });
    }
  }

  /**
   * Get current statistics
   */
  getStats() {
    return {
      activeClients: this.clients.size,
      windowMs: this.config.windowMs,
      maxRequests: this.config.maxRequests
    };
  }

  /**
   * Release interval handle and tracked client records
   */
  destroy(): void {
    if (this.cleanupTimer !== undefined) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = undefined;
    }
    this.clients.clear();
  }

  /**
   * Alias for destroy() to support callers expecting dispose() lifecycle cleanup
   */
  dispose(): void {
    this.destroy();
  }
}
