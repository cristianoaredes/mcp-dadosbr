---
id: TCK-0032
slug: mascarar-clientip-em-logs-de-auth-rate-limit-e-corrigir-alegacao-lgpd-em-metrica
title: "Mascarar clientIp em logs de auth/rate-limit e corrigir alegacao LGPD em metricas.md"
source: audit
created_at: 2026-11-21T13:09:41Z
created_by: ops
updated_at: 2027-01-01T21:25:33Z
status: done
severity: medium
category: compliance-br
effort: S
flow: normal
ceremony: full
business_impact: ""
linked_findings:
  - FND-0017
linked_designs: []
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
  workflow: inline
  design: skip
  verify: lightweight
  source: routing-classifier
  classified_at: 2027-01-01T21:22:06Z
---
# TCK-0032 - Mascarar clientIp em logs de auth/rate-limit e corrigir alegacao LGPD em metricas.md

## Contexto

Criado via `scripts/ops/ticket/create.py` a partir de `source=audit` (re-auditoria pós-remediação na revisão `a3a2e12`, `--compliance`), vinculado a **`FND-0017`** (`compliance-br`, `medium`).

**Problema:** Logs de autenticação e rate limiting registram `clientIp` sem mascaramento/pseudonimização obrigatória independente de `NODE_ENV`, e o documento `docs/pt-br/desenvolvimento/metricas.md` contém afirmação imprecisa de conformidade LGPD automática.

**Evidências (`a3a2e12`):**
- `lib/workers/auth.ts:L71-L84`
- `lib/adapters/cli-http.ts:L322-L327`
- `docs/pt-br/desenvolvimento/metricas.md:L11,L179-L183`
- `lib/infrastructure/logger.ts:L55-L108`
- `lib/shared/log-redaction.ts:L17-L32`

**Mitigação sugerida:**
- Mascarar/pseudonimizar `clientIp` em `lib/workers/auth.ts` e `lib/adapters/cli-http.ts` independentemente de `NODE_ENV`.
- Corrigir `docs/pt-br/desenvolvimento/metricas.md` removendo declaração falsa/exagerada de conformidade LGPD automática.

## Falsificador

Antes do fix, `lib/workers/auth.ts:L71-L84` e `lib/adapters/cli-http.ts:L322-L327` logam `clientIp` sem mascaramento incondicional a `NODE_ENV`, e `docs/pt-br/desenvolvimento/metricas.md:L11,L179-L183` mantém alegação incorreta de conformidade LGPD automática.

## Log de transicoes

- 2026-11-21T13:09:41Z - **raw** - criado via scripts/ops/ticket/create.py.
- 2027-01-01T21:22:06Z - **triaged** - LGPD wave 3: FND-0017 maskClientIp incondicional e metricas.md [aceite reescrito: 1 critério(s)] [depth_decision do routing-classifier: workflow inline, design skip, verify lightweight]
- 2027-01-01T21:22:07Z - **executing** - Inline fast-track em feature/lgpd-compliance-wave3 [contrato do handoff forçado: design: linked_designs vazio — vincule um DES antes de designed; playbook: sem linked_designs para derivar playbook — vincule um DES aprovado com --design DES-NNNN; branch: 'feature/lgpd-compliance-wave3' não referencia TCK-0032 (convenção <prefix>/TCK-NNNN-<slug>)]
- 2027-01-01T21:22:07Z - **verifying** - P10 round 2 APPROVED (dc99d647)
- 2027-01-01T21:25:33Z - **done** - TCK-0032 remediado e verificado (P10 R2 APPROVED, 553/553 testes, builds verdes)
