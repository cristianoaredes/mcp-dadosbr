---
id: TCK-0059
slug: corrigir-cleanup-descartado-de-syncworkerenv-em-worker-ts-e-corrida-glob
title: "Corrigir cleanup descartado de syncWorkerEnv em worker.ts e corrida global de process.env"
source: audit
created_at: 2027-01-02T17:44:00Z
created_by: ops
updated_at: 2027-01-02T18:30:00Z
status: done
severity: high
category: reliability
effort: M
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0037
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
# TCK-0059 - Corrigir cleanup descartado de syncWorkerEnv em worker.ts e corrida global de process.env

## Contexto

Criado automaticamente pelo `/ops-audit` (Wave 5, `main` @ `b40fc04`, `v0.7.0`) a partir de `FND-0037`.

## Falsificador

lib/workers/worker.ts:L199 descarta restoreEnv de syncWorkerEnv(env) e requests concorrentes competem por process.env global; WORKER_ENV_KEYS omite LOG_LEVEL/timeouts.

## Log de transicoes

- 2027-01-02T17:44:00Z - **raw** - criado a partir de FND-0037 no `/ops-audit` Wave 5.
- 2027-01-02T17:55:00Z - **triaged** - Wave 5 triage (L3 --auto confirmado pelo operador)
- 2027-01-02T17:55:00Z - **designed** - DES-0056 aprovado (com threat model SC-3)
- 2027-01-02T17:55:00Z - **executing** - Executando em fix/audit-wave5-hardening
- 2027-01-02T18:30:00Z - **verifying** - P10 R1 REJECTED (5 bloqueantes) -> corrigidos -> R2 APPROVED-WITH-NOTES (11219d5e)
- 2027-01-02T18:30:00Z - **done** - Wave 5 concluida e verificada (575/575 testes, 0 prod vulns, 0 node:* no Worker)
