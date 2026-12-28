# resumenes-whatsapp

Summarize long WhatsApp voice notes without listening to them. Share the audio, get the main idea in a few lines.

Phase 1 is the backend: an HTTP endpoint that transcribes the audio with Groq Whisper and summarizes it with a Groq LLM. The iOS Shortcut client comes in a later phase.

## Requirements

- Node.js 22.12 or newer
- A Groq API key: <https://console.groq.com/keys>

## Setup

```bash
npm install
```

Create a `.env` file in the project root (it is git-ignored):

```dotenv
GROQ_API_KEY=gsk_your_key
API_TOKEN=a_long_random_secret
```

Generate a strong `API_TOKEN` with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GROQ_API_KEY` | yes | | Groq API key. |
| `API_TOKEN` | yes | | Shared secret clients send as `Authorization: Bearer <API_TOKEN>`. Protects your Groq quota. |
| `PORT` | no | `3000` | HTTP port. |
| `MAX_UPLOAD_MB` | no | `25` | Maximum audio size in MB (Groq free tier accepts up to 25 MB per file). |
| `TRANSCRIPTION_MODEL` | no | `whisper-large-v3-turbo` | Groq speech-to-text model. |
| `SUMMARY_MODEL` | no | `openai/gpt-oss-120b` | Groq chat model used for the summary (`openai/gpt-oss-20b` is faster and cheaper). `llama-3.3-70b-versatile` is Enterprise-only and returns `model_not_found` on regular accounts. |

The server refuses to start if a required variable is missing.

## Run

```bash
npm run dev      # watch mode (tsx)
npm run build && npm start
npm test         # vitest
npm run typecheck
```

## Deploy to Render

The repo includes a Render Blueprint (`render.yaml`): a free web service in Frankfurt that deploys the `develop` branch on every commit. Node 24 is pinned in `.node-version`.

### Prerequisites

- The project in a GitHub repository with the `develop` branch pushed.
- A Render account connected to GitHub.

### Steps

1. In the Render dashboard, click **New → Blueprint**.
2. Pick the repository. Render reads `render.yaml`.
3. Enter `GROQ_API_KEY` and `API_TOKEN` when prompted. They are stored in Render only, never in the repo.
4. Wait for the first deploy to finish (build: `npm ci --include=dev && npm run build`, start: `npm start`, health check: `/health`).
5. The public URL is `https://<service>.onrender.com`.

### Test the deployment

In Windows PowerShell, `curl` is an alias of `Invoke-WebRequest`; use `curl.exe`:

```powershell
curl.exe https://<service>.onrender.com/health

curl.exe -X POST https://<service>.onrender.com/summarize `
  -H "Authorization: Bearer <API_TOKEN>" `
  -F "audio=@voice-note.m4a"
```

### Cold starts

The free plan sleeps after 15 minutes without traffic; the next request takes about 50 seconds. To keep it awake, create a free monitor (UptimeRobot or cron-job.org) that calls `GET https://<service>.onrender.com/health` every 10 minutes.

## API

### `GET /health`

No authentication. Returns `{"status":"ok"}`.

### `POST /summarize`

- Header: `Authorization: Bearer <API_TOKEN>`
- Body: `multipart/form-data` with the audio in the `audio` field.
- Formats: `flac`, `m4a`, `mp3`, `mp4`, `mpeg`, `mpga`, `oga`, `ogg`, `opus`, `wav`, `webm`. Files without extension are accepted when their MIME type is `audio/*`.

```bash
curl -X POST http://localhost:3000/summarize \
  -H "Authorization: Bearer $API_TOKEN" \
  -F "audio=@voice-note.m4a"
```

Response `200`:

```json
{
  "summary": "Main idea in one sentence.\n• Detail 1\n• Detail 2",
  "transcript": "Full transcription…",
  "durationSeconds": 154.2,
  "language": "spanish"
}
```

The summary is written in the language of the audio.

| Status | Error | Cause |
| --- | --- | --- |
| `400` | `Missing "audio" file field` / `Audio file is empty` / `Expected a multipart/form-data body` | Bad request body. |
| `401` | `Unauthorized` | Missing or wrong bearer token. |
| `413` | `Audio file too large. Maximum is <n> bytes` | Over `MAX_UPLOAD_MB`. |
| `415` | `Unsupported audio format. Allowed: …` | Not an accepted audio format. |
| `422` | `No speech detected in the audio` | Silent or empty audio. |
| `502` | `Transcription failed` / `Summarization failed` | Groq error or empty model output. |

## iOS client

The iPhone client is an iOS Shortcut that appears in the WhatsApp share sheet: see [docs/ios-shortcut.md](docs/ios-shortcut.md).

## Privacy

Audio is processed in memory and never stored. Transcripts are not logged. Audio and text are sent to Groq for processing.
