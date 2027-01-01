// Core MCP server interfaces
export interface ApiConfig {
  cnpjBaseUrl: string;
  cepBaseUrl: string;
  authHeaders?: Record<string, string>;
}

export interface ServerConfig {
  transport: string;
  httpPort: number;
  httpHost?: string;
  cacheSize: number;
  cacheTTL: number;
  apiTimeout: number;
}

// Configuration file structure
export interface ConfigFile {
  apiUrls?: {
    cnpj?: string;
    cep?: string;
  };
  auth?: {
    headers?: Record<string, string>;
  };
}

// HTTP Response interface
export interface HttpResponse {
  ok: boolean;
  data?: unknown;
  error?: string;
  source: string;
}

// Tool execution result
export interface LookupResult {
  ok: boolean;
  data?: unknown;
  error?: string;
  source?: { url: string; fetchedAt: string };
}

// Metrics tracking
export interface Metrics {
  requests: number;
  cacheHits: number;
  errors: number;
  totalTime: number;
  startTime: number;
}

export interface ToolMetrics {
  requests: number;
  errors: number;
  cacheHits: number;
  totalTimeMs: number;
  avgTimeMs: number;
  maxTimeMs: number;
}

// Cache interfaces
export interface CacheEntry {
  data: unknown;
  expires: number;
}

export interface Cache {
  get<T = unknown>(key: string): Promise<T | null> | T | null;
  set<T = unknown>(key: string, data: T, ttlMs?: number): Promise<void> | void;
  delete?(key: string): Promise<boolean> | boolean;
  clear?(): Promise<void> | void;
}

// MCP Request/Response for Cloudflare Workers
export interface MCPRequest {
  jsonrpc: string;
  id: string | number | null;
  method: string;
  params?: unknown;
}

export interface MCPResponse {
  jsonrpc: string;
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}
