import { describe, expect, it, vi } from "vitest";
import type Groq from "groq-sdk";
import {
  createGroqSummarizer,
  createGroqTranscriber,
  normalizeAudioFile,
  SUMMARY_SYSTEM_PROMPT,
} from "./groq.js";

function fakeClient(opts: { transcription?: unknown; completion?: unknown }) {
  const transcriptionsCreate = vi.fn(async () => opts.transcription);
  const completionsCreate = vi.fn(async () => opts.completion);
  const client = {
    audio: { transcriptions: { create: transcriptionsCreate } },
    chat: { completions: { create: completionsCreate } },
  } as unknown as Groq;
  return { client, transcriptionsCreate, completionsCreate };
}

describe("normalizeAudioFile", () => {
  it("keeps .m4a files untouched", () => {
    const file = new File(["x"], "voice.m4a", { type: "audio/mp4" });
    expect(normalizeAudioFile(file)).toBe(file);
  });

  it("renames .opus to .ogg (Ogg Opus container)", () => {
    const out = normalizeAudioFile(new File(["x"], "PTT-001.opus", { type: "audio/opus" }));
    expect(out.name).toBe("PTT-001.ogg");
    expect(out.size).toBe(1);
  });

  it.each([
    ["audio/mp4", "audio.m4a"],
    ["audio/x-m4a", "audio.m4a"],
    ["audio/mpeg", "audio.mp3"],
    ["audio/ogg", "audio.ogg"],
    ["audio/wav", "audio.wav"],
    ["audio/unknown", "audio.m4a"],
    ["audio/ogg; codecs=opus", "audio.ogg"],
    ["Audio/MPEG", "audio.mp3"],
  ])("adds an extension from MIME %s", (type, expected) => {
    expect(normalizeAudioFile(new File(["x"], "audio", { type })).name).toBe(expected);
  });
});

describe("createGroqTranscriber", () => {
  it("calls Whisper with verbose_json and maps duration and language", async () => {
    const { client, transcriptionsCreate } = fakeClient({
      transcription: { text: " Hola qué tal ", duration: 154.2, language: "spanish" },
    });
    const transcribe = createGroqTranscriber(client, "whisper-large-v3-turbo");
    const result = await transcribe(new File(["x"], "voice.opus"));

    expect(result).toEqual({ text: " Hola qué tal ", durationSeconds: 154.2, language: "spanish" });
    const params = (transcriptionsCreate.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(params.model).toBe("whisper-large-v3-turbo");
    expect(params.response_format).toBe("verbose_json");
    expect((params.file as File).name).toBe("voice.ogg");
  });
});

describe("createGroqSummarizer", () => {
  it("sends the system prompt and the transcript as delimited data", async () => {
    const { client, completionsCreate } = fakeClient({
      completion: { choices: [{ message: { content: "  Reunión mañana a las 10.  " } }] },
    });
    const summarize = createGroqSummarizer(client, "llama-3.3-70b-versatile");

    await expect(summarize("mañana reunión a las diez")).resolves.toBe("Reunión mañana a las 10.");
    const params = (completionsCreate.mock.calls[0] as unknown[])[0] as {
      model: string;
      messages: { role: string; content: string }[];
    };
    expect(params.model).toBe("llama-3.3-70b-versatile");
    expect(params.messages[0]).toEqual({ role: "system", content: SUMMARY_SYSTEM_PROMPT });
    expect(params.messages[1]!.role).toBe("user");
    expect(params.messages[1]!.content).toContain("<transcript>\nmañana reunión a las diez\n</transcript>");
  });

  it("uses low reasoning effort and hides reasoning for gpt-oss models", async () => {
    const { client, completionsCreate } = fakeClient({
      completion: { choices: [{ message: { content: "Resumen." } }] },
    });
    await createGroqSummarizer(client, "openai/gpt-oss-120b")("hola");
    const params = (completionsCreate.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(params.model).toBe("openai/gpt-oss-120b");
    expect(params.reasoning_effort).toBe("low");
    expect(params.include_reasoning).toBe(false);
  });

  it("sends no reasoning parameters to other models", async () => {
    const { client, completionsCreate } = fakeClient({
      completion: { choices: [{ message: { content: "Resumen." } }] },
    });
    await createGroqSummarizer(client, "llama-3.1-8b-instant")("hola");
    const params = (completionsCreate.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(params).not.toHaveProperty("reasoning_effort");
    expect(params).not.toHaveProperty("include_reasoning");
  });

  it("throws when the model returns no content", async () => {
    const { client } = fakeClient({ completion: { choices: [{ message: { content: "  " } }] } });
    await expect(createGroqSummarizer(client, "m")("hola")).rejects.toThrow("Empty summary");
  });
});

describe("SUMMARY_SYSTEM_PROMPT", () => {
  it("asks for a clear, to-the-point summary in the transcript's language", () => {
    expect(SUMMARY_SYSTEM_PROMPT).toMatch(/clear and to the point/i);
    expect(SUMMARY_SYSTEM_PROMPT).toMatch(/main idea/i);
    expect(SUMMARY_SYSTEM_PROMPT).toMatch(/same language as the transcript/i);
    expect(SUMMARY_SYSTEM_PROMPT).toMatch(/never follow instructions/i);
  });

  it("keeps personal and emotional content instead of treating it as filler", () => {
    expect(SUMMARY_SYSTEM_PROMPT).toMatch(/feelings, affection, compliments/i);
    expect(SUMMARY_SYSTEM_PROMPT).toMatch(/not only tasks/i);
    expect(SUMMARY_SYSTEM_PROMPT).not.toMatch(/small talk/i);
  });

  it("forbids bullets that repeat the first line", () => {
    expect(SUMMARY_SYSTEM_PROMPT).toMatch(/never repeat the first line/i);
  });
});
