import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { type TestContext, test } from "node:test";
import { ClaudeWriter } from "../src/claude.ts";
import { readConfig } from "../src/config.ts";
import { OPERATIONS, systemPrompt } from "../src/operations.ts";
import { createGameServer } from "../src/server.ts";
import { SpeechService } from "../src/speech.ts";
import { FakeClaude, type Reply } from "./fakeClaude.ts";

const MODEL = "test-model";
const INTENT = { question: "وين كنت؟", options: [{ id: "S1", text: "أين كنت ليلة الواقعة؟" }] };

interface Setup {
  replies?: Reply[];
  clientToken?: string;
  requestsPerMinute?: number;
  speech?: SpeechService;
}

async function start(context: TestContext, setup: Setup = {}) {
  const claude = await FakeClaude.start(...(setup.replies ?? []));
  const logged: string[] = [];
  const server = createGameServer(
    { clientToken: setup.clientToken ?? null, requestsPerMinute: setup.requestsPerMinute ?? 100 },
    { writer: new ClaudeWriter(claude.client(), MODEL), speech: setup.speech ?? null, log: (line) => logged.push(line) },
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => {
    server.closeAllConnections();
    server.close();
    claude.stop();
  });

  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = async (path: string, body: unknown, headers: Record<string, string> = {}) => {
    const response = await fetch(base + path, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
    return { status: response.status, body: (await response.json()) as any };
  };
  return { base, post, claude, logged };
}

test("an operation reaches the model with a schema, a cached prompt and a fallback", async (context) => {
  const { post, claude } = await start(context, { replies: [{ text: '{"id":"S1"}' }] });
  assert.deepEqual(await post("/v1/ai/intent", INTENT), { status: 200, body: { id: "S1" } });

  const { body, headers } = claude.requests[0]!;
  assert.equal(body.model, MODEL);
  assert.equal(body.system[0].text, systemPrompt(OPERATIONS.intent!));
  assert.deepEqual(body.system[0].cache_control, { type: "ephemeral" });
  assert.deepEqual(JSON.parse(body.messages[0].content), INTENT);
  assert.equal(body.output_config.effort, "low");
  assert.equal(body.output_config.format.type, "json_schema");
  assert.equal(body.output_config.format.schema.additionalProperties, false);
  assert.equal(body.fallbacks, "default");
  assert.match(String(headers["anthropic-beta"]), /server-side-fallback-2026-07-01/);
  for (const removed of ["temperature", "top_p", "top_k", "thinking", "tool_choice"]) {
    assert.equal(removed in body, false, removed);
  }
});

test("every operation has a schema the API accepts", async (context) => {
  for (const [name, operation] of Object.entries(OPERATIONS)) {
    await context.test(name, async (inner) => {
      const claude = await FakeClaude.start({ status: 400 });
      inner.after(() => claude.stop());
      await assert.rejects(new ClaudeWriter(claude.client(), MODEL).run(operation, {}, AbortSignal.timeout(5000)));
      walk(claude.requests[0]!.body.output_config.format.schema);
    });
  }

  function walk(schema: any): void {
    const known = ["type", "properties", "required", "additionalProperties", "items", "anyOf", "enum", "description"];
    assert.deepEqual(Object.keys(schema).filter((key) => !known.includes(key)), []);
    if (schema.type === "object") {
      assert.equal(schema.additionalProperties, false);
      assert.deepEqual([...schema.required].sort(), Object.keys(schema.properties).sort());
      Object.values(schema.properties).forEach(walk);
    }

    (schema.anyOf ?? []).forEach(walk);
    if (schema.items) {
      walk(schema.items);
    }
  }
});

test("a reply that broke the schema is asked for once more", async (context) => {
  const { post, claude } = await start(context, { replies: [{ stopReason: "schema_enforcement_failed" }, { text: '{"id":null}' }] });
  assert.deepEqual(await post("/v1/ai/intent", INTENT), { status: 200, body: { id: null } });
  assert.equal(claude.requests.length, 2);
});

test("a refusal, a cut reply and an API failure become errors without details", async (context) => {
  for (const reply of [{ stopReason: "refusal" }, { stopReason: "max_tokens", text: '{"id":"S1"}' }, { status: 400 }] satisfies Reply[]) {
    const { post, logged } = await start(context, { replies: [reply] });
    const answer = await post("/v1/ai/intent", INTENT);
    assert.equal(answer.status, 502);
    assert.equal(answer.body.error, "The service gave no usable answer.");
    assert.equal(logged.length, 1);
  }
});

test("requests are checked before anything is spent", async (context) => {
  const { post, base, claude } = await start(context, { clientToken: "secret" });
  const token = { authorization: "Bearer secret" };
  assert.equal((await post("/v1/ai/intent", INTENT)).status, 401);
  assert.equal((await post("/v1/ai/intent", INTENT, { authorization: "Bearer wrong!" })).status, 401);
  assert.equal((await post("/v1/ai/intent", { question: "" }, token)).status, 400);
  assert.equal((await post("/v1/ai/intent", "{", token)).status, 400);
  assert.equal((await post("/v1/ai/intent", "x".repeat(300_000), token)).status, 413);
  assert.equal((await post("/v1/ai/constructor", INTENT, token)).status, 404);
  assert.equal((await post("/v1/voice", {}, token)).status, 503);
  assert.deepEqual(await (await fetch(base + "/health")).json(), { ok: true, voice: false });
  assert.equal(claude.requests.length, 0);
});

test("one address cannot spend without limit", async (context) => {
  const { post } = await start(context, { requestsPerMinute: 2, replies: [{ text: '{"id":null}' }, { text: '{"id":null}' }] });
  const statuses = [];
  for (let i = 0; i < 3; i++) {
    statuses.push((await post("/v1/ai/intent", INTENT)).status);
  }

  assert.deepEqual(statuses, [200, 200, 429]);
});

test("a server open to the network needs a token", () => {
  assert.throws(() => readConfig({ HOST: "0.0.0.0" }), /CLIENT_TOKEN/);
  assert.throws(() => readConfig({ PORT: "abc" }), /PORT/);
  assert.equal(readConfig({ HOST: "0.0.0.0", CLIENT_TOKEN: "t" }).clientToken, "t");
  assert.equal(readConfig({}).speech, null);
  assert.deepEqual(readConfig({ ELEVENLABS_API_KEY: "k", VOICES_MALE: "a, b," }).speech?.voices, { male: ["a", "b"], female: [] });
});

test("voices are cast from the account and the lips get their timing", async (context) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const speech = new SpeechService(
    { apiKey: "k", baseUrl: "https://speech.test", model: "m", voices: { male: [], female: [] } },
    async (url, init) => {
      calls.push({ url, init });
      return url.includes("/v2/voices")
        ? Response.json({
            voices: [
              { voice_id: "english", category: "premade", is_owner: false, labels: { gender: "male", language: "en" } },
              { voice_id: "arabic", category: "professional", is_owner: false, labels: { gender: "male", language: "ar" } },
              { voice_id: "owner", category: "professional", is_owner: true, labels: { gender: "male", language: "ar" } },
              { voice_id: "woman", category: "premade", is_owner: null, labels: { gender: "female", language: null } },
            ],
          })
        : Response.json({
            audio_base64: "AAAA",
            alignment: { characters: ["ن"], character_start_times_seconds: [0], character_end_times_seconds: [0.2] },
          });
    },
  );
  const { post } = await start(context, { speech });
  const request = { text: "نعم.", gender: "Male", voice: 0, tone: "Breaking", rate: 0.7 };
  const answer = await post("/v1/voice", request);
  assert.deepEqual(answer, { status: 200, body: { sampleRate: 24000, audio: "AAAA", characters: ["ن"], starts: [0], ends: [0.2] } });
  assert.equal((await post("/v1/voice", { ...request, voice: 1 })).status, 200);
  assert.equal((await post("/v1/voice", { ...request, voice: 2 })).status, 200);
  assert.equal((await post("/v1/voice", { ...request, tone: "Shouting" })).status, 400);

  assert.equal(calls.filter((call) => call.url.includes("/v2/voices")).length, 1);
  const spoken = calls.filter((call) => call.url.includes("text-to-speech"));
  assert.deepEqual(spoken.map((call) => /text-to-speech\/(\w+)/.exec(call.url)?.[1]), ["arabic", "english", "arabic"]);
  const body = JSON.parse(String(spoken[0]!.init.body));
  assert.equal(body.language_code, "ar");
  assert.equal(body.voice_settings.speed, 0.7);
});

test("a refused speech key is reported as the server's problem", async (context) => {
  const speech = new SpeechService(
    { apiKey: "bad", baseUrl: "https://speech.test", model: "m", voices: { male: ["a"], female: ["b"] } },
    async () => new Response("no", { status: 401 }),
  );
  const { post } = await start(context, { speech });
  const answer = await post("/v1/voice", { text: "نعم.", gender: "Male", voice: 0, tone: "Calm" });
  assert.deepEqual(answer, { status: 502, body: { error: "The server's own credentials were refused." } });
});
