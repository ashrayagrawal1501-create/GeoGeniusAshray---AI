# GeoGenius AI

GeoGenius AI is a web-based AI assistant powered by Google's Gemini API and Tavily web search.

## Project structure

```text
geogenius-ai/
├── public/
│   ├── index.html
│   ├── style.css
│   └── app.js
├── server.js
├── package.json
├── .gitignore
└── README.md
```

## Render environment variables

Set these in Render → your service → Environment:

- `GOOGLE_API_KEY` — your Google AI Studio API key
- `TAVILY_API_KEY` — your Tavily API key
- `GEMINI_MODEL` — `gemini-3.8-flash`
- `BACKUP_MODEL` — `gemini-3.5-flash-lite`

Never commit API keys or your `.env` file to GitHub.

## Google sign-in setup (Firebase)

Google sign-in is optional until Firebase is configured.

1. Open Firebase Console and create a Firebase project.
2. Add a Web App to the project.
3. In Authentication → Sign-in method, enable Google.
4. In Authentication → Settings → Authorized domains, add your Render hostname (for example `geogenius-uolb.onrender.com`).
5. Copy the Firebase web app config into the `firebaseConfig` object near the top of `public/app.js`.
6. Commit and deploy.

The app uses Firebase Authentication's Google popup. It does not collect Google passwords.

## Deploy

Render settings:

- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`

The app stores chat history in the current browser's local storage, separated by Firebase user ID when signed in. It does not yet sync history between devices.
