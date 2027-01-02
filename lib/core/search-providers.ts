/**
 * Search Provider Interface and Implementations
 * Supports multiple search engines: DuckDuckGo, Tavily, SerpAPI
 */

import { Result, RateLimitError, TimeoutError } from "../shared/types/result.js";
import { SEARCH } from "../shared/utils/constants.js";
import { TIMEOUTS } from "../config/timeouts.js";
import {
  createTimeoutController,
  isAbortOrTimeoutError,
  raceWithTimeoutAndSignal,
} from "../shared/utils/timeout.js";
import { sanitizeExternalUrl, sanitizeUntrustedText } from "../shared/agentic-guard.js";
import { readResponseJsonBounded } from "../shared/bounded-read.js";
import { maskSensitiveText } from "../shared/log-redaction.js";

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  untrusted_source?: boolean;
}

export interface SearchOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface SearchProvider {
  name: string;
  search(
    query: string,
    maxResults: number,
    options?: SearchOptions
  ): Promise<Result<SearchResult[], Error>>;
  isAvailable(): Promise<boolean>;
}

// Tavily Provider (Paid, reliable)
import { TavilyClient } from "tavily";

export class TavilyProvider implements SearchProvider {
  name = "tavily";
  private apiKey?: string;
  private client?: TavilyClient;

  constructor() {
    // Use server-configured API key only (never accept from client)
    this.apiKey = process.env.TAVILY_API_KEY;
    if (this.apiKey) {
      this.client = new TavilyClient({ apiKey: this.apiKey });
    }
  }

  async isAvailable(): Promise<boolean> {
    return !!this.apiKey;
  }

  async search(
    query: string,
    maxResults: number = 5,
    options?: SearchOptions
  ): Promise<Result<SearchResult[], Error>> {
    if (!this.apiKey || !this.client) {
      return Result.err(
        new Error(
          "Tavily API key not configured. Set TAVILY_API_KEY environment variable."
        )
      );
    }

    const rawTimeout = options?.timeoutMs ?? TIMEOUTS.SEARCH_REQUEST_MS;
    const timeoutMs =
      Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : TIMEOUTS.SEARCH_REQUEST_MS;

    if (options?.signal?.aborted) {
      return Result.err(new TimeoutError("Tavily search aborted", timeoutMs));
    }

    try {
      const response = await raceWithTimeoutAndSignal(
        this.client.search({
          query: query,
          max_results: maxResults,
          search_depth: "basic",
          include_answer: false,
          include_raw_content: false,
          include_images: false,
        }),
        timeoutMs,
        options?.signal,
        "Tavily search"
      );

      if (!response || !response.results) {
        return Result.ok([]);
      }

      const mapped = response.results.map((r: unknown) => {
        const result = r as { title?: string; url?: string; content?: string };
        return {
          title: sanitizeUntrustedText(result.title || "", 300),
          url: sanitizeExternalUrl(result.url),
          snippet: sanitizeUntrustedText(result.content || "", 2000),
          untrusted_source: true,
        };
      });

      return Result.ok(mapped);
    } catch (error: unknown) {
      if (error instanceof TimeoutError) {
        return Result.err(error);
      }

      const err = error as Error & { statusCode?: number };
      // Check for rate limiting
      if (err.statusCode === 429 || err.message?.includes("rate limit")) {
        return Result.err(
          new RateLimitError("Tavily API rate limit exceeded", TIMEOUTS.RATE_LIMIT_WINDOW_MS)
        );
      }

      // Check for auth errors
      if (err.statusCode === 401 || err.statusCode === 403) {
        return Result.err(
          new Error("Tavily API authentication failed. Check your API key.")
        );
      }

      return Result.err(new Error(`Tavily search failed: ${maskSensitiveText(err.message || "unknown error", 200)}`));
    }
  }
}

// Perplexity Provider (Paid, reliable)
export class PerplexityProvider implements SearchProvider {
  name = "perplexity";
  private apiKey?: string;

  constructor() {
    this.apiKey = process.env.PERPLEXITY_API_KEY;
  }

  async isAvailable(): Promise<boolean> {
    return !!this.apiKey;
  }

  async search(
    query: string,
    maxResults: number = SEARCH.DEFAULT_MAX_RESULTS,
    options?: SearchOptions
  ): Promise<Result<SearchResult[], Error>> {
    if (!this.apiKey) {
      return Result.err(
        new Error(
          "Perplexity API key not configured. Set PERPLEXITY_API_KEY environment variable."
        )
      );
    }

    const rawTimeout = options?.timeoutMs ?? TIMEOUTS.SEARCH_REQUEST_MS;
    const timeoutMs =
      Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : TIMEOUTS.SEARCH_REQUEST_MS;

    if (options?.signal?.aborted) {
      return Result.err(new TimeoutError("Perplexity search aborted", timeoutMs));
    }

    const ctrl = createTimeoutController(timeoutMs, options?.signal);

    try {
      const response = await fetch("https://api.perplexity.ai/chat/completions", {
        method: "POST",
        redirect: "manual",
        headers: {
          "Authorization": `Bearer ${this.apiKey}`,
          "Content-Type": "application/json"
        },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: "sonar",
          messages: [
            {
              role: "system",
              content: "You are a precise search assistant. Provide concise, factual answers based on the search queries. Focus strictly on the information requested without unnecessary conversational filler."
            },
            {
              role: "user",
              content: query
            }
          ]
        })
      });

      if (response.status >= 300 && response.status < 400) {
        void response.body?.cancel?.()?.catch?.(() => {});
        return Result.err(new Error("Perplexity API redirect blocked"));
      }

      if (!response.ok) {
        void response.body?.cancel?.()?.catch?.(() => {});
        if (response.status === 429) {
          return Result.err(
            new RateLimitError("Perplexity API rate limit exceeded", TIMEOUTS.RATE_LIMIT_WINDOW_MS)
          );
        }
        if (response.status === 401 || response.status === 403) {
          return Result.err(
            new Error("Perplexity API authentication failed. Check your API key.")
          );
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await readResponseJsonBounded(response, 2 * 1024 * 1024, "Perplexity JSON response") as any;
      if (!data || !data.choices || data.choices.length === 0) {
        return Result.ok([]);
      }

      const content = data.choices[0]?.message?.content || "";
      let url = "";

      // If citations are available, use the first valid http(s) citation link
      if (data.citations && data.citations.length > 0) {
        url = sanitizeExternalUrl(data.citations[0]);
      }

      return Result.ok([
        {
          title: sanitizeUntrustedText("Perplexity Output", 300),
          url: url,
          snippet: sanitizeUntrustedText(content, 2000),
          untrusted_source: true,
        }
      ]);
    } catch (error: unknown) {
      if (ctrl.didTimeout()) {
        return Result.err(new TimeoutError(`Perplexity search timed out after ${timeoutMs}ms`, timeoutMs));
      }
      if (ctrl.wasAbortedByParent()) {
        return Result.err(new TimeoutError("Perplexity search aborted", timeoutMs));
      }
      if (isAbortOrTimeoutError(error)) {
        return Result.err(new TimeoutError(`Perplexity search timed out after ${timeoutMs}ms`, timeoutMs));
      }
      const err = error as Error;
      return Result.err(new Error(`Perplexity search failed: ${maskSensitiveText(err.message || "unknown error", 200)}`));
    } finally {
      ctrl.cleanup();
    }
  }
}

// Note: SerpAPI provider was removed as it was not implemented
// If you need SerpAPI support, please open an issue on GitHub

// Provider Factory
export type ProviderType = "tavily" | "perplexity";

export function createProvider(
  type: ProviderType = "tavily"
): SearchProvider {
  if (type === "perplexity") {
    return new PerplexityProvider();
  } else if (type === "tavily") {
    return new TavilyProvider();
  }

  throw new Error(`Provider ${type} is not supported. Configure TAVILY_API_KEY or PERPLEXITY_API_KEY.`);
}

// Get first available provider with smart fallback
export async function getAvailableProvider(
  preferred?: ProviderType
): Promise<SearchProvider> {
  if (preferred) {
    const provider = createProvider(preferred);
    if (await provider.isAvailable()) {
      return provider;
    }
  }

  // Fallback chain: Tavily -> Perplexity
  const tavily = createProvider("tavily");
  if (await tavily.isAvailable()) return tavily;

  const perplexity = createProvider("perplexity");
  if (await perplexity.isAvailable()) return perplexity;

  throw new Error(
    "No search providers available. Configure TAVILY_API_KEY or PERPLEXITY_API_KEY to use search features."
  );
}

// Enhanced search with automatic runtime fallback across available providers
export async function searchWithFallback(
  query: string,
  maxResults: number = SEARCH.DEFAULT_MAX_RESULTS,
  preferredProvider?: ProviderType,
  options?: SearchOptions
): Promise<Result<SearchResult[], Error>> {
  const order: ProviderType[] =
    preferredProvider === "perplexity"
      ? ["perplexity", "tavily"]
      : ["tavily", "perplexity"];

  let lastError: Error | undefined;
  let triedAny = false;

  for (const type of order) {
    const provider = createProvider(type);
    if (!(await provider.isAvailable())) continue;
    triedAny = true;
    const result = await provider.search(query, maxResults, options);
    if (result.ok) {
      return result;
    }
    lastError = result.error;
    // Do not fall back on caller-initiated cancellation
    if (options?.signal?.aborted) {
      return result;
    }
  }

  if (!triedAny) {
    return Result.err(
      new Error(
        "No search providers available. Configure TAVILY_API_KEY or PERPLEXITY_API_KEY to use search features."
      )
    );
  }
  return Result.err(lastError ?? new Error("All search providers failed"));
}
