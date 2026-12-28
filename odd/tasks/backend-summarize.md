# Feature: backend-summarize (phase 1)

Node + TypeScript backend that receives a WhatsApp voice note, transcribes it with Groq Whisper and returns a short, to-the-point summary.
Branch: `feat/backend-summarize` (from `develop`). Delivery strategy: `ask-on-risk`. Forecast: ~450 authored changed lines.

## Specs

- S1 — Summary quality: "te da el resumen claro y al grano sobre lo que va"; "quieres saber la idea principal del mismo".
- S2 — Input format: "creo que comparte el audio whatsapp en .M4A". `.m4a` must be accepted (other Groq-supported audio formats too).
- S3 — Audio length: "un audio muy largo de por ejemplo 1-2-3 mins o mas".
- S4 — Approved phase 1 scope (user: "empieza la fase 1"): "endpoint `POST /summarize` que recibe el audio, lo transcribe con Whisper `large-v3-turbo` y lo resume con un LLM de Groq usando un prompt \"claro y al grano\". Incluye validación de tamaño y formato, tests y un token secreto en una cabecera para que nadie más gaste tu cuota de Groq."
- S5 — Provider and stack: Groq ("Groq (recomendado)"); TypeScript ("mi preferencia es lo que mas rapido vaya, quiza ts?").

## Tasks

- [x] T1 — Scaffold (package.json, tsconfig, vitest, .gitignore) — S5 — inline — commit: 90f9dc6 (`.env.example` blocked by safety policy; env vars documented in README instead)
- [x] T2 — `POST /summarize` + `GET /health`: token auth, multipart validation (missing/size/format), error mapping, tests — S2, S3, S4 — inline — Risk: item 2 (auth guard) — commit: f3055ea (RED: module missing; GREEN: 21/21 vitest, tsc clean)
- [x] T3 — Groq transcriber + summarizer adapters, prompt, config, server entry, README; folds T2 review advisories + verifier minors (case-insensitive Bearer, trimmed token, empty summary/no-text → 502, engines >=22.12, extra auth/size/body tests) — S1, S4, S5 — inline — Risk: item 2 (auth guard edits) — commit: f74b69e + advisory fix (see L6) (RED: modules missing + 4 app rules; GREEN: 56/56 vitest, tsc clean, build + server smoke)

## Log

- L1 — User original request: "vamos a crear un nuevo proyecto en este directorio, necesito que inicies un repo de git dejando la rama master sin tocar y usar otra rama que puedes elegir el nombre para feats por ejemplo. te cuento de que va el proyecto y me dices las posibles dificultades tecnicas: se basa en el problema de cuando alguien te envia un audio muy largo de por ejemplo 1-2-3 mins o mas y no quieres escucharlo, quieres saber la idea principal del mismo, entonces lo pasas por mi app y te da el resumen claro y al grano sobre lo que va. Tambien tengo la idea de que pueda pasarle varios mensajes de un grupo por ejemplo cuando tengo 100 mensajes sin leer para saber rapidamente lo ultimo que han estado hablando y no  perder el tiempo ni tener que hacer la tipica pregunta de que te hagan resumen de lo ultimo."
- L2 — Decisions: personal use first; iPhone; client = iOS Shortcut + TS backend; provider = Groq; groups deferred to phase 2.
- L3 — User: "empieza la fase 1, ya tengo la API, y creo que comparte el audio whatsapp en .M4A"
- L4 — T2 (master..f3055ea): native review lineage review-aa583ea9d66cae91 approved (risk+reliability), 4 advisories; independent verifier: S2/S3/S4 met, no blockers, 6 minors. Folded into T3.
- L6 — T3 (f3055ea..f74b69e): native review lineage review-231e35ef11c69949 approved (risk+resilience+reliability), 2 advisories (MIME params, PORT range) fixed test-first in the follow-up commit (60/60). Slice boundary: branch is ~890 authored lines over 3+1 commits (> ~400); delivery shape `ask-on-risk` decided when publishing.
- L7 — Live test: transcription OK, summary 502 `model_not_found` for `llama-3.3-70b-versatile` (Enterprise-only on Groq per console.groq.com/docs/models). Fix 951b87b: default `openai/gpt-oss-120b` with `reasoning_effort: low`, `include_reasoning: false` (62/62; assess not due). User's `.env` still overrides with the old model.
- L5 — Live Groq test PASSED after the user updated `.env`: 90 s `.m4a` (1.4 MB) → HTTP 200 in 1.27 s, Spanish transcript + one-sentence summary. Phase 1 closed.
