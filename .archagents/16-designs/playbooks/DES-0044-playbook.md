---
executed_at: 2027-01-01T21:22:05Z
executed_runs:
  - RUN-20270101-182000-lgpd-wave3
---
# Playbook — DES-0044 (TCK-0031)

1. Adicionar `options?: { includePartners?: boolean }` em `buildDorks` (`lib/core/dork-templates.ts`).
2. Propagar `include_partners` em `lib/core/tool-schemas.ts`, `lib/tools/core.ts` e `lib/core/intelligence.ts`.
3. Propagar e impor `MCP_DISABLE_PARTNER_DORKS=true` em `lib/adapters/cloudflare.ts` e `lib/core/intelligence.ts`.
4. Documentar transferência internacional LGPD Art. 33 em `PRIVACY.md` e `README.md`.
5. Validar com `npx vitest run`, `npm run build`, `npm run build:worker` e verificação independente P10 (`VER-20270101-182113-lgpd-wave3`).

## Log de execucoes

- 2027-01-01T21:22:05Z — RUN-20270101-182000-lgpd-wave3 (mode=live)
