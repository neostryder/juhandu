# Security

## Reporting a vulnerability

Report a vulnerability privately through https://github.com/neostryder/juhandu/security/advisories/new, not as a public issue. Include the version or commit, what an attacker can do, and the steps to reproduce it.

## What listens

Juhandu runs one HTTP server on `JUHANDU_HOST` and `JUHANDU_PORT`, which default to 127.0.0.1 and 8787. That one port serves the web app, the JSON API under `/api/`, the MCP endpoint at `/mcp`, and published pipes at `/pipes/<slug>.xml`. Published pipes are served whatever the `Host` header says, so feed readers elsewhere can fetch them. The server speaks plain HTTP, so HTTPS comes from a reverse proxy in front of it.

## There is no sign-in yet

Juhandu has no accounts or password today. Sign-in is planned for a later release. Until then, anyone who can reach the port can read your feeds and briefings, change rules and settings, replace feed logins, and send the briefing through your delivery channels. The server prints a warning at start-up when `JUHANDU_HOST` is anything other than `127.0.0.1`, `::1` or `localhost`.

Keep the default address, or put a reverse proxy that authenticates every request in front of Juhandu, such as Cloudflare Access. Opening the port to a network without one gives that network full control of your reader.

The Docker setup in `compose.yaml` publishes the port on the host's 127.0.0.1 only. Inside the container the server listens on `0.0.0.0`, so the start-up warning always prints there, and it refers to the container's own address. Publishing the port any wider needs the same authenticating reverse proxy.

The JSON API under `/api/` checks where each request comes from. It answers only when the `Host` header is `localhost`, `127.0.0.1`, `[::1]` or a name listed in `JUHANDU_PUBLIC_HOST`, and when any `Origin` header names one of those hosts too. Anything else gets a 403. A request that sends a body must send it as `application/json`, or it gets a 415. These checks stop a web page on another site from using the API through your browser, and they stop DNS rebinding, where a hostile name is pointed at your machine. They do not authenticate anyone: whoever can reach the port and send a matching `Host` header still has full control. Behind a reverse proxy, set `JUHANDU_PUBLIC_HOST` to the public name the proxy serves, or the web app's own requests are refused.

The MCP endpoint has its own guard. Once an access token is created on the Connect screen, every request must carry it as a bearer token, and the token is compared in constant time. Without a token, the endpoint answers only a request whose `Host` is `localhost`, `127.0.0.1` or `[::1]`, whose `Origin`, when present, is this machine, and which carries no proxy header such as `Forwarded`, `X-Forwarded-For`, `X-Real-IP`, `Via` or `Cf-Connecting-Ip`. A request through a reverse proxy, even one on the same machine, therefore needs the token, and so does one addressed to a name in `JUHANDU_PUBLIC_HOST`. A proxy that sends none of these headers and rewrites `Host` to this machine looks like a local program, so create a token whenever a proxy forwards to Juhandu. Letting assistants make changes or see private feeds is off by default.

The newsletter mail door at `POST /inbound/mail` stays off and answers 404 until a token exists. Requests carry a bearer token starting with `jhm_`, which the server compares in constant time. The token can only add items and cannot read, vote, or change anything, and a replaced token stops working at once. Bodies are capped at 2 MB and senders at 120 messages a minute. Messages are stored as text, and the HTML part is stored but never rendered as markup. The endpoint sits outside `/api` and is meant to be reached by a program, so if Juhandu runs behind a reverse proxy, protect this path at the proxy too (for example with a service credential) as defense in depth.

The Connect screen can point Juhandu at new model servers. Saving an address that resolves to this machine or to a private network, including the link-local range that cloud metadata services use, needs an explicit confirmation, so an address inside your network is never saved by mistake. A Test button sends one small request to the saved address and reports whether it worked, and no response or error ever repeats a key.

## What is stored and where

Everything except secrets lives in one SQLite file, `juhandu.sqlite`, in the data folder, which is `JUHANDU_DATA` or by default `data` in the project. That file holds your feeds, items, summaries, votes, rules, pipes, briefings, settings, delivery history and the log of model decisions. Anyone who can read that file can read your feeds.

Model API keys, feed logins, the email password, the Telegram token, the Discord webhook, the Discord bot token, and the MCP token live in the secret store. The store reads environment variables, Bitwarden Secrets Manager, the operating system's credential store, or a folder of files readable only by the owner, and [docs/SETUP.md](docs/SETUP.md) explains the order. A secret is never written to the database, returned by the API or printed in a log. Keys typed on the Connect screen go straight to the secret store, and the screen only learns whether each one is set. When a Gemini key fails its Test, the database keeps the failure message and the first 16 characters of a SHA-256 hash of the key, enough to notice that the key changed but not to recover it. Every secret the store reads or writes is registered with a redactor, and error messages that might contain one pass through it before they are logged or saved. A secret travels to a helper program on standard input, never on its command line. `node src/secrets/cli.ts` reports whether a secret is set and never prints its value.

## Feed logins

A feed can log in with a private link, a user name and password, a request header or a session cookie. The login is kept in the secret store under `source/<id>`. For a private link, the database holds only the site's origin and a random marker, and the API shows only the origin. Login headers go only to the origin the feed was added with: redirects are followed one at a time, and a redirect to another origin is fetched without the login. A login header cannot replace `Host`, `Cookie`, `Content-Length`, the proxy headers or other headers that control the connection. In the web app, login fields are password inputs that are cleared after saving, and the server only ever says whether a login is set.

Feed requests connect directly to the addresses checked for each request. Redirects and feed links from a public address are blocked when the destination resolves to a private address. A feed added directly by its private network address still works.

## Where data goes

The server contacts the feeds you subscribe to, YouTube when you add a channel or playlist and when the video reader reads a video, and the services you configure, such as model endpoints, Gemini, the Jev service or a delivery channel. [DEPENDENCIES.md](DEPENDENCIES.md) lists every service and what it is sent. The web page loads two fonts from Google Fonts, so your browser contacts fonts.googleapis.com and fonts.gstatic.com.

Every feed is public or private, and every request to a model endpoint passes through one egress gate in `src/models/egress.ts`. The gate sends a private item only to endpoints on this machine and to endpoints named in `JUHANDU_PRIVATE_ALLOW`. An endpoint counts as on this machine when its address is a loopback address, unless its `_LOCAL` variable says otherwise, and Cogitator and typed-decision servers always count as local. Gemini receives only public videos, Telegram and Discord never receive private items, email includes them only when you turn that on, and a pipe that reads a private feed cannot be published.

## Response headers

Every response carries `X-Content-Type-Options: nosniff`, so browsers do not guess content types. It carries `Referrer-Policy: no-referrer`, so a link followed from the web app tells the next site nothing about where it came from. It carries `X-Frame-Options: DENY`, so no other site can put the app in a frame.

Every response also carries a `Content-Security-Policy` with these directives:

- `default-src 'self'` limits everything not listed below to the server itself.
- `img-src 'self' https: data:` lets images come from the server, from any HTTPS address, or from data URIs.
- `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` allows the server's styles, inline styles, and the Google Fonts stylesheet.
- `font-src https://fonts.gstatic.com` allows fonts only from Google Fonts.
- `frame-ancestors 'none'` stops any page from embedding the app.

Scripts load only from the server itself. Images may come from any HTTPS address, since feed items carry their own pictures. API responses are sent with `Cache-Control: no-store`, and request bodies over 64 KB are refused, except blocklist and OPML imports, which may be up to 4 MB.
