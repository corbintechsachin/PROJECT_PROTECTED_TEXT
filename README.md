# NoteLock

NoteLock is a private online notepad. It follows the custom-address, password and multi-tab workflow of [ProtectedText](https://www.protectedtext.com/) with independent branding and code. This app has its own database and file format. It cannot open notes hosted by another service.

## Open locally

With the app running, visit [localhost:3000](http://localhost:3000). Enter a name or generate a random one. Write in one or more tabs and choose **Save** or press **Ctrl+S** or **⌘S**. The first save sets the password and claims the address. Keep both the URL and password. There is no account or password reset.

Use the **pencil** on the selected tab to name it, or double-click the tab or press **F2**. Choose **Rename**, then **Save** the note. The title is independent of the text. Clear it to restore automatic naming. On phones, swipe the tab strip or use **All tabs** to switch, rename or remove tabs. The list shows each title in full.

The **Lock** button reloads the note behind a password prompt. **More options** includes password changes, text export, encrypted backups and permanent deletion. To restore a backup, start at a new blank address, choose **More options → Import encrypted backup**, enter the password used at export and save the restored tabs with a password. Plain text exports include custom titles and are readable by anyone with the file.

## Run the two apps

Use Node.js 22.13 or later and npm. Each folder has its own package, lockfile, configuration, tests and Dockerfile. Run the commands below in two terminals, starting in the repository root. Run `npm ci` on first setup or when dependencies change.

### Terminal 1 · Backend

```powershell
Set-Location backend
npm ci
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

Keep the existing `backend/.env` when upgrading. A new copy defaults to MongoDB on the local machine. Start MongoDB or set `MONGO_URI` to a private connection string for your database, then run the API.

```powershell
npm run dev
```

Check [API readiness](http://localhost:4000/health). A successful response confirms a database ping. The API exposes JSON at `/api` and has no homepage.

### Terminal 2 · Frontend

```powershell
Set-Location frontend
npm ci
npm run dev
```

Visit [NoteLock](http://localhost:3000). The homepage runs independently. Loading and saving notes require a reachable API. To use a different API, set `VITE_API_URL` in `frontend/.env` to its origin without `/api`. Set `FRONTEND_ORIGINS` in `backend/.env` to a comma-separated list of exact browser origins, including ports. Restart each changed service and rebuild any compiled frontend.

For a production build, run `npm run build` followed by `npm start` inside each folder. Stop the corresponding development process with **Ctrl+C** before reusing its port. The folder guides cover [frontend settings](frontend/README.md) and [backend settings](backend/README.md).

## Clean Architecture

| Layer in each app | Frontend | Backend |
|---|---|---|
| `src/domain` | Note format, names, tab titles and serialization | Encrypted note format, name validation and repository interface |
| `src/application` | Open, save, unlock, back up and restore notes through interfaces | Validate writes, check revisions and coordinate repository operations |
| `src/infrastructure` | HTTP, Web Crypto and file downloads | MongoDB connection and atomic writes |
| `src/presentation` | React screens, dialogs and styles | Express routes, cross-origin policy, rate limits and JSON errors |
| Startup | `src/main.tsx` injects adapters into React | `src/bootstrap.ts` wires the API for Node and Vercel |

The two applications communicate only over HTTP. Each has a local definition of the versioned note format in `src/domain/note.ts`. Keep these definitions compatible when changing the API. Tests in both packages enforce inward dependencies and prevent framework imports in domain and application logic.

### Verification

- Run `npm run typecheck` and `npm test` in each folder. These checks can run without MongoDB or the other application.
- Run `npm run test:mongo` in `backend` to exercise the configured database and concurrent writes.
- Run `npm run test:api` in `frontend` with the API running to test the full encrypted note lifecycle across the HTTP boundary. Both integration suites create temporary notes and delete them on success.

## Deployment

Use two separate services. Keep the existing public website address on the frontend so that saved note links keep working. Both services need HTTPS outside local development for browser [Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey) and encrypted transport.

| Vercel project | Root directory | Settings |
|---|---|---|
| Website | `frontend` | Set `VITE_API_URL` to the public API origin, e.g. `https://api.example.com`. Build with `npm run build` and serve `dist`. |
| API | `backend` | Set secret `MONGO_URI`, database name `MONGO_DB` and `FRONTEND_ORIGINS` to the website origin, e.g. `https://notes.example.com`. |

Use the project roots above when connecting the same repository twice. Each root includes its own `vercel.json`. The frontend uses the [Vite single-page app rewrite](https://vercel.com/docs/frameworks/frontend/vite#using-vite-to-make-spas) for direct links. The API has a [Node.js function](https://vercel.com/docs/functions/runtimes/node-js) in `backend/api` and limits [static output](https://vercel.com/docs/builds/configure-a-build) to `backend/public`. Redeploy after changing environment variables. Verify the API's `/health`, then save, reload and unlock a disposable note through the website.

### Docker

Build these images from the repository root. Start each container in its own terminal with its local port free. The frontend URL is resolved by the browser. Supply a database reachable from the backend container.

```powershell
docker build -t notelock-backend:local backend
docker build --build-arg VITE_API_URL=http://localhost:4000 -t notelock-frontend:local frontend
```

```powershell
docker run --rm --env-file backend/.env -e HOST=0.0.0.0 -e PORT=4000 -p 127.0.0.1:4000:4000 notelock-backend:local
```

```powershell
docker run --rm -p 127.0.0.1:3000:3000 notelock-frontend:local
```

### Before publishing

- Rotate any database password shared in a conversation. Use a [dedicated Atlas database user](https://www.mongodb.com/docs/atlas/security-add-mongodb-users/) with `readWrite` only on the chosen database. Restrict the [Atlas IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/) to authorized hosts. Keep credentials in backend secrets.
- Set `TRUST_PROXY_HOPS` only for a known proxy path. Configure shared rate limits or edge protection for multiple instances. The included limits are per process. Allow JSON bodies up to 1,400 KiB.
- Keep URLs, credentials, request bodies and authorization headers out of logs. Test backup restores and document retention. Deleting a note frees its address and removes its live record. Backups may retain older ciphertext.
- Arrange an independent security review before handling sensitive production data.

## How it works

- Names use 1–80 lower-case ASCII letters, numbers and internal hyphens. Punctuation and spaces normalize to hyphens. Generated names use eight random bytes. Each note holds up to 50 tabs and 1 MiB of encoded JSON including the edit secret.
- The browser uses Web Crypto, a 16-byte random salt and PBKDF2-HMAC-SHA-256 with 600,000 iterations to derive a non-exportable 256-bit key. The work factor follows [OWASP's PBKDF2 guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2). Every save uses [AES-GCM](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams) with a fresh 12-byte IV and a 128-bit authentication tag. The name and revision are authenticated. Password changes create a new salt and key.
- The browser encrypts the tabs and a fresh 32-byte edit secret. The server stores a SHA-256 digest of that random secret with the ciphertext, salt, IV, format version and revision. Each update presents the previous secret and revision. MongoDB checks both atomically. A stale save leaves the draft open, with options to download it or save to a new address. Custom tab titles stay inside the encrypted content, including in backups. Tabs without custom titles use the first non-empty line or a numbered label.
- `GET /api/notes/:name` returns encrypted data or 404. `POST` claims an unused address. `PUT` updates it. `DELETE` removes it. Updates and deletions require the current bearer secret and `X-Note-Revision`. Mutations return 204 on success or 409 on conflict. There is no listing endpoint.
- The server sees requested addresses and network metadata. The stored identifier is a digest of the normalized name. Anyone who finds a URL can obtain the ciphertext and try passwords offline. Use a long unique passphrase and a random name. Share the password separately from the URL. Passwords in query strings are unsupported.
- The app keeps open tabs and keys in browser memory. Only the theme preference is saved by the app in local storage. Save explicitly before closing. An unlocked browser, a compromised web server delivering modified JavaScript, extensions, or someone with the URL and password can expose the contents. This project has not received an independent security audit.

The [illustration notes](frontend/ARTWORK.md) document the original notebook image. Font, icon and web library license notices are in `frontend/public/licenses`.
