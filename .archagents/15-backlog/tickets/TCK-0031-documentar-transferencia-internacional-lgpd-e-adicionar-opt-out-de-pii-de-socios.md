---
id: TCK-0031
slug: documentar-transferencia-internacional-lgpd-e-adicionar-opt-out-de-pii-de-socios
title: "Documentar transferencia internacional LGPD e adicionar opt-out de PII de socios (QSA) em OSINT"
source: audit
created_at: 2026-11-21T13:09:40Z
created_by: ops
updated_at: 2027-01-01T21:25:23Z
status: done
severity: medium
category: compliance-br
effort: M
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0016
linked_designs:
  - DES-0044
linked_runs:
  - RUN-20270101-182000-lgpd-wave3
linked_verifications:
  - VER-20270101-182113-lgpd-wave3
linked_docs:
  - .archagents/07-security-compliance.md
external_refs: []
external_sync: []
blocks: []
blocked_by: []
related: []
acceptance:
  - check: "npx vitest run test/unit/lgpd-wave3-compliance.test.ts"
    expect: passed
depth_decision:
  workflow: lightweight
  design: lightweight
  verify: completo
  source: routing-classifier
  classified_at: 2027-01-01T21:22:03Z
---
# TCK-0031 - Documentar transferencia internacional LGPD e adicionar opt-out de PII de socios (QSA) em OSINT

## Contexto

Criado via `scripts/ops/ticket/create.py` a partir de `source=audit` (re-auditoria pós-remediação na revisão `a3a2e12`, `--compliance`), vinculado a **`FND-0016`** (`compliance-br`, `medium`).

**Problema:** Fluxos de OSINT/inteligência enviam dorks nominais de sócios (QSA/redes sociais) para provedores de busca externos (Tavily, Perplexity) sem flag de opt-out/opt-in dedicada, e a documentação não explicita o enquadramento de transferência internacional de dados (LGPD Art. 33) envolvendo Tavily, Perplexity e Cloudflare.

**Evidências (`a3a2e12`):**
- `lib/core/dork-templates.ts:L180-L203,L279-L292,L447-L465`
- `lib/core/intelligence.ts:L263-L323`
- `lib/core/search-providers.ts:L79-L86,L168-L188`
- `lib/tools/company.ts:L202-L204`
- `lib/tools/osint.ts:L29,L53,L74,L84`
- `README.md:L117-L119,L284-L295`

**Mitigação sugerida:**
- Documentar transferência internacional de dados (LGPD Art. 33) para Tavily, Perplexity e Cloudflare.
- Adicionar flag/configuração para desabilitar dorks nominais de sócios (`partners`/`social_media`) ou exigir opt-in explícito.

## Falsificador

Antes do fix, `lib/core/dork-templates.ts:L180-L203,L279-L292,L447-L465`, `lib/core/intelligence.ts:L263-L323` e `lib/core/search-providers.ts:L79-L86,L168-L188` constroem e disparam queries nominais de sócios a provedores externos sem opt-out/opt-in dedicado, e `README.md:L117-L119,L284-L295` omite documentação de transferência internacional LGPD Art. 33.

## Log de transicoes

- 2026-11-21T13:09:40Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T21:22:03Z - **triaged** - LGPD wave 3: FND-0016 opt-out socios OSINT e Art. 33 docs [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow lightweight, design lightweight, verify completo]
- 2027-01-01T21:22:04Z - **designed** - DES-0044 aprovado
- 2027-01-01T21:22:05Z - **executing** - Execucao em branch compartilhada wave3 feature/lgpd-compliance-wave3 [contrato do handoff forçado: branch: 'feature/lgpd-compliance-wave3' não referencia TCK-0031 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T21:22:05Z - **verifying** - P10 round 2 APPROVED (dc99d647)
- 2027-01-01T21:25:23Z - **done** - TCK-0031 remediado e verificado (P10 R2 APPROVED, 553/553 testes, builds verdes)
