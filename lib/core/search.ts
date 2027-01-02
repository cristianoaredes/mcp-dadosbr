import { Cache } from '../types/index.js';
import { getAvailableProvider, SearchResult } from './search-providers.js';
import { createLogger } from '../infrastructure/logger.js';
import { buildHashedCacheKey } from '../shared/cache-keys.js';
import { UNTRUSTED_EXTERNAL_DATA_NOTICE } from '../shared/agentic-guard.js';
import { maskSensitiveText, summarizeQueryForLog } from '../shared/log-redaction.js';

const searchLogger = createLogger('search');

export interface SearchResponseData {
  results: SearchResult[];
  query: string;
  count: number;
  provider: string;
  source: string;
  fetchedAt: string;
  untrusted_data_notice?: string;
}

export type SearchResponse =
  | { ok: true; data: SearchResponseData }
  | { ok: false; error: string };

export async function executeSearch(
  query: string,
  maxResults: number = 5,
  cache?: Cache,
  requestId?: string
): Promise<SearchResponse> {
  const startTime = Date.now();
  const cacheKey = buildHashedCacheKey("search", query, String(maxResults));
  const transportMode =
    (typeof process !== "undefined" && process.env?.MCP_TRANSPORT) || "stdio";

  const querySummary = summarizeQueryForLog(query);

  // Check cache first
  if (cache) {
    const cached = await cache.get<SearchResponseData>(cacheKey);
    if (cached) {
      const elapsed = Date.now() - startTime;
      searchLogger.info(
        "search.cache_hit",
        {
          querySummary,
          elapsedMs: elapsed,
          transportMode,
          cacheHit: true,
        },
        requestId
      );
      return { ok: true, data: cached };
    }
  }

  try {
    // Use server-configured API key only (never accept from client)
    const provider = await getAvailableProvider();
    const searchResult = await provider.search(query, maxResults);

    if (!searchResult.ok) {
      // All providers failed, return error
      const elapsed = Date.now() - startTime;
      searchLogger.error(
        "search.error",
        {
          querySummary,
          elapsedMs: elapsed,
          transportMode,
          error: maskSensitiveText(searchResult.error.message),
        },
        requestId
      );

      return {
        ok: false,
        error: maskSensitiveText(searchResult.error.message, 200)
      };
    }

    const providerName = provider.name;

    const responseData = {
      results: searchResult.value,
      query: query,
      count: searchResult.value.length,
      provider: providerName,
      source: providerName,
      fetchedAt: new Date().toISOString(),
      untrusted_data_notice: UNTRUSTED_EXTERNAL_DATA_NOTICE,
    };

    // Cache results
    if (cache) {
      await cache.set(cacheKey, responseData);
    }

    const elapsed = Date.now() - startTime;
    searchLogger.info(
      "search.completed",
      {
        querySummary,
        elapsedMs: elapsed,
        transportMode,
        provider: providerName,
        results: searchResult.value.length,
      },
      requestId
    );

    return {
      ok: true,
      data: responseData
    };
  } catch (error: unknown) {
    const elapsed = Date.now() - startTime;
    const err = error as Error;
    const errorMessage = err.message || 'Search failed';

    searchLogger.error(
      "search.exception",
      {
        querySummary,
        elapsedMs: elapsed,
        transportMode,
        error: maskSensitiveText(errorMessage),
      },
      requestId
    );

    return {
      ok: false,
      error: maskSensitiveText(errorMessage, 200)
    };
  }
}

// Tool definition for MCP
export const SEARCH_TOOL = {
  name: "cnpj_search",
  description: `Search the web for information about Brazilian companies, CNPJ numbers, people, and more using Tavily or Perplexity.

This tool supports advanced search operators:
- site:example.com - Search within a specific domain
- intext:"exact phrase" - Find exact text in page body
- intitle:keyword - Find keyword in page title
- inurl:keyword - Find keyword in URL
- filetype:pdf - Search for specific file types (pdf, xls, doc, etc.)
- "exact phrase" - Search for exact phrase
- keyword1 OR keyword2 - Search for either keyword
- -exclude - Exclude a term from results

Common use cases:
- Find company information: "CNPJ site:gov.br"
- Search legal cases: "razao social site:jusbrasil.com.br"
- Find documents: "CNPJ filetype:pdf"
- Search social media: "company name site:linkedin.com"
- Government records: "CNPJ site:transparencia.gov.br"

Examples:
- cnpj_search({ query: "28526270000150 site:gov.br", max_results: 10 })
- cnpj_search({ query: "\"CRISTIANO AREDES\" intext:CNPJ" })
- cnpj_search({ query: "site:jusbrasil.com.br \"AC SOLUCOES\"" })`,
  inputSchema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "Search query (can include operators like site:, intext:, filetype:, etc.)"
      },
      max_results: {
        type: "number",
        description: "Maximum number of results to return (default: 5, max: 20)",
        minimum: 1,
        maximum: 20,
        default: 5
      }
    },
    required: ["query"]
  }
};
