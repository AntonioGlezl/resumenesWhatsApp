import { existsSync } from "node:fs";
import { serve } from "@hono/node-server";
import Groq from "groq-sdk";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createGroqSummarizer, createGroqTranscriber } from "./groq.js";

if (existsSync(".env")) process.loadEnvFile(".env");

let config;
try {
  config = loadConfig(process.env);
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}

const groq = new Groq({ apiKey: config.groqApiKey });
const app = createApp({
  transcribe: createGroqTranscriber(groq, config.transcriptionModel),
  summarize: createGroqSummarizer(groq, config.summaryModel),
  apiToken: config.apiToken,
  maxUploadBytes: config.maxUploadBytes,
});

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`resumenes-whatsapp listening on http://localhost:${info.port}`);
});
