---
id: TCK-0055
slug: adicionar-strict-nos-22-schemas-zod-e-untrusted-external-data-notice-nas-tools-e
title: "Adicionar .strict() nos 22 schemas Zod e UNTRUSTED_EXTERNAL_DATA_NOTICE nas tools externas"
source: audit
created_at: 2027-01-01T22:04:35Z
created_by: ops
updated_at: 2027-01-01T22:44:54Z
status: done
severity: medium
category: agentic-security
effort: M
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0033
linked_designs:
  - DES-0053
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
  classified_at: 2027-01-01T22:32:09Z
---
# TCK-0055 - Adicionar .strict() nos 22 schemas Zod e UNTRUSTED_EXTERNAL_DATA_NOTICE nas tools externas

## Contexto

Criado via scripts/ops/ticket/create.py a partir de source=audit.

## Falsificador

Antes do fix, `lib/core/tool-schemas.ts:L69-L260` e `lib/tools/core.ts:L116` (`cep_lookup` -> `CepSchema`) aceitavam chaves desconhecidas, e `search.ts`/`intelligence.ts`/`procurados_lookup` omitiam `UNTRUSTED_EXTERNAL_DATA_NOTICE`.

## Log de transicoes

- 2027-01-01T22:04:35Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T22:32:10Z - **triaged** - Audit wave 4 (DES-0053 / DES-0045) [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow lightweight, design lightweight, verify completo]
- 2027-01-01T22:32:11Z - **designed** - DES-0053 aprovado
- 2027-01-01T22:32:12Z - **executing** - Commit 1c58180 em fix/audit-wave4-hardening [contrato do handoff forçado: branch: 'fix/audit-wave4-hardening' fora dos prefixos git-flow ('feature/', 'bugfix/', 'chore/', 'hotfix/') (DES-0192); branch: 'fix/audit-wave4-hardening' não referencia TCK-0055 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T22:32:13Z - **verifying** - P10 R2 APPROVED-WITH-NOTES (b5d21cb5)
- 2027-01-01T22:44:54Z - **done** - Wave 4 remediada e verificada (1c58180, P10 R2 APPROVED-WITH-NOTES, 562/562 testes, 0 prod vulns)
