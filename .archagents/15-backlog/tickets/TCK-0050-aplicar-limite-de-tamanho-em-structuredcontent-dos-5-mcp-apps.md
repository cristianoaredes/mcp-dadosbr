---
id: TCK-0050
slug: aplicar-limite-de-tamanho-em-structuredcontent-dos-5-mcp-apps
title: "Aplicar limite de tamanho em structuredContent dos 5 MCP Apps"
source: audit
created_at: 2027-01-01T22:02:14Z
created_by: ops
updated_at: 2027-01-01T22:44:23Z
status: done
severity: high
category: agentic-security
effort: S
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0028
linked_designs:
  - DES-0048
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
  classified_at: 2027-01-01T22:31:46Z
---
# TCK-0050 - Aplicar limite de tamanho em structuredContent dos 5 MCP Apps

## Contexto

Criado via scripts/ops/ticket/create.py a partir de source=audit.

## Falsificador

Antes do fix, `lib/core/mcp-server.ts:L191-L219` devolvia `structuredContent` sem checar `resolveMaxToolOutputChars()`.

## Log de transicoes

- 2027-01-01T22:02:14Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T22:31:46Z - **triaged** - Audit wave 4 (DES-0048 / DES-0045) [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow lightweight, design lightweight, verify completo]
- 2027-01-01T22:31:47Z - **designed** - DES-0048 aprovado
- 2027-01-01T22:31:49Z - **executing** - Commit 1c58180 em fix/audit-wave4-hardening [contrato do handoff forçado: branch: 'fix/audit-wave4-hardening' fora dos prefixos git-flow ('feature/', 'bugfix/', 'chore/', 'hotfix/') (DES-0192); branch: 'fix/audit-wave4-hardening' não referencia TCK-0050 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T22:31:49Z - **verifying** - P10 R2 APPROVED-WITH-NOTES (b5d21cb5)
- 2027-01-01T22:44:23Z - **done** - Wave 4 remediada e verificada (1c58180, P10 R2 APPROVED-WITH-NOTES, 562/562 testes, 0 prod vulns)
