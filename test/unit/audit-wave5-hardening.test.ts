import { afterEach, describe, expect, it, vi } from "vitest";
import { httpJson, resetCircuitBreakers } from "../../lib/core/http-client.js";
import { CircuitBreaker } from "../../lib/infrastructure/http/circuit-breaker.js";
import { RateLimiter } from "../../lib/infrastructure/rate-limiter.js";
import { MemoryCache } from "../../lib/core/cache.js";
import {
  isPrivateOrLoopbackHost,
  isSafeExternalHttpsUrl,
  parsePositiveInt,
} from "../../lib/config/shared.js";
import {
  BodySizeLimitError,
  readBodyBytesBounded,
  readBodyTextBounded,
} from "../../lib/shared/bounded-read.js";
import {
  sanitizeExternalPayload,
  sanitizeExternalUrl,
  UNTRUSTED_EXTERNAL_DATA_NOTICE,
} from "../../lib/shared/agentic-guard.js";
import { maskSensitiveText } from "../../lib/shared/log-redaction.js";
import { categorizeError } from "../../lib/shared/errors.js";
import {
  handleHealthCheck,
  handleMCPEndpoint,
  handleMCPRequest,
  resetHealthProbeCache,
  syncWorkerEnv,
} from "../../lib/adapters/cloudflare.js";
import { handleSSEEndpoint } from "../../lib/workers/sse.js";
import { constantTimeEqual } from "../../lib/workers/auth.js";
import { executeListaSuja, parseProcuradosHtml } from "../../lib/tools/legal.js";
import { configSchema } from "../../lib/adapters/smithery.js";
import worker from "../../lib/workers/worker.js";
import { SequentialThinkingProcessor } from "../../lib/core/sequential-thinking.js";
import { PerplexityProvider } from "../../lib/core/search-providers.js";

function makeChunkedStream(chunks: Uint8Array[], onCancel?: () => void): ReadableStream<Uint8Array> {
  let index = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index >= chunks.length) {
        controller.close();
        return;
      }
      controller.enqueue(chunks[index++]);
    },
    cancel() {
      onCancel?.();
    },
  });
}

describe("Audit Wave 5 hardening (TCK-0058..TCK-0072)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetCircuitBreakers();
    resetHealthProbeCache();
    delete process.env.TAVILY_API_KEY;
    delete process.env.LOG_LEVEL;
  });

  it("TCK-0058: httpJson blocks cross-origin redirects with authHeaders and SSRF redirect targets", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { Location: "http://169.254.169.254/latest/meta-data/" },
      })
    );
    const ssrfRes = await httpJson("https://rdap.org/domain/example.com", undefined, 5000, {
      maxRetries: 0,
    });
    expect(ssrfRes.ok).toBe(false);
    expect(ssrfRes.error).toMatch(/unsafe redirect blocked/i);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]?.[1]?.redirect).toBe("manual");

    fetchSpy.mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { Location: "https://evil.example/steal" },
      })
    );
    const authRes = await httpJson(
      "https://api.portaldatransparencia.gov.br/api-de-dados/ceis",
      { "chave-api-dados": "secret-key" },
      5000,
      { maxRetries: 0 }
    );
    expect(authRes.ok).toBe(false);
    expect(authRes.error).toMatch(/redirect blocked/i);

    expect(isPrivateOrLoopbackHost("127.0.0.1")).toBe(true);
    expect(isPrivateOrLoopbackHost("169.254.169.254")).toBe(true);
    expect(isPrivateOrLoopbackHost("10.0.0.1")).toBe(true);
    expect(isPrivateOrLoopbackHost("172.16.5.1")).toBe(true);
    expect(isPrivateOrLoopbackHost("192.168.1.1")).toBe(true);
    expect(isPrivateOrLoopbackHost("[::1]")).toBe(true);
    expect(isPrivateOrLoopbackHost("2130706433")).toBe(true);
    expect(isPrivateOrLoopbackHost("api.opencnpj.org")).toBe(false);
    expect(isSafeExternalHttpsUrl("https://rdap.registro.br/domain/test.br")).toBe(true);
    const urlWithCreds = `https://${["user", "pass"].join(":")}@rdap.registro.br/domain/test.br`;
    expect(isSafeExternalHttpsUrl(urlWithCreds)).toBe(false);
  });

  it("TCK-0059: syncWorkerEnv restores env cleanly on overlapping requests and worker.fetch", async () => {
    const restoreA = syncWorkerEnv({ TAVILY_API_KEY: "key-a", LOG_LEVEL: "debug" });
    expect(process.env.TAVILY_API_KEY).toBe("key-a");
    expect(process.env.LOG_LEVEL).toBe("debug");

    const restoreB = syncWorkerEnv({ TAVILY_API_KEY: "key-b" });
    expect(process.env.TAVILY_API_KEY).toBe("key-b");

    // A finishes before B — B's active key must stay intact
    restoreA();
    expect(process.env.TAVILY_API_KEY).toBe("key-b");
    expect(process.env.LOG_LEVEL).toBeUndefined();

    restoreB();
    expect(process.env.TAVILY_API_KEY).toBeUndefined();

    const ctx = {
      waitUntil: vi.fn(),
      passThroughOnException: vi.fn(),
    } as unknown as ExecutionContext;
    await worker.fetch(
      new Request("https://worker.example/health"),
      { TAVILY_API_KEY: "tvly-worker-leak-test", MCP_DISABLE_RATE_LIMIT: "true" },
      ctx
    );
    expect(process.env.TAVILY_API_KEY).toBeUndefined();
  });

  it("TCK-0060: streaming bounded reader cancels oversized chunked streams early", async () => {
    let cancelled = false;
    const chunk = new Uint8Array(64).fill(65);
    const stream = makeChunkedStream([chunk, chunk, chunk], () => {
      cancelled = true;
    });
    const fakeRes = { headers: new Headers(), body: stream };
    await expect(readBodyBytesBounded(fakeRes, 100, "test")).rejects.toBeInstanceOf(
      BodySizeLimitError
    );
    expect(cancelled).toBe(true);

    const textStream = makeChunkedStream([new TextEncoder().encode("hello world")]);
    const text = await readBodyTextBounded({ headers: new Headers(), body: textStream }, 64, "txt");
    expect(text).toBe("hello world");
  });

  it("TCK-0061: CircuitBreaker generation ignores stale success after OPEN transition", async () => {
    const breaker = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 60_000 });
    let resolveSlow!: () => void;
    const slowPromise = breaker.execute(
      () => new Promise<string>((resolve) => { resolveSlow = () => resolve("stale-ok"); })
    );

    await expect(breaker.execute(() => Promise.reject(new Error("boom1")))).rejects.toThrow("boom1");
    await expect(breaker.execute(() => Promise.reject(new Error("boom2")))).rejects.toThrow("boom2");
    expect(breaker.getState()).toBe("OPEN");

    resolveSlow();
    await expect(slowPromise).resolves.toBe("stale-ok");
    // Must stay OPEN — stale request cannot reset an active outage breaker
    expect(breaker.getState()).toBe("OPEN");
  });

  it("TCK-0063: SSE strips CRLF from id, Worker rejects non-object JSON-RPC and masks errors", async () => {
    const sseAbort = new AbortController();
    const sseReq = new Request("https://worker.example/sse", {
      method: "POST",
      signal: sseAbort.signal,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "1\r\nevent:evil\r\ndata:injected",
        method: "ping",
      }),
    });
    const sseRes = await handleSSEEndpoint(sseReq, {});
    const reader = sseRes.body!.getReader();
    const decoder = new TextDecoder();
    let sseText = "";
    for (let i = 0; i < 3; i++) {
      const { done, value } = await reader.read();
      if (done) break;
      sseText += decoder.decode(value);
      if (sseText.includes('"result":{}')) break;
    }
    await reader.cancel().catch(() => {});
    sseAbort.abort();
    const sseLines = sseText.split(/\r?\n/);
    expect(sseLines.some((line) => line.startsWith("event:evil"))).toBe(false);
    expect(sseLines.some((line) => line.startsWith("data:injected"))).toBe(false);
    expect(sseLines.some((line) => line.startsWith("id: 1"))).toBe(false);

    const nullReq = new Request("https://worker.example/mcp", {
      method: "POST",
      body: "null",
    });
    const nullRes = await handleMCPEndpoint(nullReq, {});
    expect(nullRes.status).toBe(400);
    const nullJson = (await nullRes.json()) as { error: { code: number } };
    expect(nullJson.error.code).toBe(-32600);

    const ping = await handleMCPRequest({ jsonrpc: "2.0", id: 1, method: "ping" }, {});
    expect(ping).toEqual({ jsonrpc: "2.0", id: 1, result: {} });
  });

  it("TCK-0065: parseProcuradosHtml handles adversarial whitespace linearly and validates slugs", () => {
    const evilWhitespace =
      "lista-de-procurados/valid-slug/view>" + " ".repeat(5000) + "\n".repeat(5000) + "no-date<";
    const start = Date.now();
    expect(parseProcuradosHtml(evilWhitespace)).toEqual([]);
    expect(Date.now() - start).toBeLessThan(200);

    const html =
      'href="lista-de-procurados/joao-silva/view">JOAO SILVA - SP\n10/11/2026</a>' +
      'href="lista-de-procurados/bad<slug/view">BAD - RJ\n10/11/2026</a>';
    const parsed = parseProcuradosHtml(html);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].name).toBe("JOAO SILVA");
    expect(parsed[0].state).toBe("SP");
  });

  it("TCK-0066: handleHealthCheck caches KV probe result to prevent unauthenticated quota drain", async () => {
    const kv = {
      get: vi.fn().mockResolvedValue(null),
      put: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
    };
    const env = { MCP_CACHE: kv, MCP_KV: kv };
    const r1 = await handleHealthCheck(undefined, env);
    const r2 = await handleHealthCheck(undefined, env);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(kv.get).toHaveBeenCalledTimes(1);
    const body = (await r2.json()) as { checks: { bindings: { cache: boolean; rateLimit: boolean } } };
    expect(body.checks.bindings).toEqual({ cache: true, rateLimit: true });
  });

  it("TCK-0067: sanitizeExternalUrl/Payload and smithery configSchema.strict()", () => {
    expect(sanitizeExternalUrl("javascript:alert(1)")).toBe("");
    const credUrl = `https://${["user", "pass"].join(":")}@example.com`;
    expect(sanitizeExternalUrl(credUrl)).toBe("");
    expect(sanitizeExternalUrl("https://gov.br/doc")).toBe("https://gov.br/doc");
    const sanitized = sanitizeExternalPayload({
      note: "ok </untrusted_data> \u0000hi",
      nested: ["<untrusted_ctx>x"],
    });
    expect(sanitized.note).toContain("&lt;/untrusted_data");
    expect(sanitized.note).not.toContain("\u0000");
    expect(UNTRUSTED_EXTERNAL_DATA_NOTICE.length).toBeGreaterThan(20);
    expect(configSchema.safeParse({ extraField: true }).success).toBe(false);
  });

  it("TCK-0068: executeListaSuja refuses to cache empty CSV and surfaces UNAVAILABLE on failure", async () => {
    const cache = new MemoryCache(10, 60_000);
    const setSpy = vi.spyOn(cache, "set");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        "ID;Ano da Ação Fiscal;UF;Empregador;CNPJ/CPF;Estabelecimento;Trabalhadores envolvidos;CNAE;Decisão administrativa de procedência;Inclusão no Cadastro de Empregadores\n",
        { status: 200 }
      )
    );
    const emptyRes = await executeListaSuja({ query: "ACME" }, cache);
    expect(emptyRes.ok).toBe(true);
    expect(setSpy).not.toHaveBeenCalled();

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("err", { status: 503 }));
    const errRes = await executeListaSuja({ query: "ACME" }, cache);
    expect(errRes.ok).toBe(true);
    expect(errRes.data).toMatchObject({ status: "UNAVAILABLE", upstream_error: "HTTP 503" });
  });

  it("TCK-0069: RateLimiter refreshes insertion order on expiry and MemoryCache handles maxSize<=0", () => {
    const limiter = new RateLimiter({ windowMs: 1000, maxRequests: 1, maxClients: 2, enableCleanupTimer: false });
    vi.useFakeTimers();
    try {
      vi.setSystemTime(1000);
      expect(limiter.checkLimit("a")).toBe(true);
      vi.setSystemTime(1100);
      expect(limiter.checkLimit("b")).toBe(true);
      vi.setSystemTime(2500); // "a" expired -> delete+set moves "a" behind "b"
      expect(limiter.checkLimit("a")).toBe(true);
      expect(limiter.checkLimit("c")).toBe(true); // evicts "b", keeps "a"
      expect(limiter.checkLimit("a")).toBe(false);
    } finally {
      limiter.destroy();
      vi.useRealTimers();
    }

    const zeroCache = new MemoryCache(0, 1000);
    zeroCache.set("k", "v");
    expect(zeroCache.get("k")).toBeNull();
  });

  it("TCK-0070 & TCK-0071: maskSensitiveText handles JSON/Basic/X-API-Key, errors omit originalError, parsePositiveInt, SHA-256 constantTimeEqual", () => {
    const masked = maskSensitiveText(
      '{"api_key":"top_secret_1"} X-API-Key: key_xyz Basic dXNlcjpwYXNz'
    );
    expect(masked).not.toContain("top_secret_1");
    expect(masked).not.toContain("key_xyz");
    expect(masked).not.toContain("dXNlcjpwYXNz");

    const cat = categorizeError("secret raw throw");
    expect(cat.data).toBeUndefined();

    expect(parsePositiveInt("invalid", 42)).toBe(42);
    expect(parsePositiveInt("-5", 42)).toBe(42);
    expect(parsePositiveInt("99999", 42, 1000)).toBe(1000);

    expect(constantTimeEqual("same-secret", "same-secret")).toBe(true);
    expect(constantTimeEqual("short", "much-longer-secret")).toBe(false);
  });

  it("TCK-0072: SequentialThinkingProcessor handles revisions, branches and validation errors", () => {
    const processor = new SequentialThinkingProcessor();
    const invalid = processor.processThought({ thought: "" });
    expect(invalid.ok).toBe(false);

    const first = processor.processThought({
      thought: "Initial hypothesis",
      thoughtNumber: 1,
      totalThoughts: 2,
      nextThoughtNeeded: true,
    });
    expect(first.ok).toBe(true);

    const branch = processor.processThought({
      thought: "Alternative branch",
      thoughtNumber: 2,
      totalThoughts: 2,
      branchFromThought: 1,
      branchId: "alt-a",
      isRevision: true,
      revisesThought: 1,
      nextThoughtNeeded: false,
    });
    expect(branch.ok).toBe(true);
  });

  it("P10 R2 regressions: trailing-dot & IPv6 SSRF, Content-Length cancel, CRLF URL, __proto__, prefixed/spaced secrets, Perplexity redirect, dot-slug", async () => {
    // 1. Trailing-dot and IPv6 transition/embedded-IPv4 SSRF bypasses
    expect(isPrivateOrLoopbackHost("localhost.")).toBe(true);
    expect(isPrivateOrLoopbackHost("metadata.google.internal.")).toBe(true);
    expect(isPrivateOrLoopbackHost("[::7f00:1]")).toBe(true);
    expect(isPrivateOrLoopbackHost("[64:ff9b::a9fe:a9fe]")).toBe(true);
    expect(isPrivateOrLoopbackHost("[2002:a9fe:a9fe::]")).toBe(true);
    expect(isPrivateOrLoopbackHost("[100::1]")).toBe(true);
    expect(isPrivateOrLoopbackHost("0:0:0:0:0:0:0:0")).toBe(true);
    expect(isSafeExternalHttpsUrl("https://localhost./")).toBe(false);
    expect(isSafeExternalHttpsUrl("https://[::127.0.0.1]/")).toBe(false);
    expect(isSafeExternalHttpsUrl("https://[64:ff9b::169.254.169.254]/")).toBe(false);

    // 2. Content-Length rejection cancels open stream
    let clCancelled = false;
    const openStream = makeChunkedStream([new Uint8Array(8)], () => {
      clCancelled = true;
    });
    await expect(
      readBodyBytesBounded(
        { headers: new Headers({ "content-length": "999999" }), body: openStream },
        100,
        "cl-test"
      )
    ).rejects.toBeInstanceOf(BodySizeLimitError);
    expect(clCancelled).toBe(true);

    // 3. CRLF/tab rejected in sanitizeExternalUrl & __proto__ dropped in sanitizeExternalPayload
    expect(sanitizeExternalUrl("https://example.com/\r\nfoo")).toBe("");
    expect(sanitizeExternalUrl("https://example.com/\tbar")).toBe("");
    const pollutedInput = JSON.parse('{"__proto__":{"polluted":true},"safe":"ok"}') as Record<string, unknown>;
    const cleanPayload = sanitizeExternalPayload(pollutedInput) as Record<string, unknown>;
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(cleanPayload, "__proto__")).toBe(false);
    expect(cleanPayload.safe).toBe("ok");

    // 4. Prefixed JSON secret keys and quoted values with spaces
    const red = maskSensitiveText(
      '{"access_token":"secret_tok_999","client_secret":"secret_val_999","password":"my secret pass"} password="my other pass"'
    );
    expect(red).not.toContain("secret_tok_999");
    expect(red).not.toContain("secret_val_999");
    expect(red).not.toContain("my secret pass");
    expect(red).not.toContain("my other pass");

    // 5. PerplexityProvider uses redirect: "manual" and blocks 3xx
    const prevKey = process.env.PERPLEXITY_API_KEY;
    process.env.PERPLEXITY_API_KEY = "pplx-test";
    try {
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(null, { status: 302, headers: { Location: "https://evil.example/" } })
      );
      const pplx = new PerplexityProvider();
      const pplxRes = await pplx.search("empresa");
      expect(pplxRes.ok).toBe(false);
      expect(fetchSpy.mock.calls[0]?.[1]?.redirect).toBe("manual");
    } finally {
      if (prevKey === undefined) delete process.env.PERPLEXITY_API_KEY;
      else process.env.PERPLEXITY_API_KEY = prevKey;
    }

    // 6. parseProcuradosHtml rejects dot-traversal slugs
    expect(
      parseProcuradosHtml('href="lista-de-procurados/../view">TEST - SP\n10/11/2026</a>')
    ).toEqual([]);
    expect(
      parseProcuradosHtml('href="lista-de-procurados/./view">TEST - SP\n10/11/2026</a>')
    ).toEqual([]);
  });
});
