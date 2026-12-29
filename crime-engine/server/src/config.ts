/** Every setting of the server, read once at start. This is the only file that names a model. */
export interface Config {
  host: string;
  port: number;
  /** When set, clients must send it as a bearer token. */
  clientToken: string | null;
  requestsPerMinute: number;
  model: string;
  speech: SpeechConfig | null;
}

export interface SpeechConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  voices: { male: string[]; female: string[] };
}

const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const host = env.HOST || "127.0.0.1";
  const clientToken = env.CLIENT_TOKEN || null;
  if (!LOOPBACK.has(host) && clientToken === null) {
    throw new Error("Set CLIENT_TOKEN before listening on " + host + ". Without it anybody could spend your credit.");
  }

  return {
    host,
    port: wholeNumber(env.PORT, 8787, "PORT"),
    clientToken,
    requestsPerMinute: wholeNumber(env.REQUESTS_PER_MINUTE, 60, "REQUESTS_PER_MINUTE"),
    model: env.CRIME_ENGINE_MODEL || "claude-opus-5-6",
    speech: env.ELEVENLABS_API_KEY
      ? {
          apiKey: env.ELEVENLABS_API_KEY,
          baseUrl: "https://api.elevenlabs.io",
          model: env.ELEVENLABS_MODEL || "eleven_v4_turbo",
          voices: { male: list(env.VOICES_MALE), female: list(env.VOICES_FEMALE) },
        }
      : null,
  };
}

function wholeNumber(value: string | undefined, fallback: number, name: string): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(name + " must be a positive whole number.");
  }

  return parsed;
}

function list(value: string | undefined): string[] {
  return (value ?? "").split(",").map((part) => part.trim()).filter((part) => part.length > 0);
}
