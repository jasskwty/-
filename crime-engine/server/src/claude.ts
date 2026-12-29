import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { type Operation, systemPrompt } from "./operations.ts";

/** The model answered, but not with something the game can use. */
export class UnusableAnswer extends Error {}

export class ClaudeWriter {
  readonly #client: Anthropic;
  readonly #model: string;

  constructor(client: Anthropic, model: string) {
    this.#client = client;
    this.#model = model;
  }

  /** Runs one operation. `input` must already match the operation's schema. */
  async run(operation: Operation, input: unknown, signal: AbortSignal): Promise<unknown> {
    const message = await this.#ask(operation, input, signal);
    // A reply that breaks the schema is rare and usually works the second time.
    const answer = message.stop_reason === "schema_enforcement_failed" ? await this.#ask(operation, input, signal) : message;
    if (answer.stop_reason !== "end_turn") {
      throw new UnusableAnswer("The model stopped early: " + answer.stop_reason);
    }

    if (answer.parsed_output === null) {
      throw new UnusableAnswer("The model gave no answer.");
    }

    return answer.parsed_output;
  }

  #ask(operation: Operation, input: unknown, signal: AbortSignal) {
    const stream = this.#client.beta.messages.stream(
      {
        model: this.#model,
        max_tokens: operation.maxTokens,
        system: [{ type: "text", text: systemPrompt(operation), cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: JSON.stringify(input) }],
        output_config: { effort: operation.effort, format: betaZodOutputFormat(operation.output) },
        // Crime stories can trip a safety check by accident. Another model then answers inside the same call.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { signal, timeout: operation.timeoutMs, maxRetries: 1 },
    );
    return stream.finalMessage();
  }
}
