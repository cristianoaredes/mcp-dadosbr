---
id: DES-0053
slug: adicionar-strict-nos-22-schemas-zod-e-untrusted-external-data-notice-nas-tools-e
title: "Adicionar .strict() nos 22 schemas Zod e UNTRUSTED_EXTERNAL_DATA_NOTICE nas tools externas"
created_at: 2027-01-01T22:30:30Z
status: approved
ticket: TCK-0055
type: design
playbook: .archagents/16-designs/playbooks/DES-0053-playbook.md
scope_files_new: []
scope_files_modified:
  - lib/core/tool-schemas.ts
  - lib/tools/core.ts
  - lib/core/search.ts
  - lib/core/intelligence.ts
scope_files_deleted: []
acceptance_delta: unchanged
---
# DES-0053 — TCK-0055

Design leve vinculado ao pacote consolidado `DES-0045` (commit `1c58180`, branch `fix/audit-wave4-hardening`).
