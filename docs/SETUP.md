# Setting up Juhandu

Every setting is optional. A fresh clone started with `node src/main.ts` listens on http://127.0.0.1:8787 and keeps its data in the project's `data` folder by default. The Connect screen configures models, video reading, and briefing delivery while Juhandu runs. Model and video settings can also come from environment variables.

## Connecting models

### On the Connect screen

The Models section of the Connect screen sets up the chat and embedding endpoints or Cogitator, and its Reading videos section sets up the Gemini key, the speech and vision servers, and which ways of reading are on. Each one has a Test button that sends one small request and says in plain words what went wrong. A saved change takes effect at once, with no restart.

Keys go to the secret store, never to the database, and the screen only says whether a key is saved. Other values are kept in the database. An environment variable always wins over a value saved on the screen: a setting that comes from the environment is marked as set by the server and cannot be changed there, and each field names its variable underneath. Saving an address on this machine or on a private network asks you to confirm that the server there is yours.

### With environment variables

Juhandu picks a model adapter with `JUHANDU_LOCAL_AI`, which the Connect screen calls Where models come from. Left at `auto`, it uses Cogitator when Cogitator is set up (see below), and otherwise uses the OpenAI-style endpoints named by `JUHANDU_EMBED_URL` and `JUHANDU_CHAT_URL`. With neither, AI features stay off and the rest of Juhandu works. The start-up log says which adapter it chose.

### OpenAI-style endpoints

Any server that answers the OpenAI `/embeddings` and `/chat/completions` routes works. The chat endpoint can be a hosted API, but the embedding endpoint must be on this machine (a loopback address, or any address with `JUHANDU_EMBED_LOCAL=1`), because embeddings carry item text and your rule sentences. The address is the base URL that those routes hang off, usually ending in `/v1`. For a model server on this machine:

```
JUHANDU_EMBED_URL=http://127.0.0.1:8080/v1
JUHANDU_EMBED_MODEL=embeddinggemma-2
JUHANDU_CHAT_URL=http://127.0.0.1:8080/v1
JUHANDU_CHAT_MODEL=your-chat-model
```

The embedding endpoint is used for taste, semantic rules, story matching and rule proposals. If its address is not local, Juhandu leaves embeddings off and says so in the start-up log. The chat endpoint writes summaries, story lines and rule drafts, answers pipe questions, digests video captions and, by default, acts as the judge. Either one can be set alone, and the features that need the other stay off.

Each endpoint takes the same set of variables after its prefix: `_URL` turns it on, `_KEY` is the API key sent as a bearer token, `_MODEL` names the model, `_LOCAL` set to `1` or `0` overrides whether it counts as on this machine (by default a loopback address counts as local), and, for the chat endpoint, `_EXTRA_BODY` is JSON added to each request. `JUHANDU_EMBED_KEY` and `JUHANDU_CHAT_KEY` can also come from the secret store under `embed/key` and `chat/key`.

| Prefix | Used for | Default model |
| --- | --- | --- |
| `JUHANDU_EMBED` | Embeddings | `embeddinggemma-2` |
| `JUHANDU_CHAT` | Summaries, proposals, the judge, caption digests | `default` |
| `JUHANDU_TRANSCRIBE` | Speech to text for videos (`/audio/transcriptions`) | `whisper-1` |
| `JUHANDU_VISION` | Describing video frames (`/chat/completions` with images) | `default` |

Embeddings are stored with a name, `JUHANDU_EMBED_TAG`, and embeddings with different names are never compared. Change the tag when you change the embedding model, so old and new vectors are not mixed.

### Cogitator

Cogitator is a local model host that Juhandu can use in place of separate endpoints. It is optional, it is not publicly available yet, and nothing in Juhandu needs it: any OpenAI-style embedding and chat endpoint does the same work.

Juhandu finds Cogitator through a discovery file, a JSON document with `schema` set to `1`, an `openai_base` URL, a `health` URL, and a list of `roles`, each with a `name` and a `chain` of model names. Juhandu uses the roles named `embed-gemma2`, `summarize`, and `judge`, and falls back to `describe` for summaries and judging. It reads the file from `JUHANDU_COGITATOR_DISCOVERY`, by default the first `data\discovery.json` that exists under `JUHANDU_COGITATOR_HOME`, `D:\Cogitator`, or `%LOCALAPPDATA%\Cogitator` (the last two on Windows only), or fetches it from `/v1/cogitator/discovery` under `JUHANDU_COGITATOR_URL`. Requests carry one of two bearer keys: the interactive key for work you are waiting on and the background key for the rest. They come from the secrets `cogitator/interactive` and `cogitator/background`, or from the files named by `JUHANDU_COGITATOR_KEY_FILE` and `JUHANDU_COGITATOR_BACKGROUND_KEY_FILE`. When Cogitator answers a request with 503 and the code `preempted`, because a person's request took the model, Juhandu waits for the `Retry-After` time (20 seconds when there is none) and sends the same request again. It keeps trying for two minutes, then leaves the work queued for the next cycle. It never treats the wait as a model failure.

Cogitator is always treated as being on this machine, so it may receive private items.

### Judges

A judge answers the yes or no, pick-one and rank questions: whether two items are the same story, and the questions your pipes ask. `JUHANDU_JUDGE` lists the judges whose answers count, in the order they are tried, and `JUHANDU_JUDGE_SHADOW` lists judges that are asked the same questions only so their answers can be logged and compared. Every answer goes into the decision log either way. There are three kinds:

- `llm` asks the chat model. It is the default when a chat model is configured.
- `typed` asks your own servers that speak the typed-decision protocol, `POST /v1/systemone`. List their base URLs in `JUHANDU_TYPED_URLS`, separated by commas; Juhandu uses the first one that answers and skips a failing one for a while. `JUHANDU_TYPED_MODEL` is the model name sent with each request. To send a different model for each kind of decision, set `JUHANDU_TYPED_LANE_MODEL` to a template such as `adapter-{lane}`, where `{lane}` becomes `same_story` or `pipe_ask`; the template is ignored when `JUHANDU_TYPED_MODEL` is set. A typed server is not assumed to be calibrated, so it only shadows, even when it is listed in `JUHANDU_JUDGE`, until you set `JUHANDU_TYPED_ACTS=1`. Typed servers are sent no key and are always treated as being on this machine, so they may receive private items.
- `jev` asks TypeSafe's hosted Jev service over the same protocol as `typed`. To reach it directly, put a Jev key in `JUHANDU_JEV_KEY`. If you run your own Jev gateway, set `JUHANDU_JEV_GATEWAY_URL` to its `/v1/systemone` address (from a container on the same host, for example, `http://host.docker.internal:8080/v1/systemone`) and `JUHANDU_JEV_GATEWAY_TOKEN` to its token, and Juhandu sends every Jev request there first. Each request names `juhandu` as the consumer and marks public items `public` and private ones `sensitive`, so the gateway can keep sensitive items off hosted Jev. If the gateway is down or returns its own 502 or 503, Juhandu falls back to hosted Jev, but only when you have also set a key; without one, the work waits in the queue. A request the gateway refuses is never sent direct. Private items reach Jev only when `jev` is in `JUHANDU_PRIVATE_ALLOW`, whichever route they take.

Each question is asked twice in one request, the second time phrased the other way round, and the two answers are averaged. For example, `JUHANDU_JUDGE=jev,llm` and `JUHANDU_JUDGE_SHADOW=typed` lets Jev answer, falls back to the chat model when Jev cannot, and logs a typed server's answers beside them.

### Private items

Every feed is public or private. Public items may go to any endpoint. Private items go only to endpoints on this machine and to endpoints named in `JUHANDU_PRIVATE_ALLOW`, a comma-separated list of `embeddings`, `chat`, `transcription`, `vision` and `jev`. When no allowed endpoint is available, the work on a private item waits in the queue.

## Briefing delivery

On the Connect screen, **Daily briefing delivery** configures email, Telegram, and Discord. Each channel starts off. **Save** applies the channel settings, **Send a test** sends a sample directly using the saved settings even while the channel is off, and **Send the latest briefing now** attempts delivery of the newest stored briefing for enabled channels with complete settings.

- Email uses an SMTP server, a From address, and up to five To addresses. The default is STARTTLS on port 587. The other security options are TLS and unencrypted SMTP. A login name and password are needed if the server requires authentication. Juhandu accepts an unencrypted connection with a password only for a loopback host. The secret store name for the password is `notify.email.password`.
- Telegram uses a bot token and a chat ID. The ID can be a number, including a negative number, or an `@channelname`. The bot needs permission to post in the destination chat. **Deliver quietly** sends the message without sound. The secret store name for the token is `notify.telegram.token`.
- Discord posts to a channel using a webhook address or sends a direct message using a bot token and your Discord user ID. Discord's Developer Mode adds the **Copy User ID** option when you right-click your name. Discord delivers a direct message only when the bot shares a server with you and your privacy settings allow direct messages from that server's members. The webhook address and bot token are stored separately as `notify.discord.webhook` and `notify.discord.token`. **Send quietly** is on by default.

Juhandu automatically sends only the newest daily briefing from the past 30 hours. A failed send can be retried twice, first after 15 minutes and then after another 30 minutes. Items from private feeds are excluded by default. Only email can include them, and it does so only when **Include items from private feeds** is enabled.

## Newsletter mail

The mail door lets newsletters arrive in Juhandu beside your feeds. Another program that has already accepted the newsletter, such as a mail filter, pushes each message to Juhandu as JSON. Juhandu holds no mailbox login and never reads a mailbox.

To turn it on, open the Connect screen and choose **Make a mail token** under Newsletter mail. The token starts with `jhm_` and is shown once, so copy it into the sender's settings right away. Juhandu keeps it in the secret store as `mail.token`. The token can only add items and cannot read, vote, or change anything. Connect also shows the address to send to, the time of the last message received, and how many arrived today.

The sender posts each message to `/inbound/mail` on the same port as the rest of the server. Requests pass the same Host and Origin guard as the API, and the body can be at most 2 MB.

```sh
# Set MAIL_TOKEN to the token from the Connect screen.
curl -X POST https://juhandu.example.com/inbound/mail \
  -H "Authorization: Bearer $MAIL_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"messageId":"<issue-12@example.net>","from":{"name":"Weekly Notes","address":"news@example.net"},"subject":"Issue 12","text":"Hello readers"}'
```

| Field | Required | Use |
| --- | --- | --- |
| `messageId` | yes | String that identifies the message |
| `from.address` | yes | Sender address |
| `from.name` | no | Sender display name, used as the item's author |
| `subject` | no | Item title |
| `date` | no | ISO 8601; the receipt time is used when it is missing or more than a day in the future |
| `listId` | no | The List-Id header |
| `listUnsubscribe` | no | Array of https and mailto unsubscribe targets |
| `text`, `html` | at least one | Message body |
| `category`, `verdict` | no | Stored with the item |

| Answer | When |
| --- | --- |
| 201 `{"inserted":true,"itemId":N}` | New item stored |
| 200 `{"inserted":false}` | Message already held, so a sender can retry safely |
| 400 | Bad body; the answer gives the reason |
| 401 | Missing or wrong token |
| 404 | The door is off |
| 413 | Body over 2 MB |
| 415 | Body is not JSON |
| 429 | More than 120 messages in a minute |

Each newsletter becomes one source in the Newsletters folder. Juhandu keys the source by `listId` when present and otherwise by the lowercased From address, and creates it on the first message with the sender's display name (or address) as its title. The source is never fetched, so Refresh on it does nothing. Each issue becomes one item. Its summary text is the start of the text part, or of the HTML turned into text when there is no text part. The HTML is stored but never shown as markup. The item's link is the "view in browser" link found in the HTML (an http or https link whose words say view in browser, read online, or web version), and is empty when there is none.

New newsletter sources start at the private tier. Their embeddings and summaries stay on local models, and a story that includes a newsletter is left out of Telegram and Discord digests. You can change a source's tier on the Feeds screen like any other.

To turn the door off, choose **Remove the mail token** on Connect, and `/inbound/mail` answers 404 again. **Make a new token** replaces the old token, which stops working at once.

## Video length rules

A Video length condition needs each YouTube video's length, which Juhandu looks up once per video and stores. With a key in `JUHANDU_YOUTUBE_API_KEY` or the secret `youtube/key`, lengths come from the YouTube Data API v3 (`videos.list` with `contentDetails`), up to 50 videos per request and 200 per check, and the key goes in a request header so it never appears in the address. Without a key, Juhandu reads each video's watch page instead, up to 10 pages per check. When YouTube rejects the key with a 400, 401, or 403, Juhandu switches to watch pages and does not try the API again for an hour, though a newly saved key is tried at once.

Only video ids are sent to YouTube, never feed text, and items from private feeds are never looked up, so a length rule never matches them. A video whose length cannot be found, such as a live stream, a removed or private video, or one whose page states no length after 3 tries, never matches either. Until a length is known, the item stays undecided and is judged again on a later check. Set `JUHANDU_DURATIONS=off` to turn the lookups off, and length rules then never match.

## Watch (Trakt and TMDB)

The Watch screen needs a Trakt app's client id. Where to watch also needs a TMDB read token, and without one the list still works but shows no services. Without a client id, the screen says Trakt is not set up. Both values can be set as environment variables or stored as secrets (see [Secrets](#secrets)).

1. Create an app at https://trakt.tv/oauth/applications with the redirect URI `urn:ietf:wg:oauth:2.0:oob`. To use the return address in step 4, list `https://YOUR-HOST/api/watch/callback` as a second redirect URI.
2. Put the app's client id in `JUHANDU_TRAKT_CLIENT_ID`, or store it as the secret `trakt/client_id`. The app's client secret is not used.
3. Copy TMDB's v4 API Read Access Token from https://www.themoviedb.org/settings/api into `JUHANDU_TMDB_READ_TOKEN`, or store it as the secret `tmdb/token`.
4. Optionally, set `JUHANDU_TRAKT_REDIRECT_URI=https://YOUR-HOST/api/watch/callback`.
5. Open the Watch screen and connect to Trakt.

Sign-in uses Trakt's OAuth with PKCE, so no client secret is involved and Juhandu never sees your Trakt password. With the default redirect, Trakt shows a code after you approve, and you paste it into the box on the Watch screen. With `JUHANDU_TRAKT_REDIRECT_URI` set to the server's own callback, Trakt sends you straight back and there is nothing to paste. The access and refresh tokens are kept only in the secret store as `trakt/tokens`, never in the database, and are renewed automatically. Juhandu reads your watch progress, account name, and VIP flag from Trakt and never marks anything watched. When Trakt answers that something needs a VIP account, the screen says so.

The country is a two-letter code, `US` by default. Under each show, the services you tick come first, then the other offers in that country, with rent and buy labeled, and a collapsed note lists other countries that stream the show, with your services marked there too. The services you can tick are the provider names Juhandu has already seen for your country.

While Trakt is connected, the list refreshes about 20 seconds after start, then every 30 minutes, and whenever you press Sync now. Each show's availability is looked up again after 3 days, with at most 25 lookups per sync, and a cached answer is deleted after 150 days, inside the six months TMDB's terms allow.

Disconnecting removes the saved sign-in and the local copy of your list and its availability. Nothing changes on Trakt, and your country and services are kept.

TMDB's terms allow only non-commercial use. With a TMDB token set, the Watch screen shows TMDB's required notice and the JustWatch credit. TMDB data is never sent to a model.

Watch has these API routes:

- `GET /api/watch`: the connection status.
- `GET /api/watch/up-next`: the Up next list.
- `POST /api/watch/connect`: returns the Trakt address to open and a `state`.
- `POST /api/watch/connect/finish`: takes `{code, state}` to finish signing in with a pasted code.
- `GET /api/watch/callback`: the return address Trakt sends you back to.
- `DELETE /api/watch/connect`: disconnects.
- `POST /api/watch/sync`: refreshes the list now.
- `PUT /api/watch/settings`: takes `{region, services}`.

## Running behind a reverse proxy

Juhandu has no sign-in yet, so anything beyond this machine should reach it only through a reverse proxy that authenticates every request, such as Cloudflare Access. Keep `JUHANDU_HOST` at `127.0.0.1` when the proxy runs on the same machine, and set `JUHANDU_PUBLIC_HOST` to the public name the proxy serves, such as `JUHANDU_PUBLIC_HOST=news.example.com`. The API answers only requests addressed to this machine or to a name in that list, so without it the page loads but every API call from it is refused with a 403. A proxy that rewrites the `Host` header to the local address still needs the public name listed, because the browser's `Origin` header carries it.

Programs that call the API directly follow the same rule, and a request with a body must send it with `Content-Type: application/json`, or it is refused with a 415.

The MCP endpoint at `/mcp` is stricter about proxies. Without an access token, it answers only a request addressed to `localhost`, `127.0.0.1` or `[::1]` that carries no proxy header such as `Forwarded`, `X-Forwarded-For`, `X-Real-IP` or `Cf-Connecting-Ip`. A request through a proxy, or one addressed to a name in `JUHANDU_PUBLIC_HOST`, needs the token, which the Connect screen creates.

A proxy or CDN in front of Juhandu may cache its files, and an upgrade still reaches the browser on the first load. The page is sent with `Cache-Control: no-cache`, so it is checked with the server every time, and every script and stylesheet address in it ends in `?v=` and a fingerprint of the app's files. A new release changes the fingerprint, so the browser asks for new addresses and nothing old is served from any cache. Files fetched under the current fingerprint may be kept for a year. A cache in front of Juhandu has to include the query string in its cache key, which Cloudflare's default Standard caching level does.

## Installing on Windows

From the project folder, run `pwsh -NoProfile -File install/install.ps1` to install under `%LOCALAPPDATA%/Juhandu`. Run `pwsh -NoProfile -File "$env:LOCALAPPDATA/Juhandu/start.ps1"` to start it. New installs use port 8787. On upgrade, the installer records the previous launcher's default port in `data/live/launch-settings.json` before replacing it. Pass `-Port` to override the port for that invocation.

The upgrade keeps the previous launcher's typed-server list or reference to its server file, its lane template, and its embedding address, model, and tag where available. To override the typed settings, set `JUHANDU_TYPED_CONFIG` to a JSON file with a `servers` array of objects with `url` fields, or use comma-separated `JUHANDU_TYPED_URLS` with the config setting unset. Set `JUHANDU_TYPED_LANE_MODEL` to the lane template or `JUHANDU_TYPED_MODEL` to use one model for all lanes. For typed answers to count, include `typed` in `JUHANDU_JUDGE` and pass `-TypedActs` or set `JUHANDU_TYPED_ACTS=1`.

Existing Connect settings stay in the database. A saved embedding endpoint takes priority over the migrated default. For the same address and model, the previous tag is kept so its vectors still match. Set `JUHANDU_EMBED_URL`, `JUHANDU_EMBED_MODEL`, and `JUHANDU_EMBED_TAG` to set them on the server. If the previous launcher was replaced before the migration ran, use the settings above and pass the previous port with `-Port`.

## Running in Docker

The repository has a `Dockerfile` and a `compose.yaml`. From the project folder, this builds the image and starts Juhandu in the background on http://127.0.0.1:8787:

```
docker compose up -d --build
```

The image is built from `node:26-alpine`, holds only `package.json`, `src` and `web`, installs no npm packages, and runs `node src/main.ts` as the unprivileged `node` user. A health check calls `/api/health` every 30 seconds, and `docker compose ps` shows the service as `healthy` once it answers. To follow the log:

```
docker compose logs -f
```

The database and the secrets folder live in a Docker volume mounted at `/data` (`JUHANDU_DATA=/data`), so they survive restarts and rebuilds. The operating system's credential store and Bitwarden Secrets Manager are not available in the container, so secrets come from environment variables or from the `dir` backend at `/data/secrets`, whose files only the owner can read. `node src/secrets/cli.ts set` writes new secrets to that folder. On Windows, pipe the value in with `type key.txt |` in place of the `<` redirection:

```
docker compose exec -T juhandu node src/secrets/cli.ts set chat/key < key.txt
```

Settings go in a `.env` file next to `compose.yaml`, one `NAME=value` per line, and compose reads it when it exists. Secrets can go there too, as `JUHANDU_SECRET_<NAME>` variables or as keys such as `JUHANDU_CHAT_KEY`. Run `docker compose up -d` after changing the file so the container starts again with the new values. Leave `JUHANDU_HOST`, `JUHANDU_PORT` and `JUHANDU_DATA` to the image. To use a different port on the host, set `JUHANDU_HOST_PORT`, and the container keeps listening on 8787.

Inside the container the server listens on `0.0.0.0`, so the start-up warning about listening beyond this machine always prints there. The warning describes the address inside the container. `compose.yaml` publishes the port on the host's 127.0.0.1 only, so nothing else on the network reaches it.

From inside the container, `127.0.0.1` is the container itself, so a model server running on the Docker host is reached at `host.docker.internal`, for example `JUHANDU_CHAT_URL=http://host.docker.internal:8080/v1`. Docker Desktop provides that name. On Linux, the `juhandu` service in `compose.yaml` needs `extra_hosts: ["host.docker.internal:host-gateway"]`. Juhandu treats that address as remote unless the endpoint's `_LOCAL` variable is set to `1`. An embedding server on the Docker host needs `JUHANDU_EMBED_LOCAL=1` to be used. A chat server at that address can receive private items when `JUHANDU_CHAT_LOCAL=1` is set or `chat` appears in `JUHANDU_PRIVATE_ALLOW`.

The image includes yt-dlp, which is enough to read a video's own captions. Reading a video that has no captions also needs ffmpeg, which adds about 125 MB to the image, so it is left out unless the image is built with `VIDEO_TOOLS=full`. The build argument takes `captions`, the default, which adds yt-dlp alone at about 22 MB; `full`, which adds both; and `none`, which leaves only Gemini. To build with ffmpeg, put `VIDEO_TOOLS=full` in `.env` and run `docker compose up -d --build`, or build once with this command and then run `docker compose up -d`:

```
docker compose build --build-arg VIDEO_TOOLS=full
```

yt-dlp has to keep up with changes on YouTube, so rebuild the image with `docker compose build --no-cache` now and then to update it. The Reading videos section of the Connect screen says when yt-dlp or ffmpeg is missing and how to add it.

To reach Juhandu from other machines, put a reverse proxy that authenticates every request in front of it, as described above, and set `JUHANDU_PUBLIC_HOST` in `.env` to the proxy's public name. Compose passes it to the container. A proxy on the same host forwards to `127.0.0.1:8787`. Change the `ports` line in `compose.yaml` to publish beyond 127.0.0.1 only for a proxy that cannot reach that address, such as one on another machine.

To upgrade, pull the new code and rebuild. The data volume is kept.

```
git pull
```

```
docker compose up -d --build
```

`docker compose down` stops and removes the container and keeps the data volume. To delete the database and the secrets folder as well:

```
docker compose down -v
```

## Off-machine backups

`scripts/backup-to-r2.sh` runs on the Docker host and copies the database to an S3-compatible bucket such as Cloudflare R2. The running container makes a consistent copy with SQLite's `VACUUM INTO`, so Juhandu keeps working during the backup. If `sqlite3` is installed on the host, the script checks the copy with `PRAGMA integrity_check`. The script compresses the copy, encrypts it by default, uploads it, and compares the uploaded size with the local one. It needs curl 7.75 or newer for request signing, and hands the access key to curl on standard input so it stays out of process listings.

Only the database is copied. Feed logins stay in the data volume's secrets folder, so after a restore the feeds that need a login ask for it again.

The script uses `openssl` to encrypt the compressed copy with AES-256-CBC, with a key derived from `JUHANDU_BACKUP_PASSPHRASE` by PBKDF2 (600000 iterations and a random salt), and uploads it as `juhandu/juhandu-<UTC timestamp>.sqlite.gz.enc`. With `JUHANDU_BACKUP_ENCRYPT=off`, it uploads a plain `.sqlite.gz` copy. The passphrase reaches `openssl` through the environment. An encrypted backup needs the passphrase to restore, so a copy of the passphrase should be kept somewhere other than the Docker host.

Settings come from the environment, a `backup.env` file next to `compose.yaml`, or the file named by `JUHANDU_BACKUP_ENV`. Run `chmod 600 backup.env` so only its owner can read it.

| Variable | Default | What it changes |
| --- | --- | --- |
| `JUHANDU_R2_ACCOUNT_ID` | required | The account id. The endpoint is `https://<account id>.r2.cloudflarestorage.com`, region `auto`. |
| `JUHANDU_R2_ACCESS_KEY_ID` | required | The access key id. |
| `JUHANDU_R2_SECRET_ACCESS_KEY` | required | The secret access key. |
| `JUHANDU_R2_BUCKET` | `juhandu-backups` | The bucket. |
| `JUHANDU_BACKUP_CONTAINER` | `juhandu-juhandu-1` | The container to copy from. |
| `JUHANDU_BACKUP_DB` | `/data/juhandu.sqlite` | The database path in the container. |
| `JUHANDU_BACKUP_DOCKER` | `docker` | The Docker command. |
| `JUHANDU_BACKUP_PASSPHRASE` | none | The passphrase each backup is encrypted with, at least 16 characters. Restoring an encrypted backup needs the same one. |
| `JUHANDU_BACKUP_ENCRYPT` | `on` | With `on`, every backup is encrypted, and the script stops when the passphrase is missing, so nothing is uploaded unencrypted by accident. With `off`, plain `.sqlite.gz` copies are uploaded. |

On R2, use a private bucket and an Object Read and Write token limited to it. The script never deletes anything, so add a lifecycle rule that deletes objects after 30 days.

With no argument or `backup`, the script backs up now. `latest` prints the newest key. `restore OUT` requires Node 26 or newer on the host and a destination filesystem that supports hard links. It downloads the newest backup, decompresses it to a temporary file, checks SQLite integrity, and creates `OUT` only if the check succeeds and the destination is free. An encrypted backup requires its original passphrase. Older `.sqlite.gz` backups still restore.

```
scripts/backup-to-r2.sh restore juhandu-restored.sqlite
```

Choose a new file for `OUT`. To put the copy in use, stop the container, replace `/data/juhandu.sqlite` in the data volume with it, and start the container again.

For a backup every night at 03:40, add this line with `crontab -e`, with your own path to the project folder. On macOS, a launchd job does the same.

```
40 3 * * * /path/to/juhandu/scripts/backup-to-r2.sh
```

## Settings

Server and briefing:

| Variable | Default | What it changes |
| --- | --- | --- |
| `JUHANDU_HOST` | `127.0.0.1` | The address the server listens on. Anything other than `127.0.0.1`, `::1` or `localhost` prints a warning, because Juhandu has no sign-in yet. |
| `JUHANDU_PORT` | `8787` | The port. `PORT` is read when this is unset. |
| `JUHANDU_DATA` | `data` in the project | The folder for the database and the `secrets` folder. |
| `JUHANDU_BRIEFING_HOUR` | `7` | The hour, in server local time, after which the daily briefing is built. |
| `JUHANDU_MERGE_SIMILARITY` | `0.82` | How similar two items must be before the judge is asked whether they are the same story. |
| `JUHANDU_PUBLIC_HOST` | none | Comma-separated host names, besides this machine's own, that the web app and the API answer to. Set it to the public name when Juhandu runs behind a reverse proxy; without it, every API request through that name is refused. |
| `JUHANDU_PRIVATE_ALLOW` | none | Comma-separated endpoint names that may receive private items. |

Model adapter and embeddings:

| Variable | Default | What it changes |
| --- | --- | --- |
| `JUHANDU_LOCAL_AI` | `auto` | `cogitator`, `openai` or `off`. |
| `JUHANDU_EMBED_URL`, `_KEY`, `_MODEL`, `_LOCAL` | none | The embedding endpoint, as described above. |
| `JUHANDU_CHAT_URL`, `_KEY`, `_MODEL`, `_LOCAL`, `_EXTRA_BODY` | none | The chat endpoint. |
| `JUHANDU_EMBED_TAG` | `embeddinggemma-2` | The name stored with each embedding. |
| `JUHANDU_EMBED_DIMS` | the model's own | Keeps only this many dimensions of each embedding. |
| `JUHANDU_EMBED_DOC_PREFIX` | the model's own | Text put in front of each item before it is embedded. |
| `JUHANDU_EMBED_QUERY_PREFIX` | the model's own | Text put in front of each rule sentence and example before it is embedded. |
| `JUHANDU_COGITATOR_EMBED_ROLE` | `embed-gemma2` | The Cogitator role that embeds text. |
| `JUHANDU_COGITATOR_URL` | none | Cogitator's address, when its discovery file is not on this machine. |
| `JUHANDU_COGITATOR_DISCOVERY` | the first existing `data\discovery.json` under `JUHANDU_COGITATOR_HOME`, `D:\Cogitator`, or `%LOCALAPPDATA%\Cogitator`, the last two on Windows only | Where to find Cogitator's discovery file. |
| `JUHANDU_COGITATOR_HOME` | none | The folder Cogitator is installed in, for a move that the built-in folders do not cover. Juhandu looks for `data\discovery.json` inside it first. |
| `JUHANDU_COGITATOR_KEY_FILE` | none | A file holding Cogitator's interactive key, in place of the secret `cogitator/interactive`. |
| `JUHANDU_COGITATOR_BACKGROUND_KEY_FILE` | none | A file holding Cogitator's background key, in place of the secret `cogitator/background`. |

Judges:

| Variable | Default | What it changes |
| --- | --- | --- |
| `JUHANDU_JUDGE` | `llm` when a chat model exists | Comma-separated judges whose answers count, in the order they are tried: `llm`, `typed`, `jev`. |
| `JUHANDU_JUDGE_SHADOW` | none | Judges asked only so their answers are logged. |
| `JUHANDU_TYPED_URLS` | none | Comma-separated base URLs of typed-decision servers. |
| `JUHANDU_TYPED_MODEL` | `default` | The model name sent to the typed-decision servers. |
| `JUHANDU_TYPED_LANE_MODEL` | none | A template such as `adapter-{lane}` that names a model for each kind of decision. Ignored when `JUHANDU_TYPED_MODEL` is set. |
| `JUHANDU_TYPED_ACTS` | off | Set to `1` and include `typed` in `JUHANDU_JUDGE` to let its answers count. |
| `JUHANDU_JEV_URL` | `https://api.typesafe.ai` | The Jev service. |
| `JUHANDU_JEV_MODEL` | `jev-preview` | The Jev model. |
| `JUHANDU_JEV_KEY` | none | The Jev key for direct requests. `TYPESAFE_API_KEY` and `JEV_API_KEY` are read too. |
| `JUHANDU_JEV_KEY_FILE` | none | A file holding the Jev key. |
| `JUHANDU_JEV_GATEWAY_URL` | none | The `/v1/systemone` URL of a Jev gateway. Jev requests go there first when a gateway token is set too. |
| `JUHANDU_JEV_GATEWAY_TOKEN` | none | The gateway token, sent as a bearer key. |
| `JUHANDU_JEV_GATEWAY_TOKEN_FILE` | none | A file holding the gateway token. |

Videos:

| Variable | Default | What it changes |
| --- | --- | --- |
| `JUHANDU_VIDEO` | on | Set to `off` to switch the video reader off. |
| `JUHANDU_VIDEO_BATCH` | `3` | Videos read in each run of the video reader, which runs once a minute. |
| `JUHANDU_GEMINI` | on | Set to `off` to skip Gemini. |
| `JUHANDU_GEMINI_KEY` | none | The Google API key. The secret `gemini_api_key` (or `gemini/key`) works too. |
| `JUHANDU_GEMINI_MODELS` | the newest Flash models the key can use | Comma-separated Gemini models to try instead. |
| `JUHANDU_TRANSCRIBE_URL`, `_KEY`, `_MODEL`, `_LOCAL` | none | The speech-to-text endpoint. |
| `JUHANDU_VISION_URL`, `_KEY`, `_MODEL`, `_LOCAL` | none | The vision endpoint. |
| `JUHANDU_YTDLP` | `yt-dlp` on the path | Where yt-dlp is. |
| `JUHANDU_FFMPEG` | `ffmpeg` on the path | Where ffmpeg is. |
| `JUHANDU_VIDEO_LANGS` | `en.*,en` | Caption languages to fetch. |
| `JUHANDU_VIDEO_FRAMES` | `12` | Frames sent to the vision server, up to 40. |

Secrets and the MCP bridge:

| Variable | Default | What it changes |
| --- | --- | --- |
| `JUHANDU_SECRETS` | `env,bws,os,dir` | Which secret backends to use, in order. |
| `JUHANDU_SECRETS_DIR` | `secrets` in the data folder | The folder for the `dir` backend. |
| `JUHANDU_SECRET_<NAME>` | none | Hands one secret in through the environment (see below). |
| `BWS_ACCESS_TOKEN` | none | Turns on the Bitwarden Secrets Manager backend. |
| `JUHANDU_BWS_PROJECT` | none | The Bitwarden Secrets Manager project to look in. |
| `JUHANDU_URL` | `http://127.0.0.1:8787` | Where `src/mcp/stdio.ts` finds Juhandu. |
| `JUHANDU_MCP_TOKEN` | none | The token `src/mcp/stdio.ts` sends. |

## Secrets

API keys, feed logins, notification passwords and the MCP token live in a secret store, never in the database, the API's responses or the log. The store reads from these backends in order:

- `env`: environment variables named `JUHANDU_SECRET_<NAME>`.
- `bws`: Bitwarden Secrets Manager through the `bws` command, when `BWS_ACCESS_TOKEN` is set. A secret is found by its own name, by `JUHANDU_<NAME>` or by `<NAME>`, so `gemini_api_key` also finds `GEMINI_API_KEY`.
- `os`: the operating system's credential store (Windows Credential Manager, the macOS Keychain or libsecret).
- `dir`: a folder of files readable only by the owner.

New secrets are written to the credential store, or to the folder when there is no credential store. The `env` and `bws` backends are read only.

To hand a secret in as an environment variable, take its name, uppercase it, turn every character other than a letter or digit into `_`, and put `JUHANDU_SECRET_` in front. The secret `notify.telegram.token` becomes `JUHANDU_SECRET_NOTIFY_TELEGRAM_TOKEN`. The names in use are `cogitator/interactive`, `cogitator/background`, `embed/key`, `chat/key`, `transcribe/key`, `vision/key`, `youtube/key`, `jev/key`, `jev/gateway_token`, `gemini_api_key`, `notify.email.password`, `notify.telegram.token`, `notify.discord.webhook`, `notify.discord.token`, `mcp.token`, `mail.token`, `trakt/client_id`, `trakt/tokens`, `tmdb/token`, and `source/<id>` for each feed login. A key set directly in its own environment variable, such as `JUHANDU_CHAT_KEY`, wins over the stored secret.

## Command-line tools

`node src/secrets/cli.ts` manages the secret store:

```
node src/secrets/cli.ts status
node src/secrets/cli.ts has <name>
node src/secrets/cli.ts set <name>
node src/secrets/cli.ts delete <name>
```

`status` lists the backends and whether each is available and writable. `set` reads the value from standard input so it stays out of your shell history, for example `type key.txt | node src/secrets/cli.ts set chat/key` on Windows or `node src/secrets/cli.ts set chat/key < key.txt` elsewhere. No command prints a secret's value.

`node src/training/cli.ts status` shows how many practice questions each kind of decision has, and `node src/training/cli.ts export [--lane same_story,pipe_ask,wants] [--private] [--out FILE]` writes them as JSONL. It reads the database and sends nothing anywhere. Items from private feeds are included only with `--private`.

`node src/mcp/stdio.ts` connects an MCP client that speaks standard input and output to a running Juhandu.

## The practice-question format

The training export and the Teach your own judge downloads write one JSON object per line. Each row holds one yes or no question in the form the typed-decision protocol uses, so a model trained on the rows sees the same requests the `typed` judge sends.

| Field | What it holds |
| --- | --- |
| `id` | A stable identifier for the row. |
| `lane` | The kind of decision: `same_story`, `pipe_ask` or `wants`. |
| `ts` | When the decision or vote was made. |
| `state` | The question and the facts it concerns. |
| `questions` | The question asked both ways, as `answer` and `inverse`. |
| `human` | Your vote, as `answer` and `inverse` booleans. Present on `wants` rows. |
| `teacher` | The hosted Jev answer, as probabilities. |
| `local` | A typed server's shadow answer, as probabilities. |
| `note` | The reason you gave with a vote, when there is one. |

The `wants` rows come from your likes and dislikes. The `same_story` and `pipe_ask` rows come from logged decisions and appear only for questions Jev answered, since its answer is their label. A row belongs to the test side when sha1 of its `id`, read as a number, is divisible by 5, and to the training side otherwise, so a row stays on the same side in every export.
