---
id: TCK-0066
slug: cachear-probe-kv-de-health-e-alinhar-mcp-cache-mcp-kv-no-worker
title: "Cachear probe KV de /health e alinhar MCP_CACHE/MCP_KV no Worker"
source: audit
created_at: 2027-01-02T17:44:00Z
created_by: ops
updated_at: 2027-01-02T18:30:00Z
status: done
severity: medium
category: security
effort: S
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0044
linked_designs:
  - DES-0056
linked_runs:
  - RUN-20270102-153000-audit-wave5
linked_verifications:
  - VER-20270102-153000-audit-wave5
linked_docs: []
external_refs: []
external_sync: []
blocks: []
blocked_by: []
related: []
acceptance:
  - check: "npx vitest run test/unit/worker-rest-cloudflare.test.ts"
    expect: passed
---
# TCK-0066 - Cachear probe KV de /health e alinhar MCP_CACHE/MCP_KV no Worker

## Contexto

Criado automaticamente pelo `/ops-audit` (Wave 5, `main` @ `b40fc04`, `v0.7.0`) a partir de `FND-0044`.

## Falsificador

GET /health e publico sem rate limit e executa kv.get() em toda chamada; handleHealthCheck checa MCP_CACHE ?? MCP_KV enquanto handleMCPRequest usa apenas MCP_CACHE.

## Log de transicoes

- 2027-01-02T17:44:00Z - **raw** - criado a partir de FND-0044 no `/ops-audit` Wave 5.
- 2027-01-02T17:55:00Z - **triaged** - Wave 5 triage (L3 --auto confirmado pelo operador)
- 2027-01-02T17:55:00Z - **designed** - DES-0056 aprovado (com threat model SC-3)
- 2027-01-02T17:55:00Z - **executing** - Executando em fix/audit-wave5-hardening
- 2027-01-02T18:30:00Z - **verifying** - P10 R1 REJECTED (5 bloqueantes) -> corrigidos -> R2 APPROVED-WITH-NOTES (11219d5e)
- 2027-01-02T18:30:00Z - **done** - Wave 5 concluida e verificada (575/575 testes, 0 prod vulns, 0 node:* no Worker)
