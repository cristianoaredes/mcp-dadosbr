import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ApiConfig, ConfigFile } from "../types/index.js";
import {
  DEFAULT_CEP_URL,
  DEFAULT_CNPJ_URL,
  validateAndNormalizeApiConfig,
} from "./shared.js";

export {
  DEFAULT_CNPJ_URL,
  DEFAULT_CEP_URL,
  SERVER_NAME,
  SERVER_VERSION,
  ALLOWED_CNPJ_HOSTS,
  ALLOWED_CEP_HOSTS,
  sanitizeUrlForLog,
  parsePositiveInt,
  isPrivateOrLoopbackHost,
  isSafeExternalHttpsUrl,
  validateUrl,
  isAllowedCnpjUrl,
  isAllowedCepUrl,
  normalizeBaseUrl,
  validateAndNormalizeApiConfig,
  resolveCacheTTL,
  resolveWorkerApiConfig,
  loadServerConfiguration,
} from "./shared.js";

// Configuration loading with hierarchy: env vars > config file > defaults
function loadApiConfiguration(): ApiConfig {
  const config: ApiConfig = {
    cnpjBaseUrl: DEFAULT_CNPJ_URL,
    cepBaseUrl: DEFAULT_CEP_URL,
  };

  // Try to load from config file first
  try {
    const configPath = resolve(process.cwd(), ".mcprc.json");
    const configFile: ConfigFile = JSON.parse(
      readFileSync(configPath, "utf-8")
    );

    if (configFile.apiUrls?.cnpj) {
      config.cnpjBaseUrl = configFile.apiUrls.cnpj;
    }
    if (configFile.apiUrls?.cep) {
      config.cepBaseUrl = configFile.apiUrls.cep;
    }
    if (configFile.auth?.headers) {
      config.authHeaders = configFile.auth.headers;
    }
  } catch {
    // Config file doesn't exist or is invalid, continue with defaults
  }

  // Environment variables override config file
  if (process.env.CNPJ_API_BASE_URL) {
    config.cnpjBaseUrl = process.env.CNPJ_API_BASE_URL;
  }
  if (process.env.CEP_API_BASE_URL) {
    config.cepBaseUrl = process.env.CEP_API_BASE_URL;
  }

  // Handle authentication from environment variables
  if (process.env.API_KEY_HEADER && process.env.API_KEY_VALUE) {
    config.authHeaders = {
      ...config.authHeaders,
      [process.env.API_KEY_HEADER]: process.env.API_KEY_VALUE,
    };
  }

  // Validate and normalize URLs with SSRF protection
  return validateAndNormalizeApiConfig(config);
}

export function resolveApiConfig(overrides?: Partial<ApiConfig>): ApiConfig {
  const base = loadApiConfiguration();
  if (!overrides) return base;
  const merged: ApiConfig = {
    ...base,
    ...(overrides.cnpjBaseUrl !== undefined ? { cnpjBaseUrl: overrides.cnpjBaseUrl } : {}),
    ...(overrides.cepBaseUrl !== undefined ? { cepBaseUrl: overrides.cepBaseUrl } : {}),
  };
  if (base.authHeaders || overrides.authHeaders) {
    merged.authHeaders = {
      ...(base.authHeaders ?? {}),
      ...(overrides.authHeaders ?? {}),
    };
  }
  return validateAndNormalizeApiConfig(merged);
}
