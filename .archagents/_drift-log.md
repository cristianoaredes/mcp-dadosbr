# Drift documental

Registre data, documento, fonte alterada e decisão.

- `2026-11-19` | `00-overview.md`..`08-conventions.md`, `10-runbooks.md`, `_meta.json` | `037dae4c` → `79aa712` (`v0.5.0`, `TCK-0001`–`TCK-0008`: cinco MCP Apps, `build:apps`, métricas em `stderr`, workflows de CI/release npm) | Reconciliado contra o código atual; hashes `git hash-object` e `baseline_commit` atualizados. Zonas automáticas de `asis_sync.py` omitidas deliberadamente porque `asis_facts.py` varre layout Python do framework (`scripts/*.py`, `core/`, `adapters/`, `scripts/gates/`) e emitiria tabelas vazias neste projeto TypeScript.
- `2027-01-02` | `00-overview.md`..`08-conventions.md`, `10-runbooks.md`, `_meta.json`, `README.md`, `PRIVACY.md`, `smithery.yaml` | `79aa712` / `133dbd5` → `b40fc04` + `fix/audit-wave5-hardening` (`v0.7.0`, Wave 3 `TCK-0030`..`TCK-0032`, Wave 4 `TCK-0047`..`TCK-0057`, Wave 5 `TCK-0058`..`TCK-0073`) | Reconciliados contra código atual, `42` suítes / `574` testes (`93.38%` lines / `96.26%` funcs / `83.46%` branches / `92.33%` stmts), `29` ferramentas, `5` MCP Apps e `0` imports `node:*` nos 53 arquivos alcançáveis pelo Worker.
