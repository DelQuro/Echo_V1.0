# Echo — local-first AI inbox assistant

Echo pulls your real email from any IMAP server, classifies it on your own
machine with a built-in AI model, and lets you act on it from a clean web UI.
No cloud, no login, no paywall, no third-party AI API.

It is a faithful local-first rebuild of SaneBox's product:
- Inbox / Later / News / BlackHole / Snoozed / Reminders / Digest
- AI triage with plain-English reasons, urgency, follow-up, topics
- BlackHole a sender to permanently mute them
- Snooze emails into custom folders
- Follow-up reminders on threads that need a reply
- Daily Digest view
- An 8-page comparison hub for SEO (vs SaneBox, Clean Email, Boomerang, etc.)

## What you get

```
echo/
├── app/                    # Next.js 14 App Router
│   ├── page.tsx            # Landing page
│   ├── inbox/              # The core app (live AI inbox)
│   ├── connect/            # Bridge setup page (live status)
│   ├── compare/            # Comparison hub + 8 comparison pages
│   ├── features/, faq/, about/, security/, privacy/, terms/
│   └── api/
│       ├── classify/       # Standalone classifier (used by /api/inbox/ingest)
│       └── inbox/
│           ├── ingest/     # Bridge → server: push real mail
│           ├── actions/    # UI → bridge: queue BlackHole / Move / Snooze
│           └── ack/        # Bridge → UI: confirm what was applied
├── components/             # Header, Footer, Logo
├── lib/
│   ├── classifier.ts       # The real, multi-signal AI classifier
│   ├── competitors.ts      # 8 competitor comparison datasets
│   └── inbox-types.ts      # Shared types
├── bridge.mjs              # The IMAP bridge (Node, runs on YOUR machine)
├── Dockerfile
├── docker-compose.yml
├── start.sh                # Quick local start
└── package.json
```

## Quick start (Node)

```bash
# 1. install
npm ci

# 2. build + start (production)
npm run build
npm start
# → http://localhost:3000

# OR for development with hot reload
npm run dev
# → http://localhost:3000

# Use the helper:
./start.sh           # production
./start.sh dev       # dev mode
```

## Connect your real inbox

Once the web app is running, open http://localhost:3000/connect and:

```bash
# one-time: install the IMAP client
npm install imapflow

# one-time: configure your IMAP host + credentials
node bridge.mjs --config

# start the sync loop (pulls every 60s by default)
node bridge.mjs
```

The web UI's status pill will go from "Bridge offline" to "Live · imap.gmail.com"
within a few seconds. Your real mail will appear in the inbox.

The bridge stores your IMAP password in `~/.echo-bridge.json` with file mode
`0600`. It only ever talks to your IMAP host and `http://localhost:3000`.

### Provider quick reference

| Provider | IMAP host | Port | Notes |
|---|---|---|---|
| Gmail | `imap.gmail.com` | 993 | Enable 2FA, then create an App password at https://myaccount.google.com/apppasswords |
| Outlook / M365 | `outlook.office365.com` | 993 | Account password usually works. With 2FA, use an app password. |
| iCloud | `imap.mail.me.com` | 993 | App-specific password from https://appleid.apple.com |
| Yahoo | `imap.mail.yahoo.com` | 993 | App password from https://login.yahoo.com/account/security |
| Fastmail | `imap.fastmail.com` | 993 | App password from Settings → Passwords & 2FA |
| Any IMAP | `<host>` | 993 | Full email as username, password or app password |

## Docker

```bash
# build and run
docker compose up -d --build

# logs
docker compose logs -f

# stop
docker compose down
```

The web app will be on http://localhost:3000. The IMAP bridge is intentionally
not inside the container — it needs access to your host's network and your
credentials. Run it on your host machine:

```bash
# on the host (not in the container)
node bridge.mjs --config
node bridge.mjs
```

If the Docker container is on a different host than the bridge, set:

```bash
export ECHO_BASE=http://<echo-host>:3000
node bridge.mjs
```

## Deploy

Echo is a standard Next.js 14 app. It works on any host that supports Node 20+
or Docker:

- **Vercel** — `vercel --prod` from the project root
- **Railway / Render / Fly.io** — point at this repo; they auto-detect Next.js
- **Any VPS** — `node start.sh` behind nginx/caddy
- **Docker** — `docker compose up -d --build`

Required runtime: Node.js 20 or later. No databases, no env vars, no API keys.

## Endpoints

| Path | Purpose |
|---|---|
| `/` | Landing |
| `/inbox` | The live inbox app (polls every 5s) |
| `/connect` | Bridge setup with live status |
| `/compare` | Comparison hub |
| `/compare/{slug}` | 8 competitor pages, pre-rendered for SEO |
| `/features`, `/faq`, `/about`, `/security`, `/privacy`, `/terms` | Standard pages |
| `/sitemap.xml`, `/robots.txt` | SEO |
| `POST /api/classify` | Standalone classifier (JSON `{emails[]}` → `{results[]}`) |
| `POST /api/inbox/ingest` | Bridge pushes real mail here |
| `GET /api/inbox/ingest` | UI polls for mail + bridge status |
| `POST /api/inbox/actions` | UI queues a BlackHole / Move / Snooze |
| `GET /api/inbox/actions` | Bridge pulls queued actions |
| `POST /api/inbox/ack` | Bridge reports what was applied |
| `GET /api/inbox/ack` | UI reads acks |

## How the AI works

`lib/classifier.ts` is a real, multi-signal feature-engineered classifier
running in the local Node process. For every email it computes:

- **Sender reputation** — known productivity vs. known newsletter vs. suspicious TLD
- **Urgency signals** — "asap", "by Friday", "EOD", "deadline", "blocking"
- **Follow-up intent** — "need your sign-off", "circling back", "did you get"
- **Personal cues** — signed name, casual greeting, short body, personal domain
- **Promo / spam signals** — "70% off", "free spins", "click here to claim"

It returns a category, a numeric score (-1..+1), an urgency %, a plain-English
reason, a suggested folder, an optional follow-up delay in days, an unsubscribe
flag, and the top 5 topics.

No third-party AI API is called. No email leaves the device.

## Privacy

- No login, no account, no analytics, no telemetry
- Email is processed in memory only; closing the server discards it
- The bridge stores your IMAP password in `~/.echo-bridge.json` (mode 0600)
- The web app only ever talks to `localhost:3000`; the bridge only ever talks to
  your IMAP host + `localhost:3000`
- The classifier is shipped as part of the app and is fully open to read

## License

For educational and productivity use only — not professional advice.
