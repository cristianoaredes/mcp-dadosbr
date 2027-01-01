---
id: TCK-0056
slug: mascarar-tokens-em-masksensitivetext-propagar-requestid-em-rest-handler-error-e
title: "Mascarar tokens em maskSensitiveText, propagar requestId em rest.handler_error e estruturar logs"
source: audit
created_at: 2027-01-01T22:04:43Z
created_by: ops
updated_at: 2027-01-01T22:44:59Z
status: done
severity: medium
category: observability
effort: S
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0034
linked_designs:
  - DES-0054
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
  classified_at: 2027-01-01T22:32:13Z
---
# TCK-0056 - Mascarar tokens em maskSensitiveText, propagar requestId em rest.handler_error e estruturar logs

## Contexto

Criado via scripts/ops/ticket/create.py a partir de source=audit.

## Falsificador

Antes do fix, `lib/shared/log-redaction.ts:L49-L64` não mascarava `Bearer`/`APIKey`/`api_key`/`chave-api-dados` e `lib/workers/rest.ts:L64-L68` omitia `requestId` em `rest.handler_error`.

## Log de transicoes

- 2027-01-01T22:04:43Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T22:32:13Z - **triaged** - Audit wave 4 (DES-0054 / DES-0045) [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow inline, design skip, verify lightweight]
- 2027-01-01T22:32:14Z - **designed** - DES-0054 aprovado
- 2027-01-01T22:32:17Z - **executing** - Commit 1c58180 em fix/audit-wave4-hardening [contrato do handoff forçado: branch: 'fix/audit-wave4-hardening' fora dos prefixos git-flow ('feature/', 'bugfix/', 'chore/', 'hotfix/') (DES-0192); branch: 'fix/audit-wave4-hardening' não referencia TCK-0056 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T22:32:18Z - **verifying** - P10 R2 APPROVED-WITH-NOTES (b5d21cb5)
- 2027-01-01T22:44:59Z - **done** - Wave 4 remediada e verificada (1c58180, P10 R2 APPROVED-WITH-NOTES, 562/562 testes, 0 prod vulns)
