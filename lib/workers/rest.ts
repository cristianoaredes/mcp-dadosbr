/**
 * REST API endpoints for ChatGPT integration
 */

import { corsHeaders, Env } from '../adapters/cloudflare.js';
import { handleMCPRequest } from '../adapters/cloudflare.js';
import { createLogger } from '../infrastructure/logger.js';
import type { RequestContext } from '../infrastructure/tracing.js';
import { maskSensitiveText } from '../shared/log-redaction.js';
import { MCPRequest } from '../types/index.js';
import {
  SearchRequestBody,
  IntelligenceRequestBody,
  ThinkingRequestBody
} from './types.js';

const restLogger = createLogger('worker-rest');

function invalidJsonResponse(): { ok: false; response: Response } {
  return {
    ok: false,
    response: new Response(
      JSON.stringify({
        error: 'Bad Request',
        message: 'Invalid JSON payload',
      }),
      {
        status: 400,
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders,
        },
      }
    ),
  };
}

/**
 * Parse a JSON object request body, returning a sanitized 400 response on malformed JSON.
 */
const MAX_REST_BODY_BYTES = 1024 * 1024; // 1 MB

async function parseJsonBody<T>(
  request: Request
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  const contentLengthHeader = request.headers?.get('content-length');
  if (contentLengthHeader) {
    const parsedLen = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(parsedLen) && parsedLen > MAX_REST_BODY_BYTES) {
      return {
        ok: false,
        response: new Response(
          JSON.stringify({ error: 'Payload Too Large', message: 'Request body exceeds 1MB limit' }),
          { status: 413, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
        ),
      };
    }
  }
  let raw: string;
  try {
    raw = await request.text();
  } catch (error: unknown) {
    throw error;
  }
  if (new TextEncoder().encode(raw).byteLength > MAX_REST_BODY_BYTES) {
    return {
      ok: false,
      response: new Response(
        JSON.stringify({ error: 'Payload Too Large', message: 'Request body exceeds 1MB limit' }),
        { status: 413, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      ),
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error: unknown) {
    if (error instanceof SyntaxError || (error instanceof Error && error.name === 'SyntaxError')) {
      return invalidJsonResponse();
    }
    throw error;
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return invalidJsonResponse();
  }

  return { ok: true, data: parsed as T };
}

/**
 * Log a masked internal error and return a generic 500 response without leaking raw error details.
 */
function internalServerErrorResponse(
  endpoint: string,
  error: unknown,
  requestContext?: RequestContext
): Response {
  restLogger.error(
    'rest.handler_error',
    {
      endpoint,
      error: maskSensitiveText(error instanceof Error ? error.message : String(error)),
    },
    requestContext?.requestId
  );
  return new Response(
    JSON.stringify({
      error: 'Internal server error',
    }),
    {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        ...corsHeaders,
      },
    }
  );
}

function mapMcpErrorStatus(error: { code?: number; data?: unknown; message?: string }): number {
  const detail = `${error.message ?? ''} ${typeof error.data === 'string' ? error.data : ''}`;
  if (/not found/i.test(detail)) return 404;
  if (/rate limit/i.test(detail)) return 429;
  if (/timed? ?out|timeout/i.test(detail)) return 504;
  if (/invalid|required|must be|validation|expected/i.test(detail)) return 400;
  if (error.code === -32602) return 400;
  if (error.code === -32603) return 502;
  return 400;
}

/**
 * Handle /cnpj/{cnpj} and /cep/{cep} GET endpoints
 */
export async function handleLookupEndpoint(
  toolType: string,
  value: string,
  env: Env,
  requestContext?: RequestContext
): Promise<Response> {
  try {
    const mcpRequest: MCPRequest = {
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: {
        name: `${toolType}_lookup`,
        arguments: { [toolType]: value }
      }
    };

    const mcpResponse = await handleMCPRequest(mcpRequest, env, requestContext);

    if (mcpResponse.error) {
      const status = mapMcpErrorStatus(mcpResponse.error);
      return new Response(
        JSON.stringify({
          error: mcpResponse.error.message,
          code: mcpResponse.error.code,
        }),
        {
          status,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        }
      );
    }

    return new Response(JSON.stringify(mcpResponse.result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ...corsHeaders,
      },
    });
  } catch (error: unknown) {
    return internalServerErrorResponse(
      toolType === 'cnpj' || toolType === 'cep' ? `/${toolType}` : '/lookup',
      error,
      requestContext
    );
  }
}

/**
 * Handle /search POST endpoint
 */
export async function handleSearchEndpoint(
  request: Request,
  env: Env,
  requestContext?: RequestContext
): Promise<Response> {
  try {
    const parsedBody = await parseJsonBody<SearchRequestBody>(request);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }

    const { query, max_results = 5 } = parsedBody.data;

    if (!query) {
      return new Response(
        JSON.stringify({ error: 'Missing query parameter' }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        }
      );
    }

    const mcpRequest: MCPRequest = {
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: {
        name: 'cnpj_search',
        arguments: { query, max_results }
      }
    };

    const mcpResponse = await handleMCPRequest(mcpRequest, env, requestContext);

    if (mcpResponse.error) {
      return new Response(
        JSON.stringify({
          error: mcpResponse.error.message,
          code: mcpResponse.error.code
        }),
        {
          status: mapMcpErrorStatus(mcpResponse.error),
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        }
      );
    }

    return new Response(JSON.stringify(mcpResponse.result, null, 2), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    });
  } catch (error: unknown) {
    return internalServerErrorResponse('/search', error, requestContext);
  }
}

/**
 * Handle /intelligence POST endpoint
 */
export async function handleIntelligenceEndpoint(
  request: Request,
  env: Env,
  requestContext?: RequestContext
): Promise<Response> {
  try {
    const parsedBody = await parseJsonBody<IntelligenceRequestBody>(request);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }

    const {
      cnpj,
      categories,
      provider,
      max_results_per_query,
      max_queries,
      max_results,
      include_partners,
    } = parsedBody.data;

    if (!cnpj) {
      return new Response(
        JSON.stringify({ error: 'Missing cnpj parameter' }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        }
      );
    }

    const args: Record<string, unknown> = { cnpj };
    if (categories !== undefined) args.categories = categories;
    if (provider !== undefined) args.provider = provider;
    if (max_results_per_query !== undefined) args.max_results_per_query = max_results_per_query;
    if (max_queries !== undefined) args.max_queries = max_queries;
    if (max_results !== undefined) args.max_results = max_results;
    if (include_partners !== undefined) args.include_partners = include_partners;

    const mcpRequest: MCPRequest = {
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: {
        name: 'cnpj_intelligence',
        arguments: args
      }
    };

    const mcpResponse = await handleMCPRequest(mcpRequest, env, requestContext);

    if (mcpResponse.error) {
      return new Response(
        JSON.stringify({
          error: mcpResponse.error.message,
          code: mcpResponse.error.code
        }),
        {
          status: mapMcpErrorStatus(mcpResponse.error),
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        }
      );
    }

    return new Response(JSON.stringify(mcpResponse.result, null, 2), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    });
  } catch (error: unknown) {
    return internalServerErrorResponse('/intelligence', error, requestContext);
  }
}

/**
 * Handle /thinking POST endpoint
 */
export async function handleThinkingEndpoint(
  request: Request,
  env: Env,
  requestContext?: RequestContext
): Promise<Response> {
  try {
    const parsedBody = await parseJsonBody<ThinkingRequestBody>(request);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }

    const body = parsedBody.data;

    const mcpRequest: MCPRequest = {
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: {
        name: 'sequentialthinking',
        arguments: body
      }
    };

    const mcpResponse = await handleMCPRequest(mcpRequest, env, requestContext);

    if (mcpResponse.error) {
      return new Response(
        JSON.stringify({
          error: mcpResponse.error.message,
          code: mcpResponse.error.code
        }),
        {
          status: mapMcpErrorStatus(mcpResponse.error),
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        }
      );
    }

    return new Response(JSON.stringify(mcpResponse.result, null, 2), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    });
  } catch (error: unknown) {
    return internalServerErrorResponse('/thinking', error, requestContext);
  }
}
