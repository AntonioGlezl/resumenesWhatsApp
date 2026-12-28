import { describe, expect, it, vi } from "vitest";
import { createApp, type AppDeps, type Summarizer, type Transcriber } from "./app.js";

const TOKEN = "test-token";

function makeDeps(overrides: Partial<AppDeps> = {}) {
  const transcribe = vi.fn<Transcriber>(async () => ({
    text: "Hola, te cuento que mañana a las diez es la reunión.",
    durationSeconds: 154.2,
    language: "spanish",
  }));
  const summarize = vi.fn<Summarizer>(async () => "Reunión mañana a las 10.");
  const deps: AppDeps = {
    transcribe,
    summarize,
    apiToken: TOKEN,
    maxUploadBytes: 1000,
    ...overrides,
  };
  return { deps, transcribe, summarize };
}

function audioForm(name = "voice.m4a", bytes = 100, type = "audio/mp4") {
  const form = new FormData();
  form.append("audio", new File([new Uint8Array(bytes)], name, { type }));
  return form;
}

function post(app: ReturnType<typeof createApp>, body: FormData, token: string | null = TOKEN) {
  const headers: Record<string, string> = {};
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return app.request("/summarize", { method: "POST", body, headers });
}

describe("createApp", () => {
  it("refuses to build without an API token", () => {
    const { deps } = makeDeps({ apiToken: "" });
    expect(() => createApp(deps)).toThrow("API token is required");
  });

  it("refuses to build with a whitespace-only API token", () => {
    const { deps } = makeDeps({ apiToken: "   " });
    expect(() => createApp(deps)).toThrow("API token is required");
  });
});

describe("GET /health", () => {
  it("responds ok without authentication", async () => {
    const res = await createApp(makeDeps().deps).request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
});

describe("POST /summarize", () => {
  it("summarizes an .m4a voice note", async () => {
    const { deps, transcribe, summarize } = makeDeps();
    const res = await post(createApp(deps), audioForm("voice.m4a"));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      summary: "Reunión mañana a las 10.",
      transcript: "Hola, te cuento que mañana a las diez es la reunión.",
      durationSeconds: 154.2,
      language: "spanish",
    });
    expect(transcribe).toHaveBeenCalledOnce();
    const file = transcribe.mock.calls[0]![0];
    expect(file.name).toBe("voice.m4a");
    expect(file.size).toBe(100);
    expect(summarize).toHaveBeenCalledWith("Hola, te cuento que mañana a las diez es la reunión.");
  });

  it.each(["voice.opus", "voice.ogg", "voice.mp3", "voice.wav", "VOICE.M4A"])(
    "accepts %s",
    async (name) => {
      const { deps } = makeDeps();
      const res = await post(createApp(deps), audioForm(name, 100, "application/octet-stream"));
      expect(res.status).toBe(200);
    },
  );

  it("accepts a file without extension when its MIME type is audio", async () => {
    const { deps } = makeDeps();
    const res = await post(createApp(deps), audioForm("audio", 100, "audio/mp4"));
    expect(res.status).toBe(200);
  });

  it.each([
    ["no Authorization header", null],
    ["a wrong token", "wrong-token"],
    ["an empty token", ""],
  ])("rejects %s with 401", async (_label, token) => {
    const { deps, transcribe, summarize } = makeDeps();
    const res = await post(createApp(deps), audioForm(), token);

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
    expect(transcribe).not.toHaveBeenCalled();
    expect(summarize).not.toHaveBeenCalled();
  });

  it("accepts a lowercase bearer scheme", async () => {
    const { deps } = makeDeps();
    const res = await createApp(deps).request("/summarize", {
      method: "POST",
      body: audioForm(),
      headers: { Authorization: `bearer ${TOKEN}` },
    });
    expect(res.status).toBe(200);
  });

  it.each([`${TOKEN}x`, TOKEN.slice(0, -1), `${TOKEN} extra`, TOKEN.toUpperCase()])(
    "rejects near-miss token %s with 401",
    async (token) => {
      const { deps, transcribe } = makeDeps();
      const res = await post(createApp(deps), audioForm(), token);
      expect(res.status).toBe(401);
      expect(transcribe).not.toHaveBeenCalled();
    },
  );

  it("checks auth before the body size limit", async () => {
    const { deps, transcribe } = makeDeps();
    const res = await post(createApp(deps), audioForm("voice.m4a", 500_000), "wrong");
    expect(res.status).toBe(401);
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("rejects a streamed body without Content-Length over the limit with 413", async () => {
    const { deps, transcribe } = makeDeps();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(200_000));
        controller.close();
      },
    });
    const res = await createApp(deps).request("/summarize", {
      method: "POST",
      body: stream,
      duplex: "half",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "multipart/form-data; boundary=x",
      },
    } as RequestInit);
    expect(res.status).toBe(413);
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("rejects a JSON body with 400", async () => {
    const { deps, transcribe } = makeDeps();
    const res = await createApp(deps).request("/summarize", {
      method: "POST",
      body: JSON.stringify({ audio: "x" }),
      headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Missing "audio" file field' });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("rejects a malformed multipart body with 400", async () => {
    const { deps, transcribe } = makeDeps();
    const res = await createApp(deps).request("/summarize", {
      method: "POST",
      body: "not really multipart",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "multipart/form-data; boundary=x",
      },
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Expected a multipart/form-data body" });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("rejects audio sent as a text field with 400", async () => {
    const { deps } = makeDeps();
    const form = new FormData();
    form.append("audio", "hello");
    const res = await post(createApp(deps), form);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Missing "audio" file field' });
  });

  it.each([
    ["voice.", "audio/mp4"],
    ["voice.exe", "audio/mp4"],
    ["audio", "application/octet-stream"],
  ])("rejects %s sent as %s with 415", async (name, type) => {
    const { deps, transcribe } = makeDeps();
    const res = await post(createApp(deps), audioForm(name, 100, type));
    expect(res.status).toBe(415);
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("rejects a request without the audio field with 400", async () => {
    const { deps, transcribe } = makeDeps();
    const form = new FormData();
    form.append("other", "value");
    const res = await post(createApp(deps), form);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Missing "audio" file field' });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("rejects an empty audio file with 400", async () => {
    const { deps, transcribe } = makeDeps();
    const res = await post(createApp(deps), audioForm("voice.m4a", 0));

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Audio file is empty" });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("rejects an unsupported format with 415", async () => {
    const { deps, transcribe } = makeDeps();
    const res = await post(createApp(deps), audioForm("notes.txt", 100, "text/plain"));

    expect(res.status).toBe(415);
    expect(await res.json()).toEqual({
      error: "Unsupported audio format. Allowed: flac, m4a, mp3, mp4, mpeg, mpga, oga, ogg, opus, wav, webm",
    });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("accepts a file exactly at the size limit", async () => {
    const { deps } = makeDeps();
    const res = await post(createApp(deps), audioForm("voice.m4a", 1000));
    expect(res.status).toBe(200);
  });

  it("rejects a file over the size limit with 413", async () => {
    const { deps, transcribe } = makeDeps();
    const res = await post(createApp(deps), audioForm("voice.m4a", 1001));

    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "Audio file too large. Maximum is 1000 bytes" });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("rejects a request body far over the limit with 413 before parsing", async () => {
    const { deps, transcribe } = makeDeps();
    const res = await post(createApp(deps), audioForm("voice.m4a", 200_000));

    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "Audio file too large. Maximum is 1000 bytes" });
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("returns 422 when no speech is detected", async () => {
    const { deps, summarize } = makeDeps({
      transcribe: vi.fn(async () => ({ text: "   " })),
    });
    const res = await post(createApp(deps), audioForm());

    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "No speech detected in the audio" });
    expect(summarize).not.toHaveBeenCalled();
  });

  it("returns 502 when transcription fails", async () => {
    const { deps, summarize } = makeDeps({
      transcribe: vi.fn(async () => {
        throw new Error("groq down");
      }),
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(createApp(deps), audioForm());

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Transcription failed" });
    expect(summarize).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("returns 502 when summarization fails", async () => {
    const { deps } = makeDeps({
      summarize: vi.fn(async () => {
        throw new Error("groq down");
      }),
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(createApp(deps), audioForm());

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Summarization failed" });
    errorSpy.mockRestore();
  });

  it("returns 502 when the summary is empty", async () => {
    const { deps } = makeDeps({ summarize: vi.fn<Summarizer>(async () => "  ") });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(createApp(deps), audioForm());

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Summarization failed" });
    errorSpy.mockRestore();
  });

  it("returns 502 when the transcriber returns no text", async () => {
    const { deps, summarize } = makeDeps({
      transcribe: vi.fn(async () => ({}) as unknown as { text: string }),
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(createApp(deps), audioForm());

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Transcription failed" });
    expect(summarize).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
