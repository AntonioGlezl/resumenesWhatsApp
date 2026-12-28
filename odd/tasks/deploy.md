# Feature: deploy (phase 2 of the roadmap)

Deploy the phase 1 backend to Render (free plan) from `develop`, with a public HTTPS URL the iOS Shortcut can call.
Branch: `feat/deploy` (from `develop`, merged back into `develop`). `master` must stay untouched.

## Specs

- S1 — User: "vamos a desplegarlo". Platform choice: "Render (gratis)" — free plan; it sleeps after 15 min idle (~50 s cold start), mitigated with a periodic ping (UptimeRobot / cron-job.org, free).
- S2 — Deploy branch: "develop (recomendado)" — "Fusiono feat/backend-summarize en develop y Render despliega develop; master sigue intacta."
- S3 — Repository: "Lo creo yo ahora" — the user creates an empty private GitHub repo and gives the URL; the agent configures the remote and pushes only when the user says so.
- S4 — Secrets: `GROQ_API_KEY` and `API_TOKEN` are set in the Render dashboard (never committed). User already rotated both: "ya cambie antes la api de groq y ahora la api_token generada por mi".

## Tasks

- [x] T1 — Render Blueprint `render.yaml` (web, node, free, frankfurt, branch develop, `npm ci --include=dev && npm run build`, `npm start`, healthCheckPath `/health`, envVars `GROQ_API_KEY`/`API_TOKEN` with `sync: false`), `.node-version` = `24`, README "Deploy to Render" section (steps + keep-alive ping + PowerShell `curl.exe` example) — S1, S2, S4 — worker — Risk: item 5 (deploy config) — commit: this commit (structural readback; tsc, 62/62 vitest, build OK)
- [x] T2 — Add GitHub remote, push `develop` (user-authorized) — S3 — inline — pushed 70ff4e5 then 5ecb26d (merge of feat/deploy, native review review-a7730d9866297810 approved, 2 minor suggestions)
- [x] T3 — Render setup by the user (New → Blueprint), then live check `GET /health` and `POST /summarize` against the public URL — S1, S4 — inline — blocked on the user

## Log

- L1 — User: "listo ya cambie antes la api de groq y ahora la api_token generada por mi. vamos a desplegarlo"
- L2 — Decisions: Render free; repo created by the user; deploy from `develop`. `feat/backend-summarize` merged into `develop` (70ff4e5).
- L3 — Render facts (render.com/docs/blueprint-spec, /docs/node-version): `runtime: node`, `plan: free`, `autoDeployTrigger: commit` (default), `sync: false` prompts once at Blueprint creation, region `frankfurt` available; Node version precedence NODE_VERSION env > `.node-version` > `.nvmrc` > engines (unbounded engines range resolves to latest). Render web services inject `PORT` (default 10000); the server already reads `PORT` and binds all interfaces.
- L4 — User: "listo, lo he hecho con blueprint". Live at https://resumenes-whatsapp.onrender.com: `GET /health` 200 (16.5 s first hit = cold start, then 0.24 s); `POST /summarize` without token / wrong token → 401. Pending: user-side `POST /summarize` with the real token (agent must not receive the token).
- L5 — User confirmed live `POST /summarize` with curl.exe ("funciona") and the iOS Shortcut end to end from WhatsApp ("funciona perfectamente"). Guide: docs/ios-shortcut.md (feat/ios-shortcut).
