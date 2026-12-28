import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

const base = { GROQ_API_KEY: "gsk_test", API_TOKEN: "secret" };

describe("loadConfig", () => {
  it("applies defaults", () => {
    expect(loadConfig(base)).toEqual({
      groqApiKey: "gsk_test",
      apiToken: "secret",
      port: 3000,
      maxUploadBytes: 25 * 1024 * 1024,
      transcriptionModel: "whisper-large-v3-turbo",
      summaryModel: "llama-3.3-70b-versatile",
    });
  });

  it("reads overrides", () => {
    const cfg = loadConfig({
      ...base,
      PORT: "8080",
      MAX_UPLOAD_MB: "10",
      TRANSCRIPTION_MODEL: "whisper-large-v3",
      SUMMARY_MODEL: "other-model",
    });
    expect(cfg.port).toBe(8080);
    expect(cfg.maxUploadBytes).toBe(10 * 1024 * 1024);
    expect(cfg.transcriptionModel).toBe("whisper-large-v3");
    expect(cfg.summaryModel).toBe("other-model");
  });

  it("lists every missing required variable", () => {
    expect(() => loadConfig({})).toThrow("Missing required environment variables: GROQ_API_KEY, API_TOKEN");
    expect(() => loadConfig({ GROQ_API_KEY: "x", API_TOKEN: "  " })).toThrow(
      "Missing required environment variables: API_TOKEN",
    );
  });

  it.each([
    ["PORT", "abc"],
    ["PORT", "0"],
    ["MAX_UPLOAD_MB", "-1"],
    ["MAX_UPLOAD_MB", "lots"],
  ])("rejects invalid %s=%s", (name, value) => {
    expect(() => loadConfig({ ...base, [name]: value })).toThrow(`${name} must be a positive number`);
  });

  it.each(["3000.5", "70000"])("rejects out-of-range PORT=%s", (value) => {
    expect(() => loadConfig({ ...base, PORT: value })).toThrow(
      "PORT must be an integer between 1 and 65535",
    );
  });
});
