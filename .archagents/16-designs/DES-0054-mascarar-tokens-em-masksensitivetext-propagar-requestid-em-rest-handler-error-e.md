---
id: DES-0054
slug: mascarar-tokens-em-masksensitivetext-propagar-requestid-em-rest-handler-error-e
title: "Mascarar tokens em maskSensitiveText, propagar requestId em rest.handler_error e estruturar logs"
created_at: 2027-01-01T22:30:30Z
status: approved
ticket: TCK-0056
type: design
playbook: .archagents/16-designs/playbooks/DES-0054-playbook.md
scope_files_new: []
scope_files_modified:
  - lib/shared/log-redaction.ts
  - lib/workers/rest.ts
scope_files_deleted: []
acceptance_delta: unchanged
---
# DES-0054 — TCK-0056

Design leve vinculado ao pacote consolidado `DES-0045` (commit `1c58180`, branch `fix/audit-wave4-hardening`).
