# NoteLock frontend

This folder is a standalone React and Vite project. Use Node.js 22.13+ and npm. Run commands from this directory.

```powershell
npm ci
npm run dev
```

Open [the web app](http://localhost:3000). The default API origin is `http://localhost:4000`. You can start the UI by itself. Opening or saving notes needs a compatible API.

## Configuration

Copy `.env.example` to `.env` only if you want to override the local API. Set `VITE_API_URL` to the backend origin, such as `https://api.example.com`. The app appends `/api/notes/` and the note name. Keep all passwords, database credentials and secret keys out of this folder. Vite embeds the URL in the bundle and the content security policy at build time.

The API must allow the exact website origin in its `FRONTEND_ORIGINS`. To change the listening address or port, set the shell environment variables `HOST` or `PORT` before starting the frontend. Use HTTPS outside localhost.

## Commands

| Command | Action |
|---|---|
| `npm run typecheck` | Check TypeScript |
| `npm test` | Check dependency boundaries, encryption, tab names and backups in isolation |
| `npm run test:api` | Create, retrieve, update and delete a temporary encrypted note through a running API |
| `npm run build` | Check types and generate `dist` |
| `npm start` | Serve a previously built `dist` with fallback for direct note links |

The integration test reads `TEST_API_URL` and `TEST_FRONTEND_ORIGIN` from the shell, defaulting to the two local origins above. Use a test database for automated runs.

## Structure and deployment

The entry point `src/main.tsx` supplies the HTTP, Web Crypto and file adapters to `src/application/notepad.ts`. The UI in `src/presentation` consumes the resulting operations through React context. The domain in `src/domain` holds note and tab rules. Tab titles and text are encrypted together.

For a static host, publish `dist` and send direct note paths to `index.html`. The included `vercel.json` sets up [Vite deep links](https://vercel.com/docs/frameworks/frontend/vite#using-vite-to-make-spas). Set this folder as the project root. For Docker, build with `docker build --build-arg VITE_API_URL=https://api.example.com -t notelock-frontend .` and expose port 3000. Rebuild whenever the API origin changes.
