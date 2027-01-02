import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildHashedCacheKey } from "../../lib/shared/cache-keys.js";
import { maskClientIp } from "../../lib/shared/log-redaction.js";
import { MemoryCache, KVCache } from "../../lib/core/cache.js";
import { CACHE } from "../../lib/shared/utils/constants.js";
import { resolveApiConfig, resolveCacheTTL } from "../../lib/config/index.js";
import { lookup } from "../../lib/core/lookup.js";
import { executeSearch } from "../../lib/core/search.js";
import { buildDorks } from "../../lib/core/dork-templates.js";
import { executeIntelligence } from "../../lib/core/intelligence.js";
import { executeTool } from "../../lib/core/tools.js";
import { authenticateRequest } from "../../lib/workers/auth.js";
import { syncWorkerEnv } from "../../lib/adapters/cloudflare.js";
import type { Cache } from "../../lib/types/index.js";
import { PROCURADOS_CACHE_KEY } from "../../lib/tools/legal.js";

const ROOT = resolve(process.cwd());

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("LGPD Wave 3 Compliance (TCK-0030, TCK-0031, TCK-0032)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe("TCK-0030: Hashed cache keys, Cache.delete, TTL cap, bypass & QSA minimization", () => {
    it("generates deterministic SHA-256 keys matching node:crypto without raw PII", () => {
      const k1 = buildHashedCacheKey("datajud", "api_publica_tjsp", "10", "123.456.789-00");
      const k2 = buildHashedCacheKey("datajud", "api_publica_tjsp", "10", "123.456.789-00");
      const k3 = buildHashedCacheKey("datajud", "api_publica_tjsp", "10", "joao silva");
      const expected = createHash("sha256")
        .update(JSON.stringify(["api_publica_tjsp", "10", "123.456.789-00"]))
        .digest("hex");

      expect(k1).toBe(k2);
      expect(k1).toBe(`datajud:${expected}`);
      expect(k1).not.toBe(k3);
      expect(k1).toMatch(/^datajud:[0-9a-f]{64}$/);
      expect(k1).not.toContain("123.456.789-00");
      expect(k3).not.toContain("joao silva");
    });

    it("caps MCP_CACHE_TTL at 24h and handles invalid values safely", () => {
      expect(resolveCacheTTL(undefined)).toBe(CACHE.DEFAULT_TTL_MS);
      expect(resolveCacheTTL("")).toBe(CACHE.DEFAULT_TTL_MS);
      expect(resolveCacheTTL("0")).toBe(CACHE.DEFAULT_TTL_MS);
      expect(resolveCacheTTL("-100")).toBe(CACHE.DEFAULT_TTL_MS);
      expect(resolveCacheTTL("not-a-number")).toBe(CACHE.DEFAULT_TTL_MS);
      expect(resolveCacheTTL("60000")).toBe(60000);
      expect(resolveCacheTTL(String(CACHE.MAX_TTL_MS * 10))).toBe(CACHE.MAX_TTL_MS);
    });

    it("supports delete(key), caps TTL, and honors shorter ttlMs on MemoryCache and KVCache", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));

      const mem = new MemoryCache(10, CACHE.MAX_TTL_MS * 5);
      mem.set("k-short", "v1", 5000);
      expect(mem.get("k-short")).toBe("v1");
      vi.advanceTimersByTime(6000);
      expect(mem.get("k-short")).toBeNull();

      mem.set("k-del", "v2");
      expect(mem.delete("k-del")).toBe(true);
      expect(mem.delete("k-del")).toBe(false);
      expect(mem.get("k-del")).toBeNull();

      mem.set("k-cap", "v3");
      vi.advanceTimersByTime(CACHE.MAX_TTL_MS + 1);
      expect(mem.get("k-cap")).toBeNull();

      const storage = new Map<string, string>();
      const kv = {
        get: vi.fn(async (k: string) => storage.get(k) ?? null),
        put: vi.fn(async (k: string, v: string) => {
          storage.set(k, v);
        }),
        delete: vi.fn(async (k: string) => {
          storage.delete(k);
        }),
      };
      const kvCache = new KVCache(kv, CACHE.MAX_TTL_MS * 5);
      await kvCache.set("k1", { ok: true }, 120_000);
      expect(kv.put).toHaveBeenCalledWith(
        "k1",
        expect.any(String),
        expect.objectContaining({ expirationTtl: 120 })
      );
      expect(await kvCache.delete("k1")).toBe(true);
      expect(kv.delete).toHaveBeenCalledWith("k1");
    });

    it("uses hashed cache keys for lookup, search, datajud, oab, ceis_cnep, and cnes", async () => {
      process.env.DATAJUD_API_KEY = "test-datajud";
      process.env.TRANSPARENCIA_API_KEY = "test-transp";
      process.env.PERPLEXITY_API_KEY = "test-pplx";
      const keysSeen: string[] = [];
      const spyCache: Cache = {
        get: async () => null,
        set: async (key: string) => {
          keysSeen.push(key);
        },
        delete: async () => true,
      };

      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes("perplexity.ai")) {
          return jsonResponse({
            choices: [{ message: { content: "ok" } }],
            citations: ["https://example.com"],
          });
        }
        return jsonResponse({ ok: true, cnpj: "11222333000181" });
      });

      const apiConfig = resolveApiConfig();
      await lookup("cnpj", "11.222.333/0001-81", apiConfig, spyCache);
      await executeSearch("Maria Silva 12345678901", 3, spyCache);
      await executeTool("datajud_processos", { query: "Maria Silva 12345678901" }, apiConfig, spyCache);
      await executeTool("oab_advogado", { nome: "Maria Silva", uf: "SP" }, apiConfig, spyCache);
      await executeTool("ceis_cnep_lookup", { query: "Maria Silva" }, apiConfig, spyCache);
      await executeTool("cnes_saude", { tipo: "profissional", nome: "Maria Silva" }, apiConfig, spyCache);

      expect(keysSeen.length).toBe(6);
      for (const key of keysSeen) {
        expect(key).not.toContain("11222333000181");
        expect(key).not.toContain("12345678901");
        expect(key.toLowerCase()).not.toContain("maria");
        expect(key).toMatch(/^[a-z_]+:[0-9a-f]{64}$/);
      }
    });

    it("bypasses cache for bnmp_mandados and transparencia_lookup(servidores), and caps procurados TTL", async () => {
      process.env.TRANSPARENCIA_API_KEY = "test-transp";
      const setCalls: Array<{ key: string; ttlMs?: number }> = [];
      const getCalls: string[] = [];
      const spyCache: Cache = {
        get: async (key: string) => {
          getCalls.push(key);
          return null;
        },
        set: async (key: string, _data: unknown, ttlMs?: number) => {
          setCalls.push({ key, ttlMs });
        },
        delete: async () => true,
      };

      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes("lista-de-procurados")) {
          return new Response(
            '<a href="https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/operacoes-integradas/projeto-captura/lista-de-procurados/alvo/view">\nALVO TESTE - SP\n20/11/2026</a>',
            { status: 200, headers: { "Content-Type": "text/html" } }
          );
        }
        return jsonResponse([{ nome: "REGISTRO" }]);
      });

      const apiConfig = resolveApiConfig();
      await executeTool("bnmp_mandados", { nome: "Pessoa Teste" }, apiConfig, spyCache);
      await executeTool(
        "transparencia_lookup",
        { cnpj: "12345678901", tipo: "servidores" },
        apiConfig,
        spyCache
      );

      expect(getCalls).toEqual([]);
      expect(setCalls).toEqual([]);

      await executeTool("procurados_lookup", { nome: "Alvo Teste" }, apiConfig, spyCache);
      expect(setCalls).toEqual([{ key: PROCURADOS_CACHE_KEY, ttlMs: CACHE.SENSITIVE_TTL_MS }]);
    });

    it("minimizes QSA and contact fields in cnpj_lookup when minimize_pii=true without mutating cache", async () => {
      const apiConfig = resolveApiConfig();
      const cache = new MemoryCache(10, 60_000);

      const payloadWithPii = {
        cnpj: "11222333000181",
        razao_social: "ACME LTDA",
        qsa: [{ nome_socio: "SOCIO PRIVADO" }],
        email: "contato@acme.example",
        ddd_telefone_1: "1133334444",
        estabelecimento: {
          email: "nested@acme.example",
          ddd1: "11",
          telefone1: "99990000",
          municipio: { nome: "São Paulo" },
        },
        company: {
          name: "ACME LTDA",
          members: [{ nome: "MEMBRO PRIVADO" }],
        },
      };
      vi.spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(jsonResponse(payloadWithPii))
        .mockResolvedValueOnce(jsonResponse(payloadWithPii));

      const minimized = await executeTool(
        "cnpj_lookup",
        { cnpj: "11222333000181", minimize_pii: true },
        apiConfig,
        cache
      );
      expect(minimized.ok).toBe(true);
      const minData = minimized.data as Record<string, unknown>;
      expect(minData.razao_social).toBe("ACME LTDA");
      expect(minData.pii_minimized).toBe(true);
      expect(minData.qsa).toBeUndefined();
      expect(minData.email).toBeUndefined();
      expect(minData.ddd_telefone_1).toBeUndefined();
      expect(minData.estabelecimento).toEqual({ municipio: { nome: "São Paulo" } });
      expect(minData.company).toEqual({ name: "ACME LTDA" });
      expect(cache.entries()).toHaveLength(0);

      // Subsequent non-minimized call fetches and receives full company record without cross-contamination
      const full = await executeTool(
        "cnpj_lookup",
        { cnpj: "11222333000181" },
        apiConfig,
        cache
      );
      expect(full.ok).toBe(true);
      const fullData = full.data as Record<string, unknown>;
      expect(fullData.qsa).toEqual([{ nome_socio: "SOCIO PRIVADO" }]);
      expect(fullData.email).toBe("contato@acme.example");
      expect((fullData.estabelecimento as Record<string, unknown>).email).toBe("nested@acme.example");
      expect((fullData.company as Record<string, unknown>).members).toEqual([{ nome: "MEMBRO PRIVADO" }]);
    });

    it("reuses hashed CNPJ cache key between lookup() and executeIntelligence()", async () => {
      process.env.PERPLEXITY_API_KEY = "test-pplx";
      const apiConfig = resolveApiConfig();
      const cache = new MemoryCache(10, 60_000);
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes("perplexity.ai")) {
          return jsonResponse({
            choices: [{ message: { content: "11222333000181" } }],
            citations: ["https://example.com"],
          });
        }
        return jsonResponse({ cnpj: "11222333000181", razao_social: "SHARED CACHE LTDA" });
      });

      await lookup("cnpj", "11222333000181", apiConfig, cache);
      const cnpjCallsAfterLookup = fetchSpy.mock.calls.filter(([u]) =>
        String(u).includes("opencnpj.org")
      ).length;
      expect(cnpjCallsAfterLookup).toBe(1);

      const res = await executeIntelligence(
        { cnpj: "11.222.333/0001-81", categories: ["government"], maxQueries: 1 },
        apiConfig,
        cache
      );
      expect(res.ok).toBe(true);
      const cnpjCallsAfterIntel = fetchSpy.mock.calls.filter(([u]) =>
        String(u).includes("opencnpj.org")
      ).length;
      expect(cnpjCallsAfterIntel).toBe(1);
    });
  });

  describe("TCK-0031: Partner dork opt-out and LGPD Art. 33 docs", () => {
    const company = {
      cnpj: "11222333000181",
      razao_social: "EMPRESA EXEMPLO LTDA",
      qsa: [{ nome_socio: "FULANO SIGILOSO" }],
    };

    it("excludes nominal partner dorks from partners and social_media when includePartners=false", () => {
      const withPartners = buildDorks(company, ["partners", "social_media"], {
        includePartners: true,
      });
      expect(withPartners.some((d) => d.query.includes("FULANO SIGILOSO"))).toBe(true);

      const withoutPartners = buildDorks(company, ["partners", "social_media"], {
        includePartners: false,
      });
      expect(withoutPartners.some((d) => d.category === "partners")).toBe(false);
      expect(withoutPartners.some((d) => d.query.includes("FULANO SIGILOSO"))).toBe(false);
      expect(withoutPartners.some((d) => d.category === "social_media")).toBe(true);
    });

    it("hard-enforces MCP_DISABLE_PARTNER_DORKS=true even with includePartners=true and syncs in Workers", async () => {
      delete process.env.MCP_DISABLE_PARTNER_DORKS;
      syncWorkerEnv({ MCP_DISABLE_PARTNER_DORKS: "true" });
      expect(process.env.MCP_DISABLE_PARTNER_DORKS).toBe("true");
      process.env.PERPLEXITY_API_KEY = "test-pplx";
      const sentBodies: string[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
        if (init?.body) sentBodies.push(String(init.body));
        return jsonResponse({
          choices: [{ message: { content: "ok" } }],
          citations: ["https://example.com"],
        });
      });

      const res = await executeIntelligence(
        {
          cnpj: "11222333000181",
          cachedCompanyData: company,
          categories: ["partners", "social_media"],
          includePartners: true,
          maxQueries: 5,
        },
        resolveApiConfig()
      );
      expect(res.ok).toBe(true);
      expect(sentBodies.length).toBeGreaterThan(0);
      expect(sentBodies.join("\n")).not.toContain("FULANO SIGILOSO");
    });

    it("documents LGPD Art. 33 international transfer and opt-out in PRIVACY.md and README.md", () => {
      const privacy = readFileSync(resolve(ROOT, "PRIVACY.md"), "utf8");
      const readme = readFileSync(resolve(ROOT, "README.md"), "utf8");
      expect(privacy).toContain("Art. 33");
      expect(privacy).toContain("MCP_DISABLE_PARTNER_DORKS");
      expect(privacy).toContain("include_partners");
      expect(readme).toContain("Art. 33");
      expect(readme).toContain("MCP_DISABLE_PARTNER_DORKS");
      expect(readme).toContain("minimize_pii");
    });
  });

  describe("TCK-0032: Unconditional clientIp masking and metricas.md correction", () => {
    it("masks IPv4, IPv4-mapped IPv6, IPv6, and handles unknown/invalid values", () => {
      expect(maskClientIp("198.51.100.77")).toBe("198.51.x.x");
      expect(maskClientIp("::ffff:127.0.0.1")).toBe("127.0.x.x");
      expect(maskClientIp("2001:db8:85a3::8a2e:370:7334")).toBe("2001:db8:*");
      expect(maskClientIp("::1")).toBe("::*");
      expect(maskClientIp("fe80::1%en0")).toBe("fe80:1:*");
      expect(maskClientIp("unknown")).toBe("unknown");
      expect(maskClientIp("")).toBe("unknown");
      expect(maskClientIp("invalid-value")).toBe("***");
    });

    it("masks CF-Connecting-IP in worker auth logs even outside production", async () => {
      process.env.NODE_ENV = "development";
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const res = await authenticateRequest(
        new Request("https://worker.example/mcp", {
          method: "POST",
          headers: {
            "CF-Connecting-IP": "203.0.113.42",
            Authorization: "Bearer wrong",
          },
        }),
        { MCP_API_KEY: "expected-secret" }
      );
      expect(res.authenticated).toBe(false);
      const logs = errSpy.mock.calls.map((c) => String(c[0])).join("\n");
      expect(logs).toContain("203.0.x.x");
      expect(logs).not.toContain("203.0.113.42");
    });

    it("removes inaccurate automatic LGPD compliance claim in metricas.md", () => {
      const metricas = readFileSync(
        resolve(ROOT, "docs/pt-br/desenvolvimento/metricas.md"),
        "utf8"
      );
      expect(metricas).not.toContain("**LGPD Compliant:** ✅");
      expect(metricas).not.toContain("Compliant:** LGPD Brazilian privacy law");
      expect(metricas).toContain("não garantem conformidade LGPD automática");
    });
  });
});
