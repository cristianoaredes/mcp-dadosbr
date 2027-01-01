---
executed_at: 2027-01-01T21:22:03Z
executed_runs:
  - RUN-20270101-182000-lgpd-wave3
---
# Playbook — DES-0043 (TCK-0030)

1. Adicionar `lib/shared/cache-keys.ts` com SHA-256 síncrono FIPS 180-4 (`JSON.stringify` framing, zero `node:*`).
2. Atualizar `lib/shared/utils/constants.ts`, `lib/types/index.ts`, `lib/config/index.ts`, `lib/adapters/cloudflare.ts`, `lib/core/cache.ts`, `lib/core/tools.ts`.
3. Aplicar chaves com hash em `lookup`, `intelligence`, `search`, `transparencia`, `ceis_cnep`, `datajud`, `oab`, `cnes`; bypass em `bnmp_mandados`/`servidores`; TTL curto em `procurados_lookup`.
4. Adicionar `minimize_pii` em `cnpj_lookup` (top-level + aninhados `estabelecimento`/`company`).
5. Validar com `npx vitest run`, `npm run build`, `npm run build:worker` e verificação independente P10 (`VER-20270101-182113-lgpd-wave3`).

## Log de execucoes

- 2027-01-01T21:22:03Z — RUN-20270101-182000-lgpd-wave3 (mode=live)
