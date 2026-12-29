import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { ClaudeWriter } from "./claude.ts";
import { readConfig } from "./config.ts";
import { createGameServer } from "./server.ts";
import { SpeechService } from "./speech.ts";

const envFile = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const config = readConfig(process.env);
const server = createGameServer(config, {
  writer: new ClaudeWriter(new Anthropic(), config.model),
  speech: config.speech ? new SpeechService(config.speech) : null,
  log: (line) => console.error(new Date().toISOString(), line),
});

server.listen(config.port, config.host, () => {
  console.log(`Crime Engine server: http://${config.host}:${config.port} (${config.model}, voices ${config.speech ? "on" : "off"})`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close());
}
