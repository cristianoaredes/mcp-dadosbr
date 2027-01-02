# Convenções

Base revisada: `fix/audit-wave5-hardening` (sobre `main` @ `b40fc04`, `0.7.0`, Wave 5).

- O pacote usa ESM (`"type": "module"`), TypeScript (`tsc`), `esbuild` para os MCP Apps (`npm run build:apps`, acionado em `build` e `predev`) e Vitest para testes unitários.
- As 29 ferramentas registradas usam nomes em `snake_case`; os 5 recursos MCP Apps usam URIs `ui://dadosbr/<id>.html` com MIME `text/html;profile=mcp-app`.
- No transporte Node `stdio`, `stdout` é exclusivo para mensagens JSON-RPC; métricas e logs JSON estruturados (`createLogger`) devem ir para `stderr` (`lib/core/tools.ts`, `lib/adapters/cli.ts`).
- O teste de transporte (`npm run test:transport`) exige `initialize`, `ping`, catálogo explícito de 29 ferramentas, descoberta/leitura dos 5 recursos MCP Apps e 101 chamadas `stdio` sem erro de protocolo.
- **Cobertura e Fake Timers (`TCK-0027`..`TCK-0029`, Wave 5):** `npm run test:coverage` utiliza `@vitest/coverage-v8` (`^4.1.12`) cobrindo `lib/**/*.ts` (`58` arquivos, thresholds `85% lines / 85% functions / 80% branches / 85% statements`; baseline medido na Wave 5: `93.38% lines / 96.26% functions / 83.46% branches / 92.33% statements` em `42` suítes / `574` testes). Suítes baseadas em tempo importam implementações reais de `lib/` e utilizam `vi.useFakeTimers()`.

## Fontes

- `package.json:L5-L48`
- `vitest.config.ts:L1-L45`
- `test/integration/transports.mjs:L12-L99`
- `lib/core/tools.ts:L27-L47`
