#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type http from "node:http";
import { createMCPServer } from "../core/mcp-server.js";
import { MemoryCache } from "../core/cache.js";
import {
  loadServerConfiguration,
  resolveApiConfig,
  SERVER_NAME,
  SERVER_VERSION
} from "../config/index.js";
import { createLogger } from "../infrastructure/logger.js";
import { maskSensitiveText } from "../shared/log-redaction.js";
import {
  createCliHttpApp,
  createGracefulShutdown,
  type CliHttpContext,
  DEFAULT_CLI_HTTP_HOST,
  DEFAULT_MAX_SSE_SESSIONS,
  isLoopbackHost,
  parseCommaSeparatedList,
} from "./cli-http.js";

const cliLogger = createLogger("cli");

// Debug logging only in development
const DEBUG = process.env.NODE_ENV !== "production";
function debug(...args: unknown[]) {
  if (DEBUG) {
    const message = args
      .map((item) => (typeof item === "string" ? item : item instanceof Error ? item.message : String(item)))
      .join(" ");
    cliLogger.debug("cli.debug", { detail: maskSensitiveText(message, 500) });
  }
}

const runtimeState: {
  httpServer?: http.Server;
  httpContext?: CliHttpContext;
  mcpServer?: ReturnType<typeof createMCPServer>;
  cache?: MemoryCache;
} = {};

let shutdownRunner: ((signal?: string) => Promise<void>) | undefined;
const handleShutdownSignal = (signal: string) => {
  if (!shutdownRunner) {
    shutdownRunner = createGracefulShutdown({
      server: runtimeState.httpServer,
      httpContext: runtimeState.httpContext,
      mcpServer: runtimeState.mcpServer,
      cache: runtimeState.cache,
      logger: debug,
      onExit: (code) => process.exit(code),
    });
  }
  void shutdownRunner(signal);
};

process.on("SIGINT", () => handleShutdownSignal("SIGINT"));
process.on("SIGTERM", () => handleShutdownSignal("SIGTERM"));

async function main() {
  // Handle CLI arguments
  const args = process.argv.slice(2);
  if (args.includes("--version") || args.includes("-v")) {
    console.log(`${SERVER_NAME} v${SERVER_VERSION}`);
    process.exit(0);
  }
  if (args.includes("--help") || args.includes("-h")) {
    console.log(`${SERVER_NAME} v${SERVER_VERSION} - Model Context Protocol server for Brazilian public data

Usage:
  mcp-dadosbr [options]
  npx @aredes.me/mcp-dadosbr [options]

Options:
  -h, --help     Show this help message
  -v, --version  Show version number

Environment Variables:
  MCP_TRANSPORT         Transport mode: stdio (default) or http
  MCP_HTTP_PORT         HTTP server port (default: 3000)
  MCP_HTTP_HOST         HTTP bind host (default: 127.0.0.1)
  MCP_API_KEY           API key for HTTP/SSE auth (required outside loopback)
  MCP_ALLOWED_ORIGINS   Comma-separated allowed Origin URLs for CORS
  MCP_ALLOWED_HOSTS     Comma-separated allowed Host headers
  MCP_MAX_SSE_SESSIONS  Maximum concurrent SSE sessions (default: 100)
  CNPJ_API_BASE_URL     Custom CNPJ API base URL
  CEP_API_BASE_URL      Custom CEP API base URL
  API_KEY_HEADER        Authentication header name
  API_KEY_VALUE         Authentication header value

Examples:
  mcp-dadosbr                                    # Start with stdio transport
  MCP_TRANSPORT=http mcp-dadosbr                 # Start with HTTP transport (127.0.0.1:3000)
  CNPJ_API_BASE_URL=https://my-api.com/ npx @aredes.me/mcp-dadosbr  # Use custom API

For more information, visit: https://github.com/cristianoaredes/mcp-dadosbr`);
    process.exit(0);
  }

  // Load configurations
  const serverConfig = loadServerConfiguration();
  const apiConfig = resolveApiConfig();

  // Log configuration at startup (structured JSON on stderr)
  cliLogger.info("cli.startup_config", {
    server: SERVER_NAME,
    version: SERVER_VERSION,
    cnpjApi: apiConfig.cnpjBaseUrl,
    cepApi: apiConfig.cepBaseUrl,
    authHeaderNames: apiConfig.authHeaders ? Object.keys(apiConfig.authHeaders) : [],
  });

  // Create cache
  const cache = new MemoryCache(serverConfig.cacheSize, serverConfig.cacheTTL);
  runtimeState.cache = cache;

  // Create MCP server
  const mcpServer = createMCPServer({ apiConfig, cache });
  runtimeState.mcpServer = mcpServer;

  // Setup transport
  const transportMode = serverConfig.transport;
  if (transportMode === "http") {
    const host = serverConfig.httpHost || DEFAULT_CLI_HTTP_HOST;
    const apiKey = process.env.MCP_API_KEY?.trim() || undefined;
    if (!isLoopbackHost(host) && !apiKey) {
      cliLogger.error("cli.refused_unauthenticated_bind", { host });
      process.exit(1);
    }
    if (host === "0.0.0.0" || host === "::") {
      cliLogger.warn("cli.wildcard_bind_warning", {
        host,
        recommendation: "Prefer 127.0.0.1 and configure MCP_ALLOWED_HOSTS / MCP_ALLOWED_ORIGINS when exposing externally.",
      });
    }

    const parsedMaxSessions = Number.parseInt(process.env.MCP_MAX_SSE_SESSIONS || "", 10);
    const maxSessions =
      Number.isFinite(parsedMaxSessions) && parsedMaxSessions > 0
        ? parsedMaxSessions
        : DEFAULT_MAX_SSE_SESSIONS;

    const httpContext = createCliHttpApp({
      apiConfig,
      cache,
      host,
      apiKey,
      allowedOrigins: parseCommaSeparatedList(process.env.MCP_ALLOWED_ORIGINS),
      allowedHosts: parseCommaSeparatedList(process.env.MCP_ALLOWED_HOSTS),
      maxSessions,
      debug,
    });
    runtimeState.httpContext = httpContext;

    const port = serverConfig.httpPort;
    runtimeState.httpServer = httpContext.app.listen(port, host, () => {
      cliLogger.info("cli.started", {
        server: SERVER_NAME,
        version: SERVER_VERSION,
        transport: "http+sse",
        host,
        port,
        authEnabled: Boolean(apiKey),
      });
    });
  } else {
    const transport = new StdioServerTransport();
    await mcpServer.connect(transport);
    cliLogger.info("cli.started", {
      server: SERVER_NAME,
      version: SERVER_VERSION,
      transport: "stdio",
    });
  }
}

main().catch((error) => {
  cliLogger.error("cli.startup_failed", {
    error: maskSensitiveText(error instanceof Error ? error.message : String(error), 500),
  });
  process.exit(1);
});
