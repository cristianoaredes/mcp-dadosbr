---
id: TCK-0057
slug: sincronizar-docs-archagents-meta-json-smithery-yaml-0-7-0-openapi-ts-e-import-mo
title: "Sincronizar docs .archagents/, _meta.json, smithery.yaml 0.7.0, openapi.ts e import morto Worker"
source: audit
created_at: 2027-01-01T22:04:57Z
created_by: ops
updated_at: 2027-01-01T22:45:04Z
status: done
severity: medium
category: architecture
effort: M
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0035
linked_designs:
  - DES-0055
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
  classified_at: 2027-01-01T22:32:19Z
---
# TCK-0057 - Sincronizar docs .archagents/, _meta.json, smithery.yaml 0.7.0, openapi.ts e import morto Worker

## Contexto

Criado via scripts/ops/ticket/create.py a partir de source=audit.

## Falsificador

Antes do fix, `smithery.yaml:L5` declarava `0.6.0`, `lib/workers/openapi.ts:L141-L194` omitia `/health` e `include_partners`, `lib/workers/rest.ts` não encaminhava `include_partners` e `lib/adapters/cloudflare.ts:L1` importava `createMCPServer` sem uso.

## Log de transicoes

- 2027-01-01T22:04:57Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T22:32:20Z - **triaged** - Audit wave 4 (DES-0055 / DES-0045) [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow lightweight, design lightweight, verify completo]
- 2027-01-01T22:32:21Z - **designed** - DES-0055 aprovado
- 2027-01-01T22:32:23Z - **executing** - Commit 1c58180 em fix/audit-wave4-hardening [contrato do handoff forçado: branch: 'fix/audit-wave4-hardening' fora dos prefixos git-flow ('feature/', 'bugfix/', 'chore/', 'hotfix/') (DES-0192); branch: 'fix/audit-wave4-hardening' não referencia TCK-0057 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T22:32:24Z - **verifying** - P10 R2 APPROVED-WITH-NOTES (b5d21cb5)
- 2027-01-01T22:45:04Z - **done** - Wave 4 remediada e verificada (1c58180, P10 R2 APPROVED-WITH-NOTES, 562/562 testes, 0 prod vulns)
