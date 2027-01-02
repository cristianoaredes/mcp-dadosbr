import { ApiConfig, ServerConfig } from "../types/index.js";
import { TIMEOUTS } from "./timeouts.js";
import { CACHE, SERVER } from "../shared/utils/constants.js";
import { createLogger } from "../infrastructure/logger.js";

const configLogger = createLogger("config");

// Default API URLs
export const DEFAULT_CNPJ_URL = "https://api.opencnpj.org/";
export const DEFAULT_CEP_URL = "https://opencep.com/v1/";

// Constants
export const SERVER_NAME = SERVER.NAME;
export const SERVER_VERSION = SERVER.VERSION;

// Allowed API hosts (SSRF protection)
// Only these production hosts can be used for CNPJ and CEP APIs
export const ALLOWED_CNPJ_HOSTS: readonly string[] = [
  "api.opencnpj.org",
  "www.receitaws.com.br",
  "receitaws.com.br",
  "brasilapi.com.br",
  "publica.cnpj.ws",
  "minhareceita.org",
];

export const ALLOWED_CEP_HOSTS: readonly string[] = [
  "opencep.com",
  "viacep.com.br",
  "brasilapi.com.br",
  "cep.awesomeapi.com.br",
];

const DEV_LOCALHOST_HOSTS = new Set(["localhost", "127.0.0.1"]);

function isLocalhostAllowed(): boolean {
  const nodeEnv = typeof process !== "undefined" ? process.env?.NODE_ENV : undefined;
  return nodeEnv === "development" || nodeEnv === "test";
}

export function sanitizeUrlForLog(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
  } catch {
    return "[invalid-url]";
  }
}

/**
 * Parse a positive base-10 integer with optional upper bound and safe fallback.
 */
export function parsePositiveInt(
  raw: string | number | undefined,
  fallback: number,
  max?: number
): number {
  const parsed = typeof raw === "number" ? raw : Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  const intVal = Math.floor(parsed);
  if (intVal <= 0) {
    return fallback;
  }
  return max !== undefined ? Math.min(intVal, max) : intVal;
}

function expandIpv6Groups(host: string): number[] | null {
  if (!host.includes(":")) return null;
  let working = host;
  // Convert trailing dotted IPv4 (e.g. ::ffff:127.0.0.1 or 64:ff9b::169.254.169.254) into 2 hex groups
  const lastColon = working.lastIndexOf(":");
  const tail = working.slice(lastColon + 1);
  if (tail.includes(".")) {
    const octets = tail.split(".").map((p) => Number.parseInt(p, 10));
    if (octets.length !== 4 || octets.some((o) => !Number.isFinite(o) || o < 0 || o > 255)) {
      return null;
    }
    const g1 = ((octets[0] << 8) | octets[1]).toString(16);
    const g2 = ((octets[2] << 8) | octets[3]).toString(16);
    working = `${working.slice(0, lastColon)}:${g1}:${g2}`;
  }
  const halves = working.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":").filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":").filter(Boolean) : [];
  const missing = halves.length === 2 ? 8 - left.length - right.length : 0;
  if (missing < 0 || (halves.length === 1 && left.length !== 8)) return null;
  const groups = [...left, ...Array<string>(missing).fill("0"), ...right];
  if (groups.length !== 8) return null;
  const parsed = groups.map((g) => Number.parseInt(g, 16));
  if (parsed.some((n) => !Number.isFinite(n) || n < 0 || n > 0xffff)) return null;
  return parsed;
}

/**
 * Returns true if a hostname refers to a loopback, private (RFC1918),
 * link-local (including cloud metadata 169.254.169.254), unspecified,
 * multicast, or IPv6 ULA/link-local/transition/mapped address.
 */
export function isPrivateOrLoopbackHost(hostname: string): boolean {
  const raw = hostname.trim().toLowerCase();
  if (!raw) return true;
  const unwrapped = raw.startsWith("[") && raw.endsWith("]") ? raw.slice(1, -1) : raw;
  // Strip trailing DNS root dot(s) to prevent localhost./metadata.google.internal. bypasses
  const host = unwrapped.replace(/\.+$/, "");
  if (!host) return true;

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal" ||
    host === "0.0.0.0" ||
    host === "::" ||
    host === "::1"
  ) {
    return true;
  }

  // IPv6 canonical checks (unspecified, loopback, IPv4-compatible, IPv4-mapped, NAT64, 6to4, discard, ULA, link-local, site-local, multicast, doc)
  if (host.includes(":")) {
    const groups = expandIpv6Groups(host);
    if (!groups) return true; // Fail closed on unparseable IPv6
    const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;
    const isAllZeroPrefix = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0;
    // :: (unspecified), ::1 (loopback), ::/96 (IPv4-compatible, e.g. ::127.0.0.1)
    if (isAllZeroPrefix && g5 === 0) return true;
    // ::ffff:0:0/96 (IPv4-mapped)
    if (isAllZeroPrefix && g5 === 0xffff) {
      const ipv4 = `${(g6 >> 8) & 0xff}.${g6 & 0xff}.${(g7 >> 8) & 0xff}.${g7 & 0xff}`;
      return isPrivateOrLoopbackHost(ipv4);
    }
    // 64:ff9b::/96 and 64:ff9b:1::/48 (NAT64)
    if (g0 === 0x0064 && g1 === 0xff9b) return true;
    // 100::/64 (discard-only)
    if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) return true;
    // 2002::/16 (6to4 embedding IPv4 in g1:g2)
    if (g0 === 0x2002) return true;
    // 2001:db8::/32 (documentation)
    if (g0 === 0x2001 && g1 === 0x0db8) return true;
    // fc00::/7 (ULA), fe80::/10 (link-local), fec0::/10 (site-local), ff00::/8 (multicast)
    if ((g0 & 0xfe00) === 0xfc00) return true;
    if ((g0 & 0xffc0) === 0xfe80) return true;
    if ((g0 & 0xffc0) === 0xfec0) return true;
    if ((g0 & 0xff00) === 0xff00) return true;
    return false;
  }

  // Reject single-integer / octal / hex obfuscated IPv4 literals (e.g. 2130706433, 0x7f000001, 0177.0.0.1)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/.test(host)) {
    return true;
  }
  const parts = host.split(".");
  if (parts.length === 4 && parts.every((p) => /^(?:0x[0-9a-f]+|\d+)$/.test(p))) {
    const octets = parts.map((p) => {
      if (p.startsWith("0x")) return Number.parseInt(p, 16);
      if (p.length > 1 && p.startsWith("0")) return Number.parseInt(p, 8);
      return Number.parseInt(p, 10);
    });
    if (octets.some((o) => !Number.isFinite(o) || o < 0 || o > 255)) return true;
    const [a, b] = octets;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && octets[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
    if (a >= 224) return true; // multicast & reserved
  }

  return false;
}

/**
 * Validate a redirect target URL for SSRF protection (HTTPS only, no credentials,
 * no loopback/private/link-local/metadata addresses).
 */
export function isSafeExternalHttpsUrl(url: string): boolean {
  if (typeof url !== "string" || !url.trim()) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates URL for SSRF protection
 */
export function validateUrl(url: string, allowedHosts: readonly string[]): boolean {
  if (typeof url !== "string" || !url.trim()) {
    configLogger.warn("security.rejected_empty_url", {});
    return false;
  }

  try {
    const parsed = new URL(url);

    // Reject URLs with embedded credentials to avoid credential confusion and secret leakage
    if (parsed.username || parsed.password) {
      configLogger.warn("security.rejected_url_credentials", {
        origin: `${parsed.protocol}//${parsed.host}`,
      });
      return false;
    }

    // Loopback is only permitted in explicit development/test environments over HTTP(S)
    if (DEV_LOCALHOST_HOSTS.has(parsed.hostname)) {
      if (!isLocalhostAllowed()) {
        configLogger.warn("security.rejected_loopback_url", {
          host: parsed.hostname,
        });
        return false;
      }
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        configLogger.warn("security.rejected_non_http_loopback", {
          protocol: parsed.protocol,
          host: parsed.hostname,
        });
        return false;
      }
      return true;
    }

    // Only HTTPS allowed for non-loopback hosts
    if (parsed.protocol !== "https:") {
      configLogger.warn("security.rejected_non_https_url", {
        url: sanitizeUrlForLog(url),
      });
      return false;
    }

    // Check if host is in allowlist (exact match or subdomain of non-loopback host)
    const isAllowed = allowedHosts.some((allowed) => {
      return parsed.hostname === allowed || parsed.hostname.endsWith(`.${allowed}`);
    });

    if (!isAllowed) {
      configLogger.warn("security.rejected_disallowed_host", {
        host: parsed.hostname,
        allowedHosts: [...allowedHosts],
      });
      return false;
    }

    return true;
  } catch {
    configLogger.warn("security.rejected_invalid_url", {
      url: sanitizeUrlForLog(url),
    });
    return false;
  }
}

export function isAllowedCnpjUrl(url: string): boolean {
  return validateUrl(url, ALLOWED_CNPJ_HOSTS);
}

export function isAllowedCepUrl(url: string): boolean {
  return validateUrl(url, ALLOWED_CEP_HOSTS);
}

export function normalizeBaseUrl(url: string): string {
  return url.endsWith("/") ? url : url + "/";
}

export function validateAndNormalizeApiConfig(config: ApiConfig): ApiConfig {
  if (!validateUrl(config.cnpjBaseUrl, ALLOWED_CNPJ_HOSTS)) {
    throw new Error(
      `Invalid or disallowed CNPJ API URL: ${sanitizeUrlForLog(config.cnpjBaseUrl)}. ` +
      `Allowed hosts: ${ALLOWED_CNPJ_HOSTS.join(", ")}`
    );
  }
  if (!validateUrl(config.cepBaseUrl, ALLOWED_CEP_HOSTS)) {
    throw new Error(
      `Invalid or disallowed CEP API URL: ${sanitizeUrlForLog(config.cepBaseUrl)}. ` +
      `Allowed hosts: ${ALLOWED_CEP_HOSTS.join(", ")}`
    );
  }

  return {
    ...config,
    cnpjBaseUrl: normalizeBaseUrl(config.cnpjBaseUrl),
    cepBaseUrl: normalizeBaseUrl(config.cepBaseUrl),
  };
}

/**
 * Parse and clamp MCP_CACHE_TTL to a safe positive range capped at CACHE.MAX_TTL_MS (24h).
 */
export function resolveCacheTTL(raw?: string | number): number {
  return parsePositiveInt(raw, CACHE.DEFAULT_TTL_MS, CACHE.MAX_TTL_MS);
}

/**
 * Pure Web-standard API config resolver (never touches filesystem).
 */
export function resolveWorkerApiConfig(overrides?: Partial<ApiConfig>): ApiConfig {
  const env = typeof process !== "undefined" ? process.env : undefined;
  const config: ApiConfig = {
    cnpjBaseUrl: env?.CNPJ_API_BASE_URL || DEFAULT_CNPJ_URL,
    cepBaseUrl: env?.CEP_API_BASE_URL || DEFAULT_CEP_URL,
  };

  if (env?.API_KEY_HEADER && env?.API_KEY_VALUE) {
    config.authHeaders = {
      [env.API_KEY_HEADER]: env.API_KEY_VALUE,
    };
  }

  if (overrides) {
    if (overrides.cnpjBaseUrl !== undefined) config.cnpjBaseUrl = overrides.cnpjBaseUrl;
    if (overrides.cepBaseUrl !== undefined) config.cepBaseUrl = overrides.cepBaseUrl;
    if (overrides.authHeaders) {
      config.authHeaders = {
        ...(config.authHeaders ?? {}),
        ...overrides.authHeaders,
      };
    }
  }

  return validateAndNormalizeApiConfig(config);
}

export function loadServerConfiguration(): ServerConfig {
  const env = typeof process !== "undefined" ? process.env : undefined;
  return {
    transport: env?.MCP_TRANSPORT || "stdio",
    httpPort: parsePositiveInt(env?.MCP_HTTP_PORT, 3000, 65535),
    httpHost: env?.MCP_HTTP_HOST?.trim() || "127.0.0.1",
    cacheSize: parsePositiveInt(env?.MCP_CACHE_SIZE, CACHE.DEFAULT_SIZE),
    cacheTTL: resolveCacheTTL(env?.MCP_CACHE_TTL),
    apiTimeout: parsePositiveInt(env?.MCP_API_TIMEOUT, TIMEOUTS.HTTP_REQUEST_MS),
  };
}
