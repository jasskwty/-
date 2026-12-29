import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import Anthropic from "@anthropic-ai/sdk";

/** One scripted reply of the fake API. */
export interface Reply {
  text?: string;
  stopReason?: string;
  status?: number;
}

/** A local stand-in for the Messages API, so the tests run the real SDK and see what it sends. */
export class FakeClaude {
  readonly requests: { headers: Record<string, unknown>; body: any }[] = [];
  readonly #replies: Reply[];
  readonly #server: Server;

  private constructor(replies: Reply[]) {
    this.#replies = replies;
    this.#server = createServer(async (request, response) => {
      const parts: Buffer[] = [];
      for await (const part of request as AsyncIterable<Buffer>) {
        parts.push(part);
      }

      this.requests.push({ headers: request.headers, body: JSON.parse(Buffer.concat(parts).toString("utf8")) });
      const reply = this.#replies.shift() ?? { status: 500 };
      if (reply.status !== undefined) {
        response.writeHead(reply.status, { "content-type": "application/json" });
        response.end(JSON.stringify({ type: "error", error: { type: "api_error", message: "scripted failure" } }));
        return;
      }

      response.writeHead(200, { "content-type": "text/event-stream" });
      for (const event of events(reply)) {
        response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      }

      response.end();
    });
  }

  static async start(...replies: Reply[]): Promise<FakeClaude> {
    const fake = new FakeClaude(replies);
    await new Promise<void>((resolve) => fake.#server.listen(0, "127.0.0.1", resolve));
    return fake;
  }

  client(): Anthropic {
    const { port } = this.#server.address() as AddressInfo;
    return new Anthropic({ apiKey: "test", baseURL: `http://127.0.0.1:${port}` });
  }

  stop(): void {
    this.#server.closeAllConnections();
    this.#server.close();
  }
}

function events(reply: Reply): { type: string; [key: string]: unknown }[] {
  const usage = { input_tokens: 10, output_tokens: 5 };
  const start = {
    type: "message_start",
    message: { id: "msg_1", type: "message", role: "assistant", model: "fake", content: [], stop_reason: null, stop_sequence: null, usage },
  };
  const text =
    reply.text === undefined
      ? []
      : [
          { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
          { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: reply.text } },
          { type: "content_block_stop", index: 0 },
        ];
  return [
    start,
    ...text,
    { type: "message_delta", delta: { stop_reason: reply.stopReason ?? "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } },
    { type: "message_stop" },
  ];
}
