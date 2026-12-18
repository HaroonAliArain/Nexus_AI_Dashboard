# Firebase setup for local Nexus AI

## Why login fails on localhost

The old AI Studio Firebase project (`stunning-maxim-493311-q4`) authorizes hosted domains only (AI Studio / Vercel). It does **not** include `localhost`, so Google popup sign-in returns:

`auth/unauthorized-domain`

## Option A — Quick fix on the existing project (if you own it)

1. Open [Firebase Console](https://console.firebase.google.com/) → project `stunning-maxim-493311-q4`
2. **Authentication** → **Settings** → **Authorized domains**
3. Add `localhost`
4. **Authentication** → **Sign-in method** → enable **Google**
5. Restart `npm run dev` and open http://localhost:3000/

## Option B — New Firebase project (recommended for local + GitHub)

### 1. Create the project

1. [Firebase Console](https://console.firebase.google.com/) → Add project
2. Disable Google Analytics if you do not need it
3. Create project

### 2. Enable Google Auth

1. **Build** → **Authentication** → **Get started**
2. **Sign-in method** → **Google** → Enable → save
3. **Settings** → **Authorized domains** → confirm `localhost` is listed (Firebase adds it by default on new projects)

### 3. Create Firestore (required after login)

Without this step the dashboard opens but counts fail with:
`The database (default) does not exist for project …`

1. Open https://console.firebase.google.com/project/ai-pair-login/firestore  
   (or **Build** → **Firestore Database** → **Create database**)
2. Choose **Start in production mode** (or test mode for quick local try)
3. Pick any region → **Enable**
4. Use the **default** database id `(default)` — leave `FIREBASE_FIRESTORE_DATABASE_ID` empty in `.env`
5. **Rules** tab → paste contents of `firestore.rules` from this repo → **Publish**

### 4. Register a Web app

1. Project settings → **Your apps** → Web (`</>`)
2. Nickname: `Nexus AI Local`
3. Copy the `firebaseConfig` values

### 5. Put config in `.env` only

```env
FIREBASE_API_KEY=...
FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
FIREBASE_MESSAGING_SENDER_ID=...
FIREBASE_APP_ID=1:...:web:...
FIREBASE_MEASUREMENT_ID=
FIREBASE_FIRESTORE_DATABASE_ID=
```

Leave `FIREBASE_FIRESTORE_DATABASE_ID` empty for the default database. Do not duplicate this into `.env.local`.

### 6. Restart the app

```powershell
npm run dev
```

Open http://localhost:3000/ and sign in with Google.

## How the app loads Firebase now

1. Required `FIREBASE_*` values must be set in **`.env`** (preferred and required for real use).
2. `firebase-applet-config.json` is an empty placeholder only — do not put secrets there.

Vite exposes `FIREBASE_*` to the browser via `import.meta.env` (same file as `GEMINI_API_KEY`).

## After GitHub deploy

Add your production domain (for example `your-app.vercel.app`) under Firebase **Authorized domains**, and set the same `FIREBASE_*` values in the host’s environment variables.
