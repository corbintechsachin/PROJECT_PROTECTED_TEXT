# NoteLock backend

This folder is a standalone Express and MongoDB API. Use Node.js 22.13+, npm and a reachable MongoDB instance. Run these commands from this directory.

```powershell
npm ci
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

Configure `.env` or inject the variables through the hosting environment. Start the API with `npm run dev`, then check [readiness](http://localhost:4000/health). The API can run without a browser or frontend.

| Setting | Purpose | Local default |
|---|---|---|
| `MONGO_URI` | Required server-only connection string | Local MongoDB in `.env.example` |
| `MONGO_DB` | Database holding the `notes` collection | `notelock` |
| `FRONTEND_ORIGINS` | Exact allowed browser origins, comma separated | `http://localhost:3000,http://127.0.0.1:3000` |
| `HOST` | Bind address | `127.0.0.1` |
| `PORT` | HTTP port | `4000` |
| `TRUST_PROXY_HOPS` | Trusted proxies on a known fixed path | `0` |

Keep `.env` private and restart after changes. For hosted Node or Docker use `HOST=0.0.0.0` as needed. Use HTTPS and configure exact production website origins. Keep URL paths, bearer credentials and request bodies out of logs.

## Commands

| Command | Action |
|---|---|
| `npm run typecheck` | Check the API, serverless entry point and tests |
| `npm test` | Test layer boundaries, HTTP validation, allowed origins, write conflicts and permissions with an in-memory repository |
| `npm run test:mongo` | Run a temporary note lifecycle using the configured MongoDB database |
| `npm run build` | Compile the Node service into `dist` |
| `npm start` | Start the compiled API |

## Routes

- `GET /health` and `GET /api/_health` check database readiness.
- `GET /api/notes/:name` returns an encrypted note or a 404 for an available name.
- `POST /api/notes/:name` claims a new name with a versioned encrypted payload.
- `PUT` and `DELETE` on the same path require the previous bearer token and `X-Note-Revision`. Successful writes return 204. Conflicts return 409.

The payload contract lives in `src/domain/note.ts`. `src/application/notes.ts` works with the repository interface in `src/domain`. `src/bootstrap.ts` connects Express in `src/presentation` to the use cases and MongoDB in `src/infrastructure`. Node starts through `src/index.ts`.

For Docker, build with `docker build -t notelock-backend .`. Pass the environment at runtime and publish port 4000. For Vercel, use this directory as a separate project root. The [Node function](https://vercel.com/docs/functions/runtimes/node-js) under `api` reuses the same API and database connection across warm requests. Only `public` is configured for static files.
