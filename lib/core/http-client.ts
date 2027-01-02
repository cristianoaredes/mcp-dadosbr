import { isSafeExternalHttpsUrl, sanitizeUrlForLog, SERVER_NAME, SERVER_VERSION } from "../config/shared.js";
import { TIMEOUTS } from "../config/timeouts.js";
import { CircuitBreaker, CircuitBreakerOpenError } from "../infrastructure/http/circuit-breaker.js";
import { createLogger } from "../infrastructure/logger.js";
import { BodySizeLimitError, readResponseJsonBounded } from "../shared/bounded-read.js";
import { maskSensitiveText } from "../shared/log-redaction.js";
import { HttpResponse } from "../types/index.js";

const httpLogger = createLogger("http-client");

const MAX_CIRCUIT_BREAKERS = 100;
const circuitBreakers = new Map<string, CircuitBreaker>();

// Retry / redirect / payload bounds
const MAX_RETRIES = 3;
const INITIAL_RETRY_DELAY_MS = 1000;
const MAX_REDIRECTS = 3;
export const DEFAULT_MAX_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MB
export const RETRY_STATUS_CODES = new Set([429, 500, 502, 503, 504]);
const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

export interface HttpJsonOptions {
  noContent?: unknown;
  maxRetries?: number;
  initialRetryDelayMs?: number;
  random?: () => number;
  method?: "GET" | "POST";
  body?: string;
  signal?: AbortSignal;
  requestId?: string;
  maxResponseBytes?: number;
  maxRedirects?: number;
  allowRedirects?: boolean;
}

class TransientHttpError extends Error {
  constructor(
    public readonly response: HttpResponse,
    public readonly retryable: boolean,
  ) {
    super(response.error ?? "transient http error");
    this.name = "TransientHttpError";
  }
}

interface AttemptOutcome {
  response: HttpResponse;
  retryable: boolean;
}

function createUpstreamBreaker(): CircuitBreaker {
  return new CircuitBreaker({
    failureThreshold: 5,
    resetTimeoutMs: TIMEOUTS.CIRCUIT_BREAKER_RESET_MS,
    halfOpenMaxAttempts: 3,
  });
}

/**
 * Normalize a request URL into an isolated circuit breaker key (lowercase origin).
 */
export function getUpstreamKey(url: string): string {
  const parsed = new URL(url);
  if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || parsed.origin === "null") {
    throw new TypeError(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  return parsed.origin.toLowerCase();
}

function getOrCreateCircuitBreaker(origin: string): CircuitBreaker {
  const existing = circuitBreakers.get(origin);
  if (existing) {
    // Refresh insertion order for LRU eviction.
    circuitBreakers.delete(origin);
    circuitBreakers.set(origin, existing);
    return existing;
  }

  if (circuitBreakers.size >= MAX_CIRCUIT_BREAKERS) {
    let victimKey: string | undefined;
    for (const [key, breaker] of circuitBreakers.entries()) {
      if (breaker.getState() === "CLOSED") {
        victimKey = key;
        break;
      }
    }
    if (victimKey === undefined) {
      victimKey = circuitBreakers.keys().next().value;
    }
    if (victimKey !== undefined) {
      circuitBreakers.delete(victimKey);
    }
  }

  const breaker = createUpstreamBreaker();
  circuitBreakers.set(origin, breaker);
  return breaker;
}

export function getCircuitBreaker(urlOrOrigin: string): CircuitBreaker {
  return getOrCreateCircuitBreaker(getUpstreamKey(urlOrOrigin));
}

export function getCircuitBreakerMetrics(): Record<string, ReturnType<CircuitBreaker["getMetrics"]>> {
  const metrics: Record<string, ReturnType<CircuitBreaker["getMetrics"]>> = {};
  for (const [origin, breaker] of circuitBreakers.entries()) {
    metrics[origin] = breaker.getMetrics();
  }
  return metrics;
}

export function resetCircuitBreakers(): void {
  circuitBreakers.clear();
}

export function formatTimeoutMessage(timeoutMs: number): string {
  const seconds = Number((timeoutMs / 1000).toFixed(3));
  return `request timeout after ${seconds} ${seconds === 1 ? "second" : "seconds"}`;
}

/**
 * Equal jitter backoff: [baseDelay / 2, baseDelay] using a single PRNG sample.
 */
export function calculateBackoffDelayMs(
  attempt: number,
  initialDelayMs: number = INITIAL_RETRY_DELAY_MS,
  random: () => number = Math.random,
): number {
  const baseDelay = initialDelayMs * Math.pow(2, attempt);
  const half = baseDelay / 2;
  const raw = random();
  const r = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0.5;
  return Math.round(half + r * half);
}

function isAbortOrTimeoutError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const name = (error as { name?: unknown }).name;
  return name === "AbortError" || name === "TimeoutError";
}

function sleep(ms: number, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

function cancelBodyQuietly(response: Response): void {
  try {
    void response.body?.cancel?.()?.catch?.(() => {});
  } catch {
    // Ignore cancellation errors on already-closed or stubbed responses
  }
}

async function executeWithRetry(
  fn: (attempt: number) => Promise<AttemptOutcome>,
  shouldStopRetrying: () => boolean,
  maxRetries: number,
  initialRetryDelayMs: number,
  random: () => number,
  signal: AbortSignal | undefined,
  safeUrl: string,
  requestId: string | undefined,
): Promise<HttpResponse> {
  let lastResponse: HttpResponse | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (signal?.aborted) {
      return lastResponse ?? { ok: false, error: "request aborted", source: safeUrl };
    }

    const outcome = await fn(attempt);

    if (outcome.response.ok || !outcome.retryable || shouldStopRetrying() || attempt === maxRetries) {
      return outcome.response;
    }

    lastResponse = outcome.response;
    const delayMs = calculateBackoffDelayMs(attempt, initialRetryDelayMs, random);
    httpLogger.warn(
      "http.retry_scheduled",
      {
        url: safeUrl,
        attempt: attempt + 1,
        maxRetries,
        delayMs,
        error: maskSensitiveText(outcome.response.error ?? "retryable error"),
      },
      requestId,
    );
    const continued = await sleep(delayMs, signal);
    if (!continued) {
      return lastResponse;
    }
  }

  return lastResponse!;
}

export async function httpJson(
  url: string,
  authHeaders?: Record<string, string>,
  timeoutMs = TIMEOUTS.HTTP_REQUEST_MS,
  options?: HttpJsonOptions,
): Promise<HttpResponse> {
  let origin: string;
  try {
    origin = getUpstreamKey(url);
  } catch {
    return { ok: false, error: "invalid url", source: url };
  }

  const effectiveTimeoutMs =
    Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : TIMEOUTS.HTTP_REQUEST_MS;
  const maxRetries =
    options?.maxRetries !== undefined && Number.isFinite(options.maxRetries) && options.maxRetries >= 0
      ? Math.floor(options.maxRetries)
      : MAX_RETRIES;
  const initialRetryDelayMs =
    options?.initialRetryDelayMs !== undefined &&
    Number.isFinite(options.initialRetryDelayMs) &&
    options.initialRetryDelayMs >= 0
      ? options.initialRetryDelayMs
      : INITIAL_RETRY_DELAY_MS;
  const maxResponseBytes =
    options?.maxResponseBytes !== undefined && Number.isFinite(options.maxResponseBytes) && options.maxResponseBytes > 0
      ? Math.floor(options.maxResponseBytes)
      : DEFAULT_MAX_RESPONSE_BYTES;
  const maxRedirects =
    options?.maxRedirects !== undefined && Number.isFinite(options.maxRedirects) && options.maxRedirects >= 0
      ? Math.floor(options.maxRedirects)
      : MAX_REDIRECTS;
  const allowRedirects = options?.allowRedirects !== false;
  const method = options?.method ?? "GET";
  const hasAuthHeaders = Boolean(authHeaders && Object.keys(authHeaders).length > 0);
  const random = options?.random ?? Math.random;
  const safeUrl = sanitizeUrlForLog(url);
  const requestId = options?.requestId;

  const breaker = getOrCreateCircuitBreaker(origin);

  const runAttempt = async (): Promise<AttemptOutcome> => {
    if (options?.signal?.aborted) {
      return { response: { ok: false, error: "request aborted", source: url }, retryable: false };
    }
    const prevState = breaker.getState();
    try {
      const response = await breaker.execute(async (): Promise<HttpResponse> => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), effectiveTimeoutMs);
        const onParentAbort = () => controller.abort();
        if (options?.signal) {
          options.signal.addEventListener("abort", onParentAbort, { once: true });
        }

        try {
          let currentUrl = url;
          let redirectCount = 0;

          while (true) {
            const headers: Record<string, string> = {
              "User-Agent": `${SERVER_NAME}/${SERVER_VERSION}`,
              ...authHeaders,
            };

            let fetchResponse: Response;
            try {
              fetchResponse = await fetch(currentUrl, {
                method,
                body: method === "POST" ? options?.body : undefined,
                signal: controller.signal,
                headers,
                redirect: "manual",
              });
            } catch (error: unknown) {
              if (options?.signal?.aborted) {
                return { ok: false, error: "request aborted", source: url };
              }
              if (isAbortOrTimeoutError(error)) {
                httpLogger.warn(
                  "http.timeout",
                  { url: sanitizeUrlForLog(currentUrl), timeoutMs: effectiveTimeoutMs },
                  requestId,
                );
                throw new TransientHttpError(
                  { ok: false, error: formatTimeoutMessage(effectiveTimeoutMs), source: url },
                  false,
                );
              }
              httpLogger.warn(
                "http.network_error",
                {
                  url: sanitizeUrlForLog(currentUrl),
                  error: maskSensitiveText(error instanceof Error ? error.message : String(error)),
                },
                requestId,
              );
              throw new TransientHttpError({ ok: false, error: "network error", source: url }, true);
            }

            if (REDIRECT_STATUS_CODES.has(fetchResponse.status)) {
              const location = fetchResponse.headers?.get?.("location");
              cancelBodyQuietly(fetchResponse);

              if (!allowRedirects || hasAuthHeaders || method === "POST") {
                httpLogger.warn(
                  "http.redirect_blocked",
                  {
                    url: sanitizeUrlForLog(currentUrl),
                    status: fetchResponse.status,
                    reason: hasAuthHeaders ? "auth_headers_present" : method === "POST" ? "post_method" : "disabled",
                  },
                  requestId,
                );
                return { ok: false, error: "redirect blocked", source: url };
              }
              if (!location || redirectCount >= maxRedirects) {
                return { ok: false, error: "redirect rejected", source: url };
              }
              let nextUrl: string;
              try {
                nextUrl = new URL(location, currentUrl).toString();
              } catch {
                return { ok: false, error: "invalid redirect url", source: url };
              }
              if (!isSafeExternalHttpsUrl(nextUrl)) {
                httpLogger.warn(
                  "http.redirect_ssrf_blocked",
                  {
                    from: sanitizeUrlForLog(currentUrl),
                    to: sanitizeUrlForLog(nextUrl),
                  },
                  requestId,
                );
                return { ok: false, error: "unsafe redirect blocked", source: url };
              }
              currentUrl = nextUrl;
              redirectCount++;
              continue;
            }

            if (!fetchResponse.ok) {
              cancelBodyQuietly(fetchResponse);
              const errorMap: Record<number, string> = {
                404: "not found",
                429: "rate limited",
                500: "service temporarily unavailable",
                502: "service temporarily unavailable",
                503: "service temporarily unavailable",
                504: "service temporarily unavailable",
              };
              const httpResponse: HttpResponse = {
                ok: false,
                error: errorMap[fetchResponse.status] || `HTTP ${fetchResponse.status}`,
                source: url,
              };
              httpLogger.warn(
                "http.upstream_error",
                { url: sanitizeUrlForLog(currentUrl), status: fetchResponse.status },
                requestId,
              );
              if (RETRY_STATUS_CODES.has(fetchResponse.status) || fetchResponse.status >= 500) {
                throw new TransientHttpError(httpResponse, RETRY_STATUS_CODES.has(fetchResponse.status));
              }
              return httpResponse;
            }

            try {
              const data =
                fetchResponse.status === 204 && options && "noContent" in options
                  ? options.noContent
                  : await readResponseJsonBounded(fetchResponse, maxResponseBytes, "Upstream JSON response");
              return { ok: true, data, source: url };
            } catch (error: unknown) {
              if (error instanceof BodySizeLimitError) {
                httpLogger.warn(
                  "http.response_too_large",
                  { url: sanitizeUrlForLog(currentUrl), maxResponseBytes },
                  requestId,
                );
                return { ok: false, error: error.message, source: url };
              }
              if (isAbortOrTimeoutError(error)) {
                throw new TransientHttpError(
                  { ok: false, error: formatTimeoutMessage(effectiveTimeoutMs), source: url },
                  false,
                );
              }
              throw new TransientHttpError({ ok: false, error: "unknown error", source: url }, false);
            }
          }
        } finally {
          clearTimeout(timeoutId);
          if (options?.signal) {
            options.signal.removeEventListener("abort", onParentAbort);
          }
        }
      });

      const nextState = breaker.getState();
      if (prevState !== nextState) {
        httpLogger.info(
          "http.circuit_breaker_transition",
          { origin, from: prevState, to: nextState },
          requestId,
        );
      }
      return { response, retryable: false };
    } catch (error: unknown) {
      const nextState = breaker.getState();
      if (prevState !== nextState) {
        httpLogger.warn(
          "http.circuit_breaker_transition",
          { origin, from: prevState, to: nextState },
          requestId,
        );
      }
      if (error instanceof CircuitBreakerOpenError) {
        return {
          response: { ok: false, error: error.message, source: url },
          retryable: false,
        };
      }
      if (error instanceof TransientHttpError) {
        return { response: error.response, retryable: error.retryable };
      }
      return {
        response: { ok: false, error: "unknown error", source: url },
        retryable: false,
      };
    }
  };

  return executeWithRetry(
    runAttempt,
    () => breaker.getState() === "OPEN",
    maxRetries,
    initialRetryDelayMs,
    random,
    options?.signal,
    safeUrl,
    requestId,
  );
}
