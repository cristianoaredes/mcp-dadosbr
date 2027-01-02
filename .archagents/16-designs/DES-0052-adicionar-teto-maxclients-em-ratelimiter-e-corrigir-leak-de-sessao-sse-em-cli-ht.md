---
id: DES-0052
slug: adicionar-teto-maxclients-em-ratelimiter-e-corrigir-leak-de-sessao-sse-em-cli-ht
title: "Adicionar teto maxClients em RateLimiter e corrigir leak de sessao SSE em cli-http.ts"
created_at: 2027-01-01T22:30:30Z
status: approved
ticket: TCK-0054
type: design
playbook: .archagents/16-designs/playbooks/DES-0052-playbook.md
scope_files_new: []
scope_files_modified:
  - lib/infrastructure/rate-limiter.ts
  - lib/adapters/cli-http.ts
scope_files_deleted: []
acceptance_delta: unchanged
---
# DES-0052 — TCK-0054

Design leve vinculado ao pacote consolidado `DES-0045` (commit `1c58180`, branch `fix/audit-wave4-hardening`).
