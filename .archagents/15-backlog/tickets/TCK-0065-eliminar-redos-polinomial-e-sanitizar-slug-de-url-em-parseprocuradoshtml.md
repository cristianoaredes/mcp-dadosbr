---
id: TCK-0065
slug: eliminar-redos-polinomial-e-sanitizar-slug-de-url-em-parseprocuradoshtml
title: "Eliminar ReDoS polinomial e sanitizar slug de URL em parseProcuradosHtml"
source: audit
created_at: 2027-01-02T17:44:00Z
created_by: ops
updated_at: 2027-01-02T18:30:00Z
status: done
severity: medium
category: security
effort: S
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0043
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
  - check: "npx vitest run test/unit/audit-wave4-hardening.test.ts"
    expect: passed
---
# TCK-0065 - Eliminar ReDoS polinomial e sanitizar slug de URL em parseProcuradosHtml

## Contexto

Criado automaticamente pelo `/ops-audit` (Wave 5, `main` @ `b40fc04`, `v0.7.0`) a partir de `FND-0043`.

## Falsificador

lib/tools/legal.ts:L276-L284 tem quantificadores sobrepostos (\s*\n?\s* e [^<]+) e interpola match[1] sem validacao na URL.

## Log de transicoes

- 2027-01-02T17:44:00Z - **raw** - criado a partir de FND-0043 no `/ops-audit` Wave 5.
- 2027-01-02T17:55:00Z - **triaged** - Wave 5 triage (L3 --auto confirmado pelo operador)
- 2027-01-02T17:55:00Z - **designed** - DES-0056 aprovado (com threat model SC-3)
- 2027-01-02T17:55:00Z - **executing** - Executando em fix/audit-wave5-hardening
- 2027-01-02T18:30:00Z - **verifying** - P10 R1 REJECTED (5 bloqueantes) -> corrigidos -> R2 APPROVED-WITH-NOTES (11219d5e)
- 2027-01-02T18:30:00Z - **done** - Wave 5 concluida e verificada (575/575 testes, 0 prod vulns, 0 node:* no Worker)
