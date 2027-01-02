/**
 * Log redaction helpers to avoid leaking PII, CNPJs, CPFs, emails,
 * full search queries, or reasoning traces into server logs.
 */

export function maskCnpj(cnpj: string): string {
  if (typeof cnpj !== "string") return "***";
  const digits = cnpj.replace(/\D/g, "");
  return digits.length >= 4 ? `***${digits.slice(-4)}` : "***";
}

/**
 * Pseudonymize/mask IPv4 and IPv6 addresses unconditionally (independent of NODE_ENV)
 * so raw client IPs are never written to auth or rate-limit logs.
 */
export function maskClientIp(ip: string): string {
  if (typeof ip !== "string") return "unknown";
  const trimmed = ip.trim();
  if (!trimmed || trimmed.toLowerCase() === "unknown") return "unknown";

  // Handle IPv4-mapped IPv6 addresses (e.g., ::ffff:127.0.0.1) and strip IPv6 zone IDs (e.g., %en0)
  const withoutZone = trimmed.split("%")[0] || trimmed;
  const normalized = withoutZone.toLowerCase().startsWith("::ffff:")
    ? withoutZone.slice(7)
    : withoutZone;

  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(normalized);
  if (ipv4Match) {
    return `${ipv4Match[1]}.${ipv4Match[2]}.x.x`;
  }

  if (normalized.includes(":")) {
    if (normalized === "::1" || normalized === "::") {
      return "::*";
    }
    const segments = normalized.split(":").filter(Boolean);
    if (segments.length === 0) return "*:*";
    return `${segments.slice(0, Math.min(2, segments.length)).join(":")}:*`;
  }

  return "***";
}

export function summarizeQueryForLog(query: string): string {
  const len = typeof query === "string" ? query.length : 0;
  return `query(len=${len})`;
}

export function maskSensitiveText(text: string, maxLen: number = 120): string {
  if (typeof text !== "string") return "";
  const sanitized = text
    .replace(/[\r\n]+/g, " ")
    .replace(/\b(?:Bearer|APIKey|Basic)\s+[^\s"',;]+/gi, "[REDACTED]")
    .replace(
      /(["']?)([a-z0-9_.-]*(?:x-api-key|api[_-]?key|token|secret|password|private[_-]?key|chave-api-dados))\1(\s*[=:]\s*)(?:"[^"]*"|'[^']*'|[^\s&"',;}]+)/gi,
      "$1$2$1$3[REDACTED]"
    )
    .replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, "[REDACTED]")
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "[REDACTED]")
    .replace(/(?<!\d)\d{14}(?!\d)/g, "[REDACTED]")
    .replace(/(?<!\d)\d{11}(?!\d)/g, "[REDACTED]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED]")
    .trim();

  if (sanitized.length <= maxLen) {
    return sanitized;
  }
  return sanitized.slice(0, Math.max(0, maxLen - 3)) + "...";
}
