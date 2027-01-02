---
id: TCK-0049
slug: limitar-toolmetrics-map-contra-nomes-arbitrarios-de-tools-desconhecidas
title: "Limitar toolMetrics Map contra nomes arbitrários de tools desconhecidas"
source: audit
created_at: 2027-01-01T22:01:17Z
created_by: ops
updated_at: 2027-01-01T22:44:13Z
status: done
severity: high
category: security
effort: S
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0027
linked_designs:
  - DES-0047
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
  classified_at: 2027-01-01T22:31:41Z
---
# TCK-0049 - Limitar toolMetrics Map contra nomes arbitrários de tools desconhecidas

## Contexto

Criado via scripts/ops/ticket/create.py a partir de source=audit.

## Falsificador

Antes do fix, `lib/core/tools.ts:L41,L62-L78,L163` inseria qualquer `name` arbitrário em `toolMetrics` ao lançar `Unknown tool`; `test/unit/audit-wave4-hardening.test.ts` reprova se chaves desconhecidas aparecerem fora de `__unknown__`.

## Log de transicoes

- 2027-01-01T22:01:17Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T22:31:42Z - **triaged** - Audit wave 4 (DES-0047 / DES-0045) [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow lightweight, design lightweight, verify completo]
- 2027-01-01T22:31:43Z - **designed** - DES-0047 aprovado
- 2027-01-01T22:31:45Z - **executing** - Commit 1c58180 em fix/audit-wave4-hardening [contrato do handoff forçado: branch: 'fix/audit-wave4-hardening' fora dos prefixos git-flow ('feature/', 'bugfix/', 'chore/', 'hotfix/') (DES-0192); branch: 'fix/audit-wave4-hardening' não referencia TCK-0049 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T22:31:46Z - **verifying** - P10 R2 APPROVED-WITH-NOTES (b5d21cb5)
- 2027-01-01T22:44:13Z - **done** - Wave 4 remediada e verificada (1c58180, P10 R2 APPROVED-WITH-NOTES, 562/562 testes, 0 prod vulns)
