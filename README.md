# Nexus AI

Nexus AI is a simple web app where you can chat with AI, study images, turn text into speech, and run small writing tools — all in one calm workspace.

Sign in with Google or email. Your chats and usage stay under your account.

---

## What you can do

| Page | Feature |
| --- | --- |
| **Home** | Quick overview of your workspace and recent usage |
| **Chat** | Talk with Nexus AI, attach files, or use the mic. Rename, clear, or delete chats |
| **Vision** | Upload a photo and get a clear image analysis |
| **Speech** | Type a short script and download a spoken WAV file |
| **Tools** | Summarize text, generate code, or brainstorm ideas (each tool keeps its own draft) |
| **About** | Short FAQs about every module |

Extra polish already included:

- Copy button inside AI outputs
- Stop / cancel if a task is taking too long
- Leaving a page stops that page’s AI task
- In-app rename and delete dialogs on Chat (no browser popups)

---

## Tech used

- **Frontend:** React 19 + Vite 6 + Tailwind CSS
- **AI:** Google Gemini API (used inside Nexus AI)
- **Login & data:** Firebase Auth + Firestore
- **Local server (optional):** Express (`npm run dev`)

---

## Setup on your computer

**Need:** Node.js 20 or newer, and npm.

1. Open the project folder in a terminal.
2. Install packages:

```bash
npm install
```

3. Create your secret file:

```bash
cp .env.example .env
```

On Windows PowerShell you can use:

```powershell
Copy-Item .env.example .env
```

4. Fill in `.env` with your Gemini and Firebase values (see table below).
5. Start the app:

```bash
npm run dev
```

6. Open **http://localhost:3000/**

---

## Environment variables

Copy names from `.env.example`. **Do not put real keys in Git.**

| Variable | Needed? | What it is for |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Server-only key for AI chat, vision, speech, and tools (never exposed in the browser) |
| `FIREBASE_API_KEY` | Yes | Firebase web app |
| `FIREBASE_AUTH_DOMAIN` | Yes | Auth domain (e.g. `your-project.firebaseapp.com`) |
| `FIREBASE_PROJECT_ID` | Yes | Firebase project id |
| `FIREBASE_STORAGE_BUCKET` | Yes | Storage bucket |
| `FIREBASE_MESSAGING_SENDER_ID` | Yes | Messaging sender id |
| `FIREBASE_APP_ID` | Yes | Web app id |
| `FIREBASE_MEASUREMENT_ID` | No | Analytics |
| `FIREBASE_FIRESTORE_DATABASE_ID` | No | Leave empty for the default database |
| `PORT` | No | Local port (default `3000`) |
| `APP_URL` | No | Local URL (default `http://localhost:3000`) |

Secret files such as `.env` are listed in `.gitignore` so they are not uploaded by mistake.

---

## Firebase (one-time)

1. Create a Firebase project.
2. Enable **Google** (and Email/Password if you want) under Authentication.
3. Create a **Firestore** database and publish the rules from `firestore.rules`.
4. Add your web app and copy the config into `.env`.
5. Under Authentication → Settings → Authorized domains, keep `localhost` for local use.

More detail: [FIREBASE_SETUP.md](FIREBASE_SETUP.md).

---

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Run the app locally |
| `npm run build` | Build for production (`dist/`) |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | Check TypeScript |

---

## Host on Vercel

This project is a Vite app. Vercel can host the built site from the `dist` folder.

### Option A — Vercel website

1. Push this project to GitHub (make sure `.env` is **not** in the repo).
2. Go to [vercel.com](https://vercel.com) → **Add New Project** → import the repo.
3. Vercel should detect Vite. Confirm:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Open **Environment Variables** and add the same keys from `.env.example` (`GEMINI_API_KEY`, all `FIREBASE_*` you use).
5. Deploy.
6. In Firebase → Authentication → Authorized domains, add your Vercel domain (for example `your-app.vercel.app`).

### Option B — Vercel CLI

```bash
npm i -g vercel
vercel
```

Follow the prompts, then set the same environment variables in the Vercel project settings and redeploy.

The file `vercel.json` is set for a Vite frontend plus `/api` serverless routes.  
`GEMINI_API_KEY` stays on the server (`/api/ai/*`) so it is not shipped in browser JavaScript.

### If you see “API key was reported as leaked”

1. Create a **new** key in [Google AI Studio](https://aistudio.google.com/apikey) (the old one is blocked).
2. Put the new key in **Vercel → Project → Settings → Environment Variables** as `GEMINI_API_KEY` (and in local `.env`).
3. Redeploy the site.
4. Do **not** paste the key into frontend code or commit it to Git.

---

## Project layout (simple)

```
├── src/                 # App screens and helpers
├── public/              # Favicon and static images
├── server.ts            # Local Express + Vite (dev)
├── vercel.json          # Vercel hosting settings
├── .env.example         # Env names only (safe to commit)
├── .env                 # Your secrets (ignored by Git)
├── firestore.rules      # Firestore security rules
└── package.json
```

---

## Privacy & safety

- Never commit `.env` or service-account JSON files.
- Use Firebase rules so users only read their own data.
- For a public Vercel site, lock down API keys and authorized domains.
