---
id: TCK-0054
slug: adicionar-teto-maxclients-em-ratelimiter-e-corrigir-leak-de-sessao-sse-em-cli-ht
title: "Adicionar teto maxClients em RateLimiter e corrigir leak de sessao SSE em cli-http.ts"
source: audit
created_at: 2027-01-01T22:04:11Z
created_by: ops
updated_at: 2027-01-01T22:44:48Z
status: done
severity: medium
category: performance
effort: S
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0032
linked_designs:
  - DES-0052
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
  classified_at: 2027-01-01T22:32:05Z
---
# TCK-0054 - Adicionar teto maxClients em RateLimiter e corrigir leak de sessao SSE em cli-http.ts

## Contexto

Criado via scripts/ops/ticket/create.py a partir de source=audit.

## Falsificador

Antes do fix, `lib/infrastructure/rate-limiter.ts:L20,L45-L48` crescia sem teto `maxClients` e `lib/adapters/cli-http.ts:L430-L446,L493,L520-L530` não fechava `server`/`transport` em erro/timeout.

## Log de transicoes

- 2027-01-01T22:04:11Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T22:32:05Z - **triaged** - Audit wave 4 (DES-0052 / DES-0045) [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow inline, design skip, verify lightweight]
- 2027-01-01T22:32:06Z - **designed** - DES-0052 aprovado
- 2027-01-01T22:32:08Z - **executing** - Commit 1c58180 em fix/audit-wave4-hardening [contrato do handoff forçado: branch: 'fix/audit-wave4-hardening' fora dos prefixos git-flow ('feature/', 'bugfix/', 'chore/', 'hotfix/') (DES-0192); branch: 'fix/audit-wave4-hardening' não referencia TCK-0054 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T22:32:09Z - **verifying** - P10 R2 APPROVED-WITH-NOTES (b5d21cb5)
- 2027-01-01T22:44:48Z - **done** - Wave 4 remediada e verificada (1c58180, P10 R2 APPROVED-WITH-NOTES, 562/562 testes, 0 prod vulns)
