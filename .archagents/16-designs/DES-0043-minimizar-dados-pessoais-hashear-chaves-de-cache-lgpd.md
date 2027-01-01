---
id: DES-0043
slug: minimizar-dados-pessoais-hashear-chaves-de-cache-lgpd-e-adicionar-exclusao-teto
title: "Minimizar dados pessoais, hashear chaves de cache LGPD e adicionar exclusão/teto TTL"
created_at: 2027-01-01T21:20:00Z
status: approved
ticket: TCK-0030
type: design
scope_files_new:
  - lib/shared/cache-keys.ts
  - test/unit/lgpd-wave3-compliance.test.ts
scope_files_modified:
  - lib/shared/utils/constants.ts
  - lib/types/index.ts
  - lib/config/index.ts
  - lib/adapters/cloudflare.ts
  - lib/core/cache.ts
  - lib/core/tools.ts
  - lib/core/lookup.ts
  - lib/core/search.ts
  - lib/core/intelligence.ts
  - lib/core/tool-schemas.ts
  - lib/tools/core.ts
  - lib/tools/government.ts
  - lib/tools/legal.ts
  - lib/tools/health.ts
  - test/unit/compliance-lgpd-notice.test.ts
  - test/unit/performance-cache-pagination.test.ts
  - test/unit/search.test.ts
scope_files_deleted: []
blast_radius: medium
acceptance_delta: unchanged
---
# DES-0043 - TCK-0030 (FND-0015)

## Problema

Chaves de cache pessoais/de busca eram derivadas em texto claro (sem SHA-256), `MCP_CACHE_TTL` não tinha teto rígido, `Cache`/`MemoryCache`/`KVCache` não expunham `delete(key)` e `cnpj_lookup` não oferecia opção de minimização de QSA e contatos (incluindo campos aninhados em `estabelecimento`/`company`).

## Solução

1. Novo módulo Web-standard e síncrono `lib/shared/cache-keys.ts` (`FIPS 180-4 SHA-256` sobre `JSON.stringify(parts)`), zero imports `node:*` e sem microtask yield (compatível com Cloudflare Workers e preservando `AbortSignal`/dedup síncronos no tick 0).
2. Chaves SHA-256 em `lookup`, `intelligence`, `search`, `transparencia`, `ceis_cnep`, `datajud`, `oab` e `cnes`.
3. Bypass total de cache em `bnmp_mandados` e `transparencia_lookup(tipo="servidores")`, e TTL curto (`CACHE.SENSITIVE_TTL_MS = 5 min`) em `procurados_lookup`.
4. Teto `CACHE.MAX_TTL_MS` (`24h`) aplicado em `resolveCacheTTL` (`lib/config/index.ts`, `lib/adapters/cloudflare.ts`) e nos construtores `MemoryCache` e `KVCache` (preservando fallback de `60s` em `KVCache` para TTL inválido/NaN).
5. `delete?(key)` e `ttlMs?` adicionados em `Cache`, implementados em `MemoryCache` e `KVCache`, e repassados em `createObservedCache`.
6. `minimize_pii?: boolean` em `cnpj_lookup` removendo campos top-level (`qsa`, `QSA`, `socios`, `email`, `emails`, `correio_eletronico`, `telefone`, `telefones`, `ddd_telefone_1`, `ddd_telefone_2`, `ddd_fax`) e aninhados (`estabelecimento.{email,ddd1,telefone1,ddd2,telefone2,ddd_fax,fax}` e `company.{members,emails,phones}`) em cópia rasa sem mutar o cache.
