---
id: DES-0044
slug: documentar-transferencia-internacional-lgpd-e-adicionar-opt-out-de-pii-de-socios
title: "Documentar transferência internacional LGPD e adicionar opt-out de PII de sócios (QSA) em OSINT"
created_at: 2027-01-01T21:20:00Z
status: approved
ticket: TCK-0031
type: design
scope_files_new:
  - test/unit/lgpd-wave3-compliance.test.ts
scope_files_modified:
  - lib/core/dork-templates.ts
  - lib/core/intelligence.ts
  - lib/core/tool-schemas.ts
  - lib/tools/core.ts
  - lib/adapters/cloudflare.ts
  - PRIVACY.md
  - README.md
scope_files_deleted: []
blast_radius: low
acceptance_delta: unchanged
---
# DES-0044 - TCK-0031 (FND-0016)

## Problema

Os fluxos de `cnpj_intelligence` enviavam dorks nominais de sócios (QSA) nas categorias `partners` e `social_media` sem opt-out por chamada nem política de servidor propagada no Cloudflare Worker, e `README.md`/`PRIVACY.md` precisavam detalhar transferência internacional (LGPD Art. 33).

## Solução

1. Adicionar `options?: { includePartners?: boolean }` em `buildDorks` bloqueando os 3 blocos nominais de sócios (`partners` x2 e `social_media` x1) quando `includePartners === false`.
2. Expor `include_partners?: boolean` em `CNPJ_INTELLIGENCE_TOOL`, `CnpjIntelligenceSchema` e `lib/tools/core.ts`.
3. Impor `MCP_DISABLE_PARTNER_DORKS=true` de forma estrita no servidor (`!disablePartnersEnv && options.includePartners !== false`) e propagar a chave em `Env`/`WORKER_ENV_KEYS` de `lib/adapters/cloudflare.ts`.
4. Atualizar `PRIVACY.md` e `README.md` com salvaguardas LGPD Art. 33 (Tavily, Perplexity, Cloudflare Workers), `MCP_DISABLE_PARTNER_DORKS`, `include_partners`, `minimize_pii` e retenção/exclusão de cache.
