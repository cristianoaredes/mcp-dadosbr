---
id: DES-0056
created_at: 2027-01-02T17:55:00Z
status: approved
tickets:
  - TCK-0058
  - TCK-0059
  - TCK-0060
  - TCK-0061
  - TCK-0062
  - TCK-0063
  - TCK-0064
  - TCK-0065
  - TCK-0066
  - TCK-0067
  - TCK-0068
  - TCK-0069
  - TCK-0070
  - TCK-0071
  - TCK-0072
  - TCK-0073
base_commit: b40fc04
branch: fix/audit-wave5-hardening
security_sensitive: true
---
# DES-0056 — Audit Wave 5 Hardening (TCK-0058..TCK-0073)

## Objetivo e Escopo

Remediar os 16 achados confirmados (`FND-0036`..`FND-0051`) da auditoria pós-Wave-4 (`main` @ `b40fc04`, `v0.7.0`) nas 8 dimensões ativas (`security`, `reliability`, `performance`, `architecture`, `agentic-security`, `observability`, `test-coverage`, `dependency`), preservando compatibilidade de APIs públicas e o catálogo de 29 ferramentas / 5 MCP Apps.

## Threat Model (SAFETY.md §SC-3)

| Ameaça | Vetor | Controle aplicado |
|---|---|---|
| SSRF / vazamento de credencial em redirect | `httpJson()` seguindo HTTP 3xx (`rdap.org` ou `authHeaders`) | `redirect: "manual"`; rejeita redirects com `authHeaders` ou para destinos não-HTTPS / loopback / RFC1918 / link-local (`TCK-0058`) |
| Poluição/corrida de segredos no Worker | `syncWorkerEnv(env)` descartado em `worker.ts` + mutação global de `process.env` | `try/finally` em `worker.ts` + `AsyncLocalStorage` / request-scoped env override com fallback seguro e `WORKER_ENV_KEYS` alinhado (`TCK-0059`) |
| OOM / DoS por payload chunked sem `Content-Length` | `arrayBuffer()`, `request.text()`, `resp.json()` sem teto em streaming | Helper Web-standard `readBodyBytesBounded()` / `readTextBounded()` usando `getReader()` com `reader.cancel()` imediato ao exceder `maxBytes` (`TCK-0060`) |
| Colapso de proteção CircuitBreaker | Resposta lenta pré-`OPEN` fecha disjuntor ativo | Contador monotônico `generation` por transição (`TCK-0061`) |
| Injeção CRLF / JSON-RPC inválido / leakage de erro | `POST /sse` `id:` sem sanitização; JSON-RPC raiz `"null"`; `error.message` bruto no Worker | Sanitização/regex de SSE `id`/`event`, validação de objeto JSON-RPC raiz (`-32600`), erro interno sanitizado e mascarado (`TCK-0063`) |
| Exposição de `NPM_TOKEN` / supply-chain CI | `publish-dev` gravando `~/.npmrc` sem `persist-credentials: false`; tags mutáveis | `persist-credentials: false`, `registry-url` + `NODE_AUTH_TOKEN`, `env:` para inputs e gate `environment:` (`TCK-0064`; SHA pinning documentado/aplicado onde SHAs verificáveis existirem — sem inventar SHAs) |
| ReDoS polinomial & slug não sanitizado | `parseProcuradosHtml` regex com `\s*\n?\s*` sobreposto | Regex sem sobreposição + validação `/^[A-Za-z0-9._-]+$/` (`TCK-0065`) |
| Esgotamento de cota KV | `GET /health` público fazendo `kv.get()` a cada request | Cache em memória do isolate (TTL 20s) + alinhamento de reporting `MCP_CACHE`/`MCP_KV` (`TCK-0066`) |
| Prompt injection / esquemas inseguros / URL maliciosa | `result.url` bruto; 7 tools sem `UNTRUSTED_EXTERNAL_DATA_NOTICE`; `smithery.ts` sem `.strict()` | Validação HTTP(S) sem credenciais em `result.url`, sanitização/notice nas 7 tools restantes e `.strict()` em `smithery.ts` (`TCK-0067`) |
| Vazamento de segredos em logs / cliente | `maskSensitiveText` falha em JSON quotes / `X-API-Key` / `Basic`; erros não mascarados | Regex expandida + máscara em erros retornados ao cliente + `createLogger` (`TCK-0070`) |

## Decisões de Arquitetura e Contratos

- **`lib/config/shared.ts` (novo, Web-standard puro):** concentra constantes, `ALLOWED_CNPJ_HOSTS`, `ALLOWED_CEP_HOSTS`, `validateUrl`, `resolveCacheTTL`, `parsePositiveInt` e `isPrivateOrLoopbackHost`, sem qualquer import `node:*`. `lib/config/index.ts` reexporta tudo e isola `readFileSync` (`.mcprc.json`) apenas para Node; `lib/workers/*`, `lib/adapters/cloudflare.ts`, `lib/core/http-client.ts` e `lib/tools/*` importam `lib/config/shared.ts`, removendo `node:fs`/`node:path` do grafo do Worker (`TCK-0062`).
- **`lib/shared/bounded-read.ts` (novo, Web-standard puro):** implementa `readResponseBytesBounded`, `readRequestTextBounded` e `readResponseJsonBounded` via `ReadableStream.getReader()` com cancelamento imediato ao ultrapassar o limite (`TCK-0060`).
- **Compatibilidade de `cloudflare.ts:496`:** `handleMCPEndpoint` passa a sanitizar `data` em `500` (não vaza `error.message` bruto ao cliente), com ajuste correspondente em `test/unit/worker-rest-cloudflare.test.ts`.
- **Workflows (`TCK-0064`):** sem disparo de deploy/release; SHAs de commit de actions não serão inventados offline — manteremos tags existentes onde não houver SHA verificado localmente e registraremos explicitamente no relatório/PR.
- **Dependências (`TCK-0073`):** remoção segura de `msw` não usado; `wrangler` e `standard-version` ficam documentados para evitar major upgrades quebrantes sem validação de deploy/release.

## Verificação Planejada

- `npx vitest run --coverage`
- `npm run build` (`tsc && npm run build:apps`)
- `npm run build:worker` (`tsc -p tsconfig.worker.json`)
- `npm run test:transport`
- `npm audit --omit=dev --audit-level=high`
- `secret-scan.sh` nos arquivos alterados
- Revisão independente P10 (`research` subagent em contexto fresco)
