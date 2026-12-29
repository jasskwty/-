import { z } from "zod";
import type { SpeechConfig } from "./config.ts";

export const SpeechRequest = z.object({
  text: z.string().min(1).max(1500),
  gender: z.enum(["Male", "Female"]),
  /** Which of the voices of that gender. */
  voice: z.int().min(0).max(63),
  tone: z.enum(["Calm", "Tense", "Angry", "Cold", "Breaking"]),
  /** 1 is normal speed. */
  rate: z.number().min(0.7).max(1.3).default(1),
  seed: z.int().min(0).max(4_294_967_295).optional(),
});

export type SpeechRequest = z.infer<typeof SpeechRequest>;

export interface Speech {
  sampleRate: number;
  /** 16-bit little-endian mono samples in base64. */
  audio: string;
  /** What is spoken and when, for the lips. */
  characters: string[];
  starts: number[];
  ends: number[];
}

/** The speech service refused or failed. */
export class SpeechError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const SAMPLE_RATE = 24_000;

/** A steady voice sounds controlled, an unsteady one lets the feeling through. */
const TONES: Record<SpeechRequest["tone"], { stability: number; speed: number }> = {
  Calm: { stability: 0.6, speed: 1 },
  Tense: { stability: 0.35, speed: 1.07 },
  Angry: { stability: 0.3, speed: 1.1 },
  Cold: { stability: 0.85, speed: 0.94 },
  Breaking: { stability: 0.15, speed: 0.86 },
};

const Alignment = z.object({
  characters: z.array(z.string()),
  character_start_times_seconds: z.array(z.number()),
  character_end_times_seconds: z.array(z.number()),
});

const SpeechAnswer = z.object({ audio_base64: z.string().min(1), alignment: Alignment.nullish() });

const VoiceList = z.object({
  voices: z.array(
    z.object({
      voice_id: z.string(),
      category: z.string().nullish(),
      is_owner: z.boolean().nullish(),
      labels: z.record(z.string(), z.string().nullable()).nullish(),
    }),
  ),
});

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Speaks for the characters through ElevenLabs. */
export class SpeechService {
  readonly #config: SpeechConfig;
  readonly #fetch: Fetch;
  #voices: Promise<SpeechConfig["voices"]> | null = null;

  constructor(config: SpeechConfig, fetchFunction: Fetch = fetch) {
    this.#config = config;
    this.#fetch = fetchFunction;
  }

  async speak(request: SpeechRequest, signal: AbortSignal): Promise<Speech> {
    const voices = (await this.#castVoices())[request.gender === "Female" ? "female" : "male"];
    const voice = voices[request.voice % voices.length];
    if (voice === undefined) {
      throw new SpeechError(503, "The account has no " + request.gender.toLowerCase() + " voice.");
    }

    const tone = TONES[request.tone];
    const url = `/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=pcm_${SAMPLE_RATE}`;
    const answer = SpeechAnswer.parse(
      await this.#call(url, signal, {
        text: request.text,
        model_id: this.#config.model,
        language_code: "ar",
        seed: request.seed,
        voice_settings: { stability: tone.stability, similarity_boost: 0.75, speed: limit(tone.speed * request.rate, 0.7, 1.2) },
      }),
    );
    return {
      sampleRate: SAMPLE_RATE,
      audio: answer.audio_base64,
      characters: answer.alignment?.characters ?? [],
      starts: answer.alignment?.character_start_times_seconds ?? [],
      ends: answer.alignment?.character_end_times_seconds ?? [],
    };
  }

  /** The configured voices, completed from the account. A failed lookup is tried again next time. */
  #castVoices(): Promise<SpeechConfig["voices"]> {
    this.#voices ??= this.#findVoices().catch((error: unknown) => {
      this.#voices = null;
      throw error;
    });
    return this.#voices;
  }

  async #findVoices(): Promise<SpeechConfig["voices"]> {
    const { male, female } = this.#config.voices;
    if (male.length > 0 && female.length > 0) {
      return { male, female };
    }

    const answer = VoiceList.parse(await this.#call("/v2/voices?page_size=100", AbortSignal.timeout(15_000)));
    const pick = (gender: string) =>
      answer.voices
        // A clone of the account's owner should not become a suspect without being asked.
        .filter((voice) => voice.labels?.gender === gender && voice.is_owner !== true && voice.category !== "cloned")
        .sort((a, b) => Number(b.labels?.language === "ar") - Number(a.labels?.language === "ar") || a.voice_id.localeCompare(b.voice_id))
        .slice(0, 4)
        .map((voice) => voice.voice_id);
    return { male: male.length > 0 ? male : pick("male"), female: female.length > 0 ? female : pick("female") };
  }

  async #call(path: string, signal: AbortSignal, body?: unknown): Promise<unknown> {
    const response = await this.#fetch(this.#config.baseUrl + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "xi-api-key": this.#config.apiKey, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? null : JSON.stringify(body),
      signal,
    });
    if (!response.ok) {
      throw new SpeechError(response.status, (await response.text()).slice(0, 500));
    }

    return response.json();
  }
}

function limit(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}
