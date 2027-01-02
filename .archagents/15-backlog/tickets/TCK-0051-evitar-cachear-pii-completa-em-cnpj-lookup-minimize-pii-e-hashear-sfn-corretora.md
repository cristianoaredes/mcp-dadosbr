---
id: TCK-0051
slug: evitar-cachear-pii-completa-em-cnpj-lookup-minimize-pii-e-hashear-sfn-corretora
title: "Evitar cachear PII completa em cnpj_lookup minimize_pii e hashear sfn:corretora"
source: audit
created_at: 2027-01-01T22:02:48Z
created_by: ops
updated_at: 2027-01-01T22:44:28Z
status: done
severity: medium
category: security
effort: S
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0029
linked_designs:
  - DES-0049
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
  workflow: inline
  design: skip
  verify: lightweight
  source: routing-classifier
  classified_at: 2027-01-01T22:31:50Z
---
# TCK-0051 - Evitar cachear PII completa em cnpj_lookup minimize_pii e hashear sfn:corretora

## Contexto

Criado via scripts/ops/ticket/create.py a partir de source=audit.

## Falsificador

Antes do fix, `lib/tools/core.ts:L91-L98` gravava PII completa em cache quando `minimize_pii: true`, e `lib/tools/fiscal-banking.ts:L511` usava `sfn:corretora:${cleanCnpj}` em claro.

## Log de transicoes

- 2027-01-01T22:02:48Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T22:31:50Z - **triaged** - Audit wave 4 (DES-0049 / DES-0045) [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow inline, design skip, verify lightweight]
- 2027-01-01T22:31:51Z - **designed** - DES-0049 aprovado
- 2027-01-01T22:31:54Z - **executing** - Commit 1c58180 em fix/audit-wave4-hardening [contrato do handoff forçado: branch: 'fix/audit-wave4-hardening' fora dos prefixos git-flow ('feature/', 'bugfix/', 'chore/', 'hotfix/') (DES-0192); branch: 'fix/audit-wave4-hardening' não referencia TCK-0051 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T22:31:55Z - **verifying** - P10 R2 APPROVED-WITH-NOTES (b5d21cb5)
- 2027-01-01T22:44:28Z - **done** - Wave 4 remediada e verificada (1c58180, P10 R2 APPROVED-WITH-NOTES, 562/562 testes, 0 prod vulns)
