---
id: TCK-0061
slug: adicionar-contador-generation-ao-circuitbreaker-para-ignorar-sucessos-ob
title: "Adicionar contador generation ao CircuitBreaker para ignorar sucessos obsoletos"
source: audit
created_at: 2027-01-02T17:44:00Z
created_by: ops
updated_at: 2027-01-02T18:30:00Z
status: done
severity: high
category: reliability
effort: S
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0039
linked_designs:
  - DES-0056
linked_runs:
  - RUN-20270102-153000-audit-wave5
linked_verifications:
  - VER-20270102-153000-audit-wave5
linked_docs: []
external_refs: []
external_sync: []
blocks: []
blocked_by: []
related: []
acceptance:
  - check: "npx vitest run test/unit/circuit-breaker.test.ts"
    expect: passed
---
# TCK-0061 - Adicionar contador generation ao CircuitBreaker para ignorar sucessos obsoletos

## Contexto

Criado automaticamente pelo `/ops-audit` (Wave 5, `main` @ `b40fc04`, `v0.7.0`) a partir de `FND-0039`.

## Falsificador

lib/infrastructure/http/circuit-breaker.ts:L30-L79 nao checa epoca/geracao em onSuccess()/onFailure(), permitindo que request lenta feche disjuntor OPEN.

## Log de transicoes

- 2027-01-02T17:44:00Z - **raw** - criado a partir de FND-0039 no `/ops-audit` Wave 5.
- 2027-01-02T17:55:00Z - **triaged** - Wave 5 triage (L3 --auto confirmado pelo operador)
- 2027-01-02T17:55:00Z - **designed** - DES-0056 aprovado (com threat model SC-3)
- 2027-01-02T17:55:00Z - **executing** - Executando em fix/audit-wave5-hardening
- 2027-01-02T18:30:00Z - **verifying** - P10 R1 REJECTED (5 bloqueantes) -> corrigidos -> R2 APPROVED-WITH-NOTES (11219d5e)
- 2027-01-02T18:30:00Z - **done** - Wave 5 concluida e verificada (575/575 testes, 0 prod vulns, 0 node:* no Worker)
