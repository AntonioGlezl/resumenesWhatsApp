import { createHash, timingSafeEqual } from "node:crypto";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";

export interface Transcription {
  text: string;
  durationSeconds?: number;
  language?: string;
}

export type Transcriber = (audio: File) => Promise<Transcription>;
export type Summarizer = (transcript: string) => Promise<string>;

export interface AppDeps {
  transcribe: Transcriber;
  summarize: Summarizer;
  /** Shared secret expected as `Authorization: Bearer <apiToken>`. */
  apiToken: string;
  /** Maximum accepted audio file size in bytes. */
  maxUploadBytes: number;
}

/** Audio formats accepted by Groq Whisper (`.opus` is Ogg Opus, sent as `.ogg`). */
export const ALLOWED_EXTENSIONS = [
  "flac", "m4a", "mp3", "mp4", "mpeg", "mpga", "oga", "ogg", "opus", "wav", "webm",
] as const;

/** Extra bytes allowed on the raw request for multipart boundaries and headers. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function isAuthorized(header: string | undefined, expected: Buffer): boolean {
  const match = header?.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) return false;
  return timingSafeEqual(digest(match[1].trim()), expected);
}

function isSupportedAudio(file: File): boolean {
  const name = file.name.toLowerCase();
  const dot = name.lastIndexOf(".");
  if (dot === -1) return file.type.startsWith("audio/");
  return (ALLOWED_EXTENSIONS as readonly string[]).includes(name.slice(dot + 1));
}

export function createApp(deps: AppDeps): Hono {
  const apiToken = deps.apiToken.trim();
  if (!apiToken) throw new Error("API token is required");
  const expectedToken = digest(apiToken);
  const tooLarge = (c: Context) =>
    c.json({ error: `Audio file too large. Maximum is ${deps.maxUploadBytes} bytes` }, 413);

  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.post(
    "/summarize",
    async (c, next) => {
      if (!isAuthorized(c.req.header("Authorization"), expectedToken)) {
        return c.json({ error: "Unauthorized" }, 401);
      }
      await next();
    },
    bodyLimit({ maxSize: deps.maxUploadBytes + MULTIPART_OVERHEAD_BYTES, onError: tooLarge }),
    async (c) => {
      let audio: unknown;
      try {
        audio = (await c.req.parseBody())["audio"];
      } catch {
        return c.json({ error: "Expected a multipart/form-data body" }, 400);
      }

      if (!(audio instanceof File)) {
        return c.json({ error: 'Missing "audio" file field' }, 400);
      }
      if (audio.size === 0) return c.json({ error: "Audio file is empty" }, 400);
      if (audio.size > deps.maxUploadBytes) return tooLarge(c);
      if (!isSupportedAudio(audio)) {
        return c.json(
          { error: `Unsupported audio format. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}` },
          415,
        );
      }

      let transcription: Transcription;
      try {
        transcription = await deps.transcribe(audio);
        if (typeof transcription?.text !== "string") {
          throw new Error("Transcriber returned no text");
        }
      } catch (err) {
        console.error("Transcription failed:", err);
        return c.json({ error: "Transcription failed" }, 502);
      }

      const transcript = transcription.text.trim();
      if (!transcript) return c.json({ error: "No speech detected in the audio" }, 422);

      let summary: string;
      try {
        summary = (await deps.summarize(transcript)).trim();
        if (!summary) throw new Error("Summarizer returned an empty summary");
      } catch (err) {
        console.error("Summarization failed:", err);
        return c.json({ error: "Summarization failed" }, 502);
      }

      return c.json({
        summary,
        transcript,
        durationSeconds: transcription.durationSeconds,
        language: transcription.language,
      });
    },
  );

  return app;
}
