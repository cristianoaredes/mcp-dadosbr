---
executed_at: 2027-01-01T22:30:16Z
executed_runs:
  - RUN-20270101-192900-audit-wave4
---
# Playbook — DES-0045 (TCK-0047..TCK-0057)

1. `TCK-0047`: `overrides` em `package.json` (`cross-spawn >=7.1.1 <8`, `hono >=4.13.26 <5`), `@types/express ^5.0.6`, remoção de `c8`, validar `npm audit --omit=dev --audit-level=high`.
2. `TCK-0048`: `sanitizeDatajudSearchText` + `simple_query_string` em `lib/tools/legal.ts`.
3. `TCK-0049`: bucket `"__unknown__"` em `toolMetrics` (`lib/core/tools.ts`).
4. `TCK-0050`: teto `resolveMaxToolOutputChars()` em `structuredContent` (`lib/core/mcp-server.ts`).
5. `TCK-0051`: `readOnlyCache` em `cnpj_lookup` quando `minimize_pii=true` + `buildHashedCacheKey("sfn_corretora", cleanCnpj)`.
6. `TCK-0052`: `syncWorkerEnv` com `restore()` em `finally` (`handleMCPRequest` e `handleMCPEndpoint`), `1 MB` body cap (`413`) em `/mcp`, `POST /sse` e REST `parseJsonBody`, `-32602` para `params` inválidos, `mapMcpErrorStatus` nos 4 endpoints REST, parse error SSE sanitizado e `Bearer` case-insensitive.
7. `TCK-0053`: `readResponseBytesBounded` em `executeProcurados`/`executeListaSuja` + `TIMEOUTS.HTTP_REQUEST_MS` + erros por fonte em `company_deep_profile`.
8. `TCK-0054`: `maxClients` em `RateLimiter` e cleanup de `sessionTransport`/`sessionServer` em `cli-http.ts`.
9. `TCK-0055`: `.strict()` nos 29 schemas Zod (incluindo `cep_lookup` → `CepLookupSchema`) e `UNTRUSTED_EXTERNAL_DATA_NOTICE` em `search.ts`, `intelligence.ts`, `procurados_lookup`.
10. `TCK-0056`: redação de `Bearer`/`APIKey`/`api_key`/`token`/`secret`/`password`/`chave-api-dados` em `maskSensitiveText` + `requestId` em `rest.handler_error`.
11. `TCK-0057`: `smithery.yaml` `0.7.0`, `/health` e `include_partners` em `openapi.ts`/`types.ts`/`rest.ts`, remoção de import morto `createMCPServer` em `cloudflare.ts` e atualização de `.archagents/07-security-compliance.md`.

## Log de execucoes

- 2027-01-01T22:30:16Z — RUN-20270101-192900-audit-wave4 (mode=live)
