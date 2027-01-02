/**
 * Core tools — CNPJ lookup, CEP lookup, search, intelligence, thinking
 */

import { registerTool } from "../core/registry.js";
import { deduplicate, getPendingRequestCount, lookup } from "../core/lookup.js";
import {
    CepLookupSchema,
    CnpjIntelligenceSchema,
    CnpjLookupSchema,
    CnpjSearchSchema,
    DORK_CATEGORIES,
    SEARCH_PROVIDERS,
    SequentialThinkingSchema,
} from "../core/tool-schemas.js";
import { SEARCH_TOOL, executeSearch } from "../core/search.js";
import { CNPJ_INTELLIGENCE_TOOL, executeIntelligence } from "../core/intelligence.js";
import { SequentialThinkingProcessor, SEQUENTIAL_THINKING_TOOL } from "../core/sequential-thinking.js";
import { sanitizeExternalPayload } from "../shared/agentic-guard.js";

const CNPJ_PII_FIELDS = [
    "qsa",
    "QSA",
    "socios",
    "email",
    "emails",
    "correio_eletronico",
    "telefone",
    "telefones",
    "ddd_telefone_1",
    "ddd_telefone_2",
    "ddd_fax",
] as const;

const CNPJ_NESTED_ESTABELECIMENTO_PII_FIELDS = [
    "email",
    "ddd1",
    "telefone1",
    "ddd2",
    "telefone2",
    "ddd_fax",
    "fax",
] as const;

const CNPJ_NESTED_COMPANY_PII_FIELDS = ["members", "emails", "phones"] as const;

export function minimizeCnpjPii(data: unknown): unknown {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return data;
    }
    const copy: Record<string, unknown> = { ...(data as Record<string, unknown>) };
    for (const field of CNPJ_PII_FIELDS) {
        if (field in copy) {
            delete copy[field];
        }
    }
    if (copy.estabelecimento && typeof copy.estabelecimento === "object" && !Array.isArray(copy.estabelecimento)) {
        const est = { ...(copy.estabelecimento as Record<string, unknown>) };
        for (const field of CNPJ_NESTED_ESTABELECIMENTO_PII_FIELDS) {
            if (field in est) {
                delete est[field];
            }
        }
        copy.estabelecimento = est;
    }
    if (copy.company && typeof copy.company === "object" && !Array.isArray(copy.company)) {
        const comp = { ...(copy.company as Record<string, unknown>) };
        for (const field of CNPJ_NESTED_COMPANY_PII_FIELDS) {
            if (field in comp) {
                delete comp[field];
            }
        }
        copy.company = comp;
    }
    copy.pii_minimized = true;
    return copy;
}

// ─── CNPJ Lookup ────────────────────────────────────────────────────────────

registerTool({
    name: "cnpj_lookup",
    description: "Look up Brazilian company information by CNPJ number. Set minimize_pii=true to strip partner (QSA) and contact fields (LGPD minimization).",
    inputSchema: {
        type: "object",
        properties: {
            cnpj: { type: "string", description: "Brazilian CNPJ number (with or without formatting)" },
            minimize_pii: { type: "boolean", description: "Strip QSA/partner and contact fields (email/phone) from the returned payload (default: false)", default: false },
        },
        required: ["cnpj"],
    },
    zodSchema: CnpjLookupSchema,
    execute: async (args, apiConfig, cache) => {
        const parsed = args as { cnpj: string; minimize_pii?: boolean };
        // Never write unminimized PII to cache when minimize_pii=true
        if (parsed.minimize_pii) {
            const readOnlyCache = cache
                ? { get: <T = unknown>(key: string) => cache.get<T>(key), set: () => {} }
                : undefined;
            const result = await lookup("cnpj", parsed.cnpj, apiConfig, readOnlyCache);
            if (!result.ok) return result;
            return { ...result, data: minimizeCnpjPii(sanitizeExternalPayload(result.data)) };
        }
        const result = await lookup("cnpj", parsed.cnpj, apiConfig, cache);
        if (!result.ok) return result;
        return { ...result, data: sanitizeExternalPayload(result.data) };
    },
});

// ─── CEP Lookup ─────────────────────────────────────────────────────────────

registerTool({
    name: "cep_lookup",
    description: "Look up Brazilian address information by CEP postal code",
    inputSchema: {
        type: "object",
        properties: { cep: { type: "string", description: "Brazilian CEP postal code (with or without formatting)" } },
        required: ["cep"],
    },
    zodSchema: CepLookupSchema,
    execute: async (args, apiConfig, cache) => {
        const parsed = args as { cep: string };
        return await lookup("cep", parsed.cep, apiConfig, cache);
    },
});

// ─── CNPJ Search ────────────────────────────────────────────────────────────

registerTool({
    ...SEARCH_TOOL,
    zodSchema: CnpjSearchSchema,
    execute: async (args, _apiConfig, cache, context) => {
        const { query, max_results = 5 } = args as { query: string; max_results?: number };
        return await executeSearch(query, max_results, cache, context?.requestId);
    },
});

// ─── CNPJ Intelligence ──────────────────────────────────────────────────────

registerTool({
    ...CNPJ_INTELLIGENCE_TOOL,
    zodSchema: CnpjIntelligenceSchema,
    execute: async (args, apiConfig, cache, context) => {
        const parsed = args as {
            cnpj: string;
            categories?: typeof DORK_CATEGORIES[number][];
            provider?: typeof SEARCH_PROVIDERS[number];
            max_results_per_query?: number;
            max_results?: number;
            max_queries?: number;
            include_partners?: boolean;
        };
        return await executeIntelligence(
            {
                cnpj: parsed.cnpj,
                categories: parsed.categories,
                provider: parsed.provider,
                maxResultsPerQuery: parsed.max_results_per_query ?? parsed.max_results,
                maxQueries: parsed.max_queries,
                includePartners: parsed.include_partners,
            },
            apiConfig,
            cache,
            context?.requestId,
        );
    },
});

// ─── Sequential Thinking ────────────────────────────────────────────────────

registerTool({
    ...SEQUENTIAL_THINKING_TOOL,
    zodSchema: SequentialThinkingSchema,
    execute: async (args, _apiConfig, _cache, context) => {
        const processor = context?.thinkingProcessor ?? new SequentialThinkingProcessor();
        return processor.processThought(args);
    },
});

export { deduplicate, getPendingRequestCount, lookup };
