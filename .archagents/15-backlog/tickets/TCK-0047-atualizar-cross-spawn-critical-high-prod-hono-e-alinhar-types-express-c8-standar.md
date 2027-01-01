---
id: TCK-0047
slug: atualizar-cross-spawn-critical-high-prod-hono-e-alinhar-types-express-c8-standar
title: "Atualizar cross-spawn (critical/high prod), hono e alinhar @types/express/c8/standard-version"
source: audit
created_at: 2027-01-01T22:00:38Z
created_by: ops
updated_at: 2027-01-01T22:44:01Z
status: done
severity: critical
category: dependency
effort: M
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0025
linked_designs:
  - DES-0045
linked_runs:
  - RUN-20270101-192900-audit-wave4
linked_verifications:
  - VER-20270101-192900-audit-wave4
linked_docs: []
external_refs: []
external_sync: []
blocks: []
blocked_by: []
related: []
acceptance:
  - check: "npx vitest run test/unit/audit-wave4-hardening.test.ts"
    expect: passed
depth_decision:
  workflow: lightweight
  design: lightweight
  verify: completo
  source: routing-classifier
  classified_at: 2027-01-01T22:30:10Z
---
# TCK-0047 - Atualizar cross-spawn (critical/high prod), hono e alinhar @types/express/c8/standard-version

## Contexto

Criado via scripts/ops/ticket/create.py a partir de source=audit.

## Falsificador

Antes do fix, `npm audit --omit=dev --audit-level=high` falhava com `cross-spawn@7.0.6` (`GHSA-ghv9-86vm-4v8m` critical, `GHSA-m6qr-m48x-3xhh`/`GHSA-w3gc-668g-rf8f` high) e `package.json:L108,L112` declarava `@types/express@^4.17.21` e `c8@^9.0.0` não usado.

## Log de transicoes

- 2027-01-01T22:00:38Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T22:30:11Z - **triaged** - Audit wave 4 (DES-0045) [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow lightweight, design lightweight, verify completo]
- 2027-01-01T22:30:12Z - **designed** - DES-0045 aprovado
- 2027-01-01T22:30:16Z - **executing** - Commit 1c58180 em fix/audit-wave4-hardening [contrato do handoff forçado: branch: 'fix/audit-wave4-hardening' fora dos prefixos git-flow ('feature/', 'bugfix/', 'chore/', 'hotfix/') (DES-0192); branch: 'fix/audit-wave4-hardening' não referencia TCK-0047 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T22:30:18Z - **verifying** - P10 R2 APPROVED-WITH-NOTES (b5d21cb5)
- 2027-01-01T22:44:01Z - **done** - Wave 4 remediada e verificada (1c58180, P10 R2 APPROVED-WITH-NOTES, 562/562 testes, 0 prod vulns)
