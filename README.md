# NoteLock

NoteLock is a private online notepad. It follows the custom-address, password and multi-tab workflow of [ProtectedText](https://www.protectedtext.com/) with independent branding and code. This app has its own database and file format. It cannot open notes hosted by another service.

## Open locally

With the app running, visit [localhost:3000](http://localhost:3000). Enter a name or generate a random one. Write in one or more tabs and choose **Save** or press **Ctrl+S** or **⌘S**. The first save sets the password and claims the address. Keep both the URL and password. There is no account or password reset.

Use the **pencil** on the selected tab to name it, or double-click the tab or press **F2**. Choose **Rename**, then **Save** the note. The title is independent of the text. Clear it to restore automatic naming. On phones, swipe the tab strip or use **All tabs** to switch, rename or remove tabs. The list shows each title in full.

The **Lock** button reloads the note behind a password prompt. **More options** includes password changes, text export, encrypted backups and permanent deletion. To restore a backup, start at a new blank address, choose **More options → Import encrypted backup**, enter the password used at export and save the restored tabs with a password. Plain text exports include custom titles and are readable by anyone with the file.

### Set up a new copy

Use Node.js 22.13+ (tested on 22.19) and MongoDB. Run commands in this directory. If you already have a local `.env`, keep it. A freshly unpacked source archive needs one.

```powershell
npm ci
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

Set `MONGO_URI` in `.env` using a local MongoDB connection or your Atlas driver connection string. Percent-encode special characters in credentials. Never share the file. Restart the app after changing server configuration.

| Variable | Purpose | Default |
|---|---|---|
| `MONGO_URI` | Server-only MongoDB connection string | Required |
| `MONGO_DB` | Database containing the `notes` collection | `notelock` |
| `PORT` | HTTP port | `3000` |
| `HOST` | Listen address | `127.0.0.1` locally, `0.0.0.0` in Docker |
| `TRUST_PROXY_HOPS` | Number of trusted proxies in a fixed network path | `0` |

Run one mode at a time. Development serves Vite and the API at the same origin.

```powershell
npm run dev
```

For the production build, run both commands in sequence.

```powershell
npm run build
npm start
```

Run another instance on a different local port with `$env:PORT = "3001"` in PowerShell before starting it. Use **Ctrl+C** to stop a foreground server. The readiness endpoint is `GET /health`. It checks MongoDB connectivity.

### Tests

| Command | Coverage |
|---|---|
| `npm test` | Local in-memory API tests with real browser-compatible cryptography, tab and backup round trips, concurrency, validation, size limits and incorrect passwords |
| `npm run test:mongo` | Uses configured MongoDB, creates a uniquely named temporary note, reads it, races writes, changes the password and deletes that test note |
| `npm run typecheck` | Frontend and server TypeScript checks |
| `npm audit` | Checks the locked dependency tree for reported vulnerabilities |

## Deploying

1. Rotate any database credentials shared in a conversation or archive. Use a [dedicated Atlas database user](https://www.mongodb.com/docs/atlas/security-add-mongodb-users/) with `readWrite` only on the chosen database. Restrict the [Atlas IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/) to the app host's outbound addresses and authorized development machines.
2. Use a Node.js web service or a container host. Configure `MONGO_URI` in the host's secret manager, `MONGO_DB=notelock`, `HOST=0.0.0.0` and `NODE_ENV=production`. Use the port provided by your host. For a Node build, use `npm ci --include=dev && npm run build` followed by `npm start`. Only server dependencies are required at runtime. The repository root and `.env` must stay private. Serve requests through Express.
3. Give the service a stable HTTPS address, either a provider URL or a custom domain with DNS and a TLS certificate. Redirect HTTP to HTTPS. [Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey) needs a secure context outside local development. Route both the web app and `/api` to this service. Disable caching for note addresses and API responses. Allow JSON bodies up to 1,400 KiB.
4. Configure proxies to strip untrusted forwarding headers. Set `TRUST_PROXY_HOPS` only for a known, fixed proxy path. For multiple app instances, use a shared rate-limit store or enforce limits at the edge. The included limits are per process and reset on restart. Add abuse controls, traffic and storage alerts, and protection against denial of service before a public launch.
5. Keep note URLs, credentials, request bodies and authorization headers out of logs. Set backup retention, test restores, document deletion and privacy practices, and have the encryption design and deployment independently reviewed. Deleting a note frees its address and removes its live record. Backups may retain older ciphertext.
6. Check `/health`, then save, lock and reopen a disposable note through the HTTPS address. Test edits from two different browsers before inviting users.

For Docker, build in the project root. The context excludes local settings. The example below binds only to the local machine on port 3001 and injects the environment at runtime.

```powershell
docker build -t notelock .
docker run --rm --env-file .env -e HOST=0.0.0.0 -e PORT=3000 -p 127.0.0.1:3001:3000 notelock
```

## How it works

- The React frontend in `client/src` and the Express API in `server` share validation and data types in `shared/note.ts`. The server adapts the attached TypeScript starter's domain, application, infrastructure and HTTP organization to anonymous notes. The account API, mail providers and bundled environment settings are excluded.
- Names use 1–80 lower-case ASCII letters, numbers and internal hyphens. Punctuation and spaces normalize to hyphens. Generated names use eight random bytes. Each note holds up to 50 tabs and 1 MiB of encoded JSON including the edit secret.
- The browser uses Web Crypto, a 16-byte random salt and PBKDF2-HMAC-SHA-256 with 600,000 iterations to derive a non-exportable 256-bit key. The work factor follows [OWASP's PBKDF2 guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2). Every save uses [AES-GCM](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams) with a fresh 12-byte IV and a 128-bit authentication tag. The name and revision are authenticated. Password changes create a new salt and key.
- The browser encrypts the tabs and a fresh 32-byte edit secret. The server stores a SHA-256 digest of that random secret with the ciphertext, salt, IV, format version and revision. Each update presents the previous secret and revision. MongoDB checks both atomically. A stale save leaves the draft open, with options to download it or save to a new address. Custom tab titles stay inside the encrypted content, including in backups. Tabs without custom titles use the first non-empty line or a numbered label.
- `GET /api/notes/:name` returns encrypted data or 404. `POST` claims an unused address. `PUT` updates it. `DELETE` removes it. Updates and deletions require the current bearer secret and `X-Note-Revision`. Mutations return 204 on success or 409 on conflict. There is no listing endpoint.
- The server sees requested addresses and network metadata. The stored identifier is a digest of the normalized name. Anyone who finds a URL can obtain the ciphertext and try passwords offline. Use a long unique passphrase and a random name. Share the password separately from the URL. Passwords in query strings are unsupported.
- The app keeps open tabs and keys in browser memory. Only the theme preference is saved by the app in local storage. Save explicitly before closing. An unlocked browser, a compromised web server delivering modified JavaScript, extensions, or someone with the URL and password can expose the contents. This project has not received an independent security audit.

The [illustration notes](ARTWORK.md) document the original notebook image. Font, icon and web library license notices are in `client/public/licenses`.
