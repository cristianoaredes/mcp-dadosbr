---
id: TCK-0052
slug: worker-limite-de-body-1mb-isolar-syncworkerenv-validar-params-e-sanitizar-erros
title: "Worker: limite de body 1MB, isolar syncWorkerEnv, validar params e sanitizar erros SSE/REST"
source: audit
created_at: 2027-01-01T22:03:14Z
created_by: ops
updated_at: 2027-01-01T22:44:34Z
status: done
severity: medium
category: security
effort: M
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0030
linked_designs:
  - DES-0050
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
  classified_at: 2027-01-01T22:31:56Z
---
# TCK-0052 - Worker: limite de body 1MB, isolar syncWorkerEnv, validar params e sanitizar erros SSE/REST

## Contexto

Criado via scripts/ops/ticket/create.py a partir de source=audit.

## Falsificador

Antes do fix, `lib/adapters/cloudflare.ts:L53-L71,L289-L292,L373`, `lib/workers/sse.ts:L228,L253-L256`, `lib/workers/rest.ts:L41-L59,L105-L120` e `lib/workers/auth.ts:L65` não impunham teto `1MB` (`413`), vazavam `env`/`error.data` e não validavam `params` (`-32602`).

## Log de transicoes

- 2027-01-01T22:03:14Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T22:31:56Z - **triaged** - Audit wave 4 (DES-0050 / DES-0045) [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow lightweight, design lightweight, verify completo]
- 2027-01-01T22:31:57Z - **designed** - DES-0050 aprovado
- 2027-01-01T22:31:59Z - **executing** - Commit 1c58180 em fix/audit-wave4-hardening [contrato do handoff forçado: branch: 'fix/audit-wave4-hardening' fora dos prefixos git-flow ('feature/', 'bugfix/', 'chore/', 'hotfix/') (DES-0192); branch: 'fix/audit-wave4-hardening' não referencia TCK-0052 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T22:32:00Z - **verifying** - P10 R2 APPROVED-WITH-NOTES (b5d21cb5)
- 2027-01-01T22:44:34Z - **done** - Wave 4 remediada e verificada (1c58180, P10 R2 APPROVED-WITH-NOTES, 562/562 testes, 0 prod vulns)
