import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { executeDatajud } from "../../lib/tools/legal.js";
import { executeTool, getToolMetrics, resetMetrics } from "../../lib/core/tools.js";
import { resolveApiConfig } from "../../lib/config/index.js";
import { MemoryCache } from "../../lib/core/cache.js";
import { RateLimiter } from "../../lib/infrastructure/rate-limiter.js";
import { maskSensitiveText } from "../../lib/shared/log-redaction.js";
import { handleMCPEndpoint, handleMCPRequest, syncWorkerEnv } from "../../lib/adapters/cloudflare.js";
import { handleLookupEndpoint, handleSearchEndpoint } from "../../lib/workers/rest.js";
import { authenticateRequest } from "../../lib/workers/auth.js";
import { TOOL_SCHEMAS } from "../../lib/core/tool-schemas.js";
import { generateOpenAPISchema } from "../../lib/workers/openapi.js";
import { RequestContext } from "../../lib/infrastructure/tracing.js";

const ROOT = resolve(process.cwd());

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Audit Wave 4 Hardening (TCK-0047..TCK-0057)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    resetMetrics();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("TCK-0047: package.json overrides pin patched cross-spawn/hono and smithery.yaml matches 0.7.0", () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));
    expect(pkg.overrides["cross-spawn"]).toBe(">=7.1.1 <8");
    expect(pkg.overrides["hono"]).toBe(">=4.13.26 <5");
    expect(pkg.devDependencies["c8"]).toBeUndefined();
    expect(pkg.devDependencies["@types/express"]).toMatch(/^\^5\./);
    const smithery = readFileSync(resolve(ROOT, "smithery.yaml"), "utf8");
    expect(smithery).toContain(`version: "${pkg.version}"`);
  });

  it("TCK-0048: datajud_processos uses sanitized simple_query_string instead of raw query_string", async () => {
    process.env.DATAJUD_API_KEY = "test-cnj";
    let sentBody = "";
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      sentBody = String(init?.body ?? "");
      return jsonResponse({ hits: { total: { value: 0 } } });
    });

    const res = await executeDatajud({ query: "*foo OR bar(baz):\"x\"~" });
    expect(res.ok).toBe(true);
    const parsed = JSON.parse(sentBody);
    expect(parsed.query.query_string).toBeUndefined();
    expect(parsed.query.simple_query_string.default_operator).toBe("and");
    expect(parsed.query.simple_query_string.query).not.toMatch(/[*():"~]/);
  });

  it("TCK-0049: toolMetrics buckets unknown tool names under __unknown__", async () => {
    const apiConfig = resolveApiConfig();
    for (let i = 0; i < 5; i++) {
      await expect(
        executeTool(`attacker_tool_${i}`, {}, apiConfig)
      ).rejects.toThrow(/Unknown tool/);
    }
    const metrics = getToolMetrics();
    expect(Object.keys(metrics)).toEqual(["__unknown__"]);
    expect(metrics.__unknown__.requests).toBe(5);
  });

  it("TCK-0051: cnpj_lookup with minimize_pii=true never writes raw PII into cache", async () => {
    const apiConfig = resolveApiConfig();
    const cache = new MemoryCache(10, 60_000);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse({
        cnpj: "11222333000181",
        razao_social: "ACME MIN LTDA",
        qsa: [{ nome_socio: "PRIVATE PARTNER" }],
      })
    );
    const res = await executeTool(
      "cnpj_lookup",
      { cnpj: "11222333000181", minimize_pii: true },
      apiConfig,
      cache
    );
    expect(res.ok).toBe(true);
    expect((res.data as Record<string, unknown>).qsa).toBeUndefined();
    expect(cache.entries()).toHaveLength(0);
  });

  it("TCK-0052: Worker validates tools/call params (-32602), rejects >1MB body (413), restores env, and accepts case-insensitive Bearer", async () => {
    delete process.env.TAVILY_API_KEY;
    const restore = syncWorkerEnv({ TAVILY_API_KEY: "req-scoped-key" });
    expect(process.env.TAVILY_API_KEY).toBe("req-scoped-key");
    restore();
    expect(process.env.TAVILY_API_KEY).toBeUndefined();

    const invalidParams = await handleMCPRequest(
      { jsonrpc: "2.0", id: 1, method: "tools/call", params: null },
      { TAVILY_API_KEY: "scoped-in-mcp-request" }
    );
    expect(invalidParams.error?.code).toBe(-32602);
    expect(process.env.TAVILY_API_KEY).toBeUndefined();

    const restTooLarge = await handleSearchEndpoint(
      new Request("https://worker.example/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: "x".repeat(1024 * 1024 + 10) }),
      }),
      {}
    );
    expect(restTooLarge.status).toBe(413);

    const tooLarge = await handleMCPEndpoint(
      new Request("https://worker.example/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "x".repeat(1024 * 1024 + 10),
      }),
      {}
    );
    expect(tooLarge.status).toBe(413);

    const auth = await authenticateRequest(
      new Request("https://worker.example/mcp", {
        method: "POST",
        headers: { Authorization: "bearer my-secret" },
      }),
      { MCP_API_KEY: "my-secret" }
    );
    expect(auth.authenticated).toBe(true);

    const lookupErr = await handleLookupEndpoint("cnpj", "bad", {});
    expect(lookupErr.status).toBeGreaterThanOrEqual(400);
    expect(await lookupErr.text()).not.toContain("stack");
  });

  it("TCK-0054: RateLimiter enforces maxClients eviction bound", () => {
    const limiter = new RateLimiter({
      windowMs: 60_000,
      maxRequests: 5,
      maxClients: 3,
      enableCleanupTimer: false,
    });
    expect(limiter.checkLimit("c1")).toBe(true);
    expect(limiter.checkLimit("c2")).toBe(true);
    expect(limiter.checkLimit("c3")).toBe(true);
    expect(limiter.checkLimit("c4")).toBe(true);
    expect(limiter.getStats().activeClients).toBe(3);
    limiter.destroy();
  });

  it("TCK-0055: all 29 Zod tool schemas reject unknown keys (.strict()) and cep_lookup enforces strictness at runtime", async () => {
    const names = Object.keys(TOOL_SCHEMAS);
    expect(names).toHaveLength(29);
    for (const [name, schema] of Object.entries(TOOL_SCHEMAS)) {
      const result = schema.safeParse({ __unexpected_wave4_key__: true });
      if (result.success) {
        throw new Error(`Schema ${name} accepted unknown key`);
      }
      expect(result.success).toBe(false);
    }
    const cepStrict = await executeTool(
      "cep_lookup",
      { cep: "01310100", extra_key: true },
      resolveApiConfig()
    );
    expect(cepStrict.ok).toBe(false);
    expect(cepStrict.error).toMatch(/Unrecognized key/i);
  });

  it("TCK-0056: maskSensitiveText redacts Bearer, APIKey, and secret query/header tokens and rest logs requestId", async () => {
    const masked = maskSensitiveText(
      "Authorization: Bearer tok_123456 APIKey cnj_secret api_key=abc123&chave-api-dados=xyz"
    );
    expect(masked).not.toContain("tok_123456");
    expect(masked).not.toContain("cnj_secret");
    expect(masked).not.toContain("abc123");
    expect(masked).not.toContain("xyz");

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const req = {
      headers: new Headers(),
      text: vi.fn().mockRejectedValue(new Error("boom api_key=tok_123456")),
    } as unknown as Request;
    const res = await handleSearchEndpoint(req, {}, new RequestContext("req-wave5-56"));
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("Internal server error");
    const logged = errSpy.mock.calls.map((args) => String(args[0])).join("\n");
    expect(logged).toContain("rest.handler_error");
    expect(logged).toContain("req-wave5-56");
    expect(logged).not.toContain("tok_123456");
  });

  it("TCK-0057: OpenAPI includes /health and /intelligence include_partners", () => {
    const openapi = generateOpenAPISchema("https://worker.example") as {
      paths: Record<string, Record<string, unknown>>;
    };
    expect(openapi.paths["/health"]).toBeDefined();
    const intel = openapi.paths["/intelligence"] as {
      post: { requestBody: { content: { "application/json": { schema: { properties: Record<string, unknown> } } } } };
    };
    expect(intel.post.requestBody.content["application/json"].schema.properties.include_partners).toBeDefined();
  });
});
