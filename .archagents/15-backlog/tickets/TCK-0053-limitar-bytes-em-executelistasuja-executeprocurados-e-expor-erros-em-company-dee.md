---
id: TCK-0053
slug: limitar-bytes-em-executelistasuja-executeprocurados-e-expor-erros-em-company-dee
title: "Limitar bytes em executeListaSuja/executeProcurados e expor erros em company_deep_profile"
source: audit
created_at: 2027-01-01T22:03:53Z
created_by: ops
updated_at: 2027-01-01T22:44:43Z
status: done
severity: medium
category: reliability
effort: S
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0031
linked_designs:
  - DES-0051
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
  classified_at: 2027-01-01T22:32:01Z
---
# TCK-0053 - Limitar bytes em executeListaSuja/executeProcurados e expor erros em company_deep_profile

## Contexto

Criado via scripts/ops/ticket/create.py a partir de source=audit.

## Falsificador

Antes do fix, `lib/tools/legal.ts:L362,L512,L522` lia `arrayBuffer()`/`text()` sem teto de bytes e `lib/tools/company.ts:L193-L214` omitia erros de 6 sub-tools em `errors_encountered`.

## Log de transicoes

- 2027-01-01T22:03:53Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T22:32:01Z - **triaged** - Audit wave 4 (DES-0051 / DES-0045) [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow inline, design skip, verify lightweight]
- 2027-01-01T22:32:02Z - **designed** - DES-0051 aprovado
- 2027-01-01T22:32:03Z - **executing** - Commit 1c58180 em fix/audit-wave4-hardening [contrato do handoff forçado: branch: 'fix/audit-wave4-hardening' fora dos prefixos git-flow ('feature/', 'bugfix/', 'chore/', 'hotfix/') (DES-0192); branch: 'fix/audit-wave4-hardening' não referencia TCK-0053 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T22:32:04Z - **verifying** - P10 R2 APPROVED-WITH-NOTES (b5d21cb5)
- 2027-01-01T22:44:43Z - **done** - Wave 4 remediada e verificada (1c58180, P10 R2 APPROVED-WITH-NOTES, 562/562 testes, 0 prod vulns)
