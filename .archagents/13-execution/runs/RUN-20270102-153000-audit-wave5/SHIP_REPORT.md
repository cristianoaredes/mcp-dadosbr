---
id: SHIP-RUN-20270102-153000-audit-wave5
created_at: 2027-01-02T18:30:00Z
run: RUN-20270102-153000-audit-wave5
verification: VER-20270102-153000-audit-wave5
branch: fix/audit-wave5-hardening
base_branch: main
base_commit: b40fc04
commit: dd54c92
tickets:
  - TCK-0058
  - TCK-0059
  - TCK-0060
  - TCK-0061
  - TCK-0062
  - TCK-0063
  - TCK-0064
  - TCK-0065
  - TCK-0066
  - TCK-0067
  - TCK-0068
  - TCK-0069
  - TCK-0070
  - TCK-0071
  - TCK-0072
  - TCK-0073
designs:
  - DES-0056
status: ready-for-pr
---
# Ship Report — RUN-20270102-153000-audit-wave5

| Gate | Resultado | Evidência |
|---|---|---|
| Verificação independente P10 | PASS (`APPROVED-WITH-NOTES`) | `VER-20270102-153000-audit-wave5` (R1 `REJECTED` → R2 `APPROVED-WITH-NOTES`, `11219d5e`) |
| Suíte unitária + cobertura v8 | PASS | `42/42` arquivos, `575/575` testes; `92.36%` stmts, `83.61%` branches, `95.10%` funcs, `93.57%` lines |
| Build Node (`npm run build`) | PASS | `tsc && npm run build:apps` exit 0 |
| Build Worker (`npm run build:worker`) | PASS | `tsc -p tsconfig.worker.json` exit 0; `0` imports `node:*` em `53` arquivos alcançáveis |
| Transportes (`npm run test:transport`) | PASS | `101` chamadas `stdio` sem erros; `HTTP/SSE` `29` tools + `5` MCP Apps |
| Prod dependencies (`npm audit --omit=dev --audit-level=high`) | PASS | `found 0 vulnerabilities` |
| Secret scan (`secret-scan.sh`) | PASS | `No secrets detected` |
| Backlog sync (`backlog.csv`) | PASS | `73/73 done` (0 pendentes) |

## Limites e produção

- **Sem** push, PR, merge em `main`, tag, release npm ou deploy Cloudflare Workers executados automaticamente (`SAFETY.md §ship`).
- Aguarda decisão humana para push da branch `fix/audit-wave5-hardening` e abertura de PR contra `main`.
