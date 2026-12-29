import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { type ClaudeWriter, UnusableAnswer } from "./claude.ts";
import type { Config } from "./config.ts";
import { OPERATIONS } from "./operations.ts";
import { SpeechError, SpeechRequest, type SpeechService } from "./speech.ts";

const MAX_BODY_BYTES = 256 * 1024;
const SPEECH_TIMEOUT_MS = 30_000;

class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface Services {
  writer: ClaudeWriter;
  speech: SpeechService | null;
  log: (line: string) => void;
}

export function createGameServer(config: Pick<Config, "clientToken" | "requestsPerMinute">, services: Services): Server {
  const allowance = new RateLimit(config.requestsPerMinute);
  return createServer((request, response) => {
    handle(request, config, services, allowance).then(
      (body) => send(response, 200, body),
      (error: unknown) => {
        const { status, message } = describe(error);
        services.log(`${request.method} ${request.url} -> ${status}: ${error instanceof Error ? error.message : String(error)}`);
        send(response, status, { error: message });
      },
    );
  });
}

async function handle(
  request: IncomingMessage,
  config: Pick<Config, "clientToken">,
  services: Services,
  allowance: RateLimit,
): Promise<unknown> {
  const path = new URL(request.url ?? "/", "http://localhost").pathname;
  if (request.method === "GET" && path === "/health") {
    return { ok: true, voice: services.speech !== null };
  }

  if (request.method !== "POST") {
    throw new HttpError(404, "Not found.");
  }

  if (config.clientToken !== null && !sameText(request.headers.authorization ?? "", "Bearer " + config.clientToken)) {
    throw new HttpError(401, "The client token is missing or wrong.");
  }

  allowance.spend(request.socket.remoteAddress ?? "unknown");
  if (path === "/v1/voice") {
    if (services.speech === null) {
      throw new HttpError(503, "No speech service is configured.");
    }

    return services.speech.speak(SpeechRequest.parse(await readJson(request)), AbortSignal.timeout(SPEECH_TIMEOUT_MS));
  }

  const name = /^\/v1\/ai\/([a-z]+)$/.exec(path)?.[1];
  const operation = name !== undefined && Object.hasOwn(OPERATIONS, name) ? OPERATIONS[name] : undefined;
  if (operation === undefined) {
    throw new HttpError(404, "Not found.");
  }

  const input = operation.input.parse(await readJson(request));
  return services.writer.run(operation, input, AbortSignal.timeout(operation.timeoutMs));
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request as AsyncIterable<Buffer>) {
    size += part.length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, "The request is too large.");
    }

    parts.push(part);
  }

  try {
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch {
    throw new HttpError(400, "The body is not valid JSON.");
  }
}

function send(response: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(text) });
  response.end(text);
}

/** What the client may know about a failure. Details stay in the log. */
function describe(error: unknown): { status: number; message: string } {
  if (error instanceof HttpError) {
    return { status: error.status, message: error.message };
  }

  if (error instanceof z.ZodError) {
    return { status: 400, message: "The request does not have the expected shape." };
  }

  if (error instanceof Anthropic.AuthenticationError || (error instanceof SpeechError && error.status === 401)) {
    return { status: 502, message: "The server's own credentials were refused." };
  }

  if (error instanceof Anthropic.RateLimitError || (error instanceof SpeechError && error.status === 429)) {
    return { status: 503, message: "The service is busy. Try again shortly." };
  }

  if (error instanceof Anthropic.APIUserAbortError || (error instanceof DOMException && error.name === "TimeoutError")) {
    return { status: 504, message: "The service took too long." };
  }

  if (error instanceof UnusableAnswer || error instanceof Anthropic.APIError || error instanceof SpeechError) {
    return { status: 502, message: "The service gave no usable answer." };
  }

  return { status: 500, message: "The server failed." };
}

function sameText(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Counts requests per address in one-minute windows. */
class RateLimit {
  readonly #limit: number;
  readonly #used = new Map<string, number>();
  #window = 0;

  constructor(limit: number) {
    this.#limit = limit;
  }

  spend(address: string): void {
    const window = Math.floor(Date.now() / 60_000);
    if (window !== this.#window) {
      this.#window = window;
      this.#used.clear();
    }

    const used = (this.#used.get(address) ?? 0) + 1;
    this.#used.set(address, used);
    if (used > this.#limit) {
      throw new HttpError(429, "Too many requests. Wait a minute.");
    }
  }
}
