---
id: DES-0050
slug: worker-limite-de-body-1mb-isolar-syncworkerenv-validar-params-e-sanitizar-erros
title: "Worker: limite de body 1MB, isolar syncWorkerEnv, validar params e sanitizar erros SSE/REST"
created_at: 2027-01-01T22:30:30Z
status: approved
ticket: TCK-0052
type: design
playbook: .archagents/16-designs/playbooks/DES-0050-playbook.md
scope_files_new: []
scope_files_modified:
  - lib/adapters/cloudflare.ts
  - lib/workers/sse.ts
  - lib/workers/rest.ts
  - lib/workers/auth.ts
scope_files_deleted: []
acceptance_delta: unchanged
---
# DES-0050 — TCK-0052

Design leve vinculado ao pacote consolidado `DES-0045` (commit `1c58180`, branch `fix/audit-wave4-hardening`).
