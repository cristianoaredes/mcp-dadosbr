---
id: TCK-0062
slug: desacoplar-node-fs-node-path-de-lib-config-index-ts-no-grafo-do-cloudfla
title: "Desacoplar node:fs/node:path de lib/config/index.ts no grafo do Cloudflare Worker"
source: audit
created_at: 2027-01-02T17:44:00Z
created_by: ops
updated_at: 2027-01-02T18:30:00Z
status: done
severity: high
category: architecture
effort: M
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0040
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
  - check: "npm run build:worker && npx vitest run test/unit/config.test.ts"
    expect: passed
---
# TCK-0062 - Desacoplar node:fs/node:path de lib/config/index.ts no grafo do Cloudflare Worker

## Contexto

Criado automaticamente pelo `/ops-audit` (Wave 5, `main` @ `b40fc04`, `v0.7.0`) a partir de `FND-0040`.

## Falsificador

lib/config/index.ts:L1-L2 e o unico arquivo com imports node:* alcancavel a partir de lib/workers/worker.ts e executa readFileSync(.mcprc.json) no Worker.

## Log de transicoes

- 2027-01-02T17:44:00Z - **raw** - criado a partir de FND-0040 no `/ops-audit` Wave 5.
- 2027-01-02T17:55:00Z - **triaged** - Wave 5 triage (L3 --auto confirmado pelo operador)
- 2027-01-02T17:55:00Z - **designed** - DES-0056 aprovado (com threat model SC-3)
- 2027-01-02T17:55:00Z - **executing** - Executando em fix/audit-wave5-hardening
- 2027-01-02T18:30:00Z - **verifying** - P10 R1 REJECTED (5 bloqueantes) -> corrigidos -> R2 APPROVED-WITH-NOTES (11219d5e)
- 2027-01-02T18:30:00Z - **done** - Wave 5 concluida e verificada (575/575 testes, 0 prod vulns, 0 node:* no Worker)
