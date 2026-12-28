export interface Config {
  groqApiKey: string;
  apiToken: string;
  port: number;
  maxUploadBytes: number;
  transcriptionModel: string;
  summaryModel: string;
}

type Env = Record<string, string | undefined>;

function positiveNumber(env: Env, name: string, fallback: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} must be a positive number`);
  return value;
}

function port(env: Env): number {
  const value = positiveNumber(env, "PORT", 3000);
  if (!Number.isInteger(value) || value > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }
  return value;
}

export function loadConfig(env: Env): Config {
  const missing = ["GROQ_API_KEY", "API_TOKEN"].filter((name) => !env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
  return {
    groqApiKey: env.GROQ_API_KEY!.trim(),
    apiToken: env.API_TOKEN!.trim(),
    port: port(env),
    maxUploadBytes: Math.floor(positiveNumber(env, "MAX_UPLOAD_MB", 25) * 1024 * 1024),
    transcriptionModel: env.TRANSCRIPTION_MODEL?.trim() || "whisper-large-v3-turbo",
    summaryModel: env.SUMMARY_MODEL?.trim() || "llama-3.3-70b-versatile",
  };
}
