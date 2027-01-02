/**
 * Web-standard streaming body readers with hard byte caps.
 * Aborts and cancels the underlying stream as soon as maxBytes is exceeded,
 * preventing full-body buffering / OOM on chunked responses without Content-Length.
 */

export class BodySizeLimitError extends Error {
  constructor(
    public readonly label: string,
    public readonly maxBytes: number
  ) {
    super(`${label} exceeds maximum size of ${maxBytes} bytes`);
    this.name = "BodySizeLimitError";
  }
}

function cancelMessageBodyQuietly(
  message: { body?: ReadableStream<Uint8Array> | null }
): void {
  try {
    void message.body?.cancel?.()?.catch?.(() => {});
  } catch {
    // Best-effort cancellation on stubbed/closed streams
  }
}

function checkContentLengthHeader(
  message: { headers?: Headers; body?: ReadableStream<Uint8Array> | null },
  maxBytes: number,
  label: string
): void {
  const contentLength = message.headers?.get("content-length");
  if (!contentLength) return;
  const parsed = Number.parseInt(contentLength, 10);
  if (Number.isFinite(parsed) && parsed > maxBytes) {
    cancelMessageBodyQuietly(message);
    throw new BodySizeLimitError(label, maxBytes);
  }
}

function concatChunks(chunks: Uint8Array[], totalBytes: number): Uint8Array {
  if (chunks.length === 0) return new Uint8Array(0);
  if (chunks.length === 1) return chunks[0];
  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function readStreamBytesBounded(
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
  label: string
): Promise<Uint8Array> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Best-effort cancellation
        }
        throw new BodySizeLimitError(label, maxBytes);
      }
      chunks.push(value);
    }
    return concatChunks(chunks, totalBytes);
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Already released or errored
    }
  }
}

/**
 * Read a Response or Request body into an ArrayBuffer with streaming byte enforcement.
 * Falls back cleanly to `.text()`/`.arrayBuffer()` only when `.body` is absent (e.g. unit-test stubs).
 */
export async function readBodyBytesBounded(
  message: { headers?: Headers; body?: ReadableStream<Uint8Array> | null; arrayBuffer?: () => Promise<ArrayBuffer>; text?: () => Promise<string> },
  maxBytes: number,
  label: string
): Promise<ArrayBuffer> {
  checkContentLengthHeader(message, maxBytes, label);

  if (message.body && typeof message.body.getReader === "function") {
    const bytes = await readStreamBytesBounded(message.body, maxBytes, label);
    // Copy to exact-length ArrayBuffer (avoids returning oversized backing buffer views)
    const out = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(out).set(bytes);
    return out;
  }

  if (typeof message.arrayBuffer === "function") {
    const buf = await message.arrayBuffer();
    if (buf.byteLength > maxBytes) {
      throw new BodySizeLimitError(label, maxBytes);
    }
    return buf;
  }

  if (typeof message.text === "function") {
    const text = await message.text();
    const encoded = new TextEncoder().encode(text);
    if (encoded.byteLength > maxBytes) {
      throw new BodySizeLimitError(label, maxBytes);
    }
    const out = new ArrayBuffer(encoded.byteLength);
    new Uint8Array(out).set(encoded);
    return out;
  }

  return new ArrayBuffer(0);
}

/**
 * Read a Response or Request body as UTF-8 text with streaming byte enforcement.
 */
export async function readBodyTextBounded(
  message: { headers?: Headers; body?: ReadableStream<Uint8Array> | null; arrayBuffer?: () => Promise<ArrayBuffer>; text?: () => Promise<string> },
  maxBytes: number,
  label: string
): Promise<string> {
  checkContentLengthHeader(message, maxBytes, label);

  if (message.body && typeof message.body.getReader === "function") {
    const bytes = await readStreamBytesBounded(message.body, maxBytes, label);
    return new TextDecoder("utf-8").decode(bytes);
  }

  if (typeof message.text === "function") {
    const text = await message.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      throw new BodySizeLimitError(label, maxBytes);
    }
    return text;
  }

  const buf = await readBodyBytesBounded(message, maxBytes, label);
  return new TextDecoder("utf-8").decode(buf);
}

/**
 * Read and parse a JSON Response body with streaming byte enforcement.
 */
export async function readResponseJsonBounded(
  response: Response,
  maxBytes: number,
  label: string
): Promise<unknown> {
  const text = await readBodyTextBounded(response, maxBytes, label);
  return JSON.parse(text);
}
