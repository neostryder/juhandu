# Juhandu

Juhandu is a self-hosted feed reader that reads your feeds for you. It polls RSS, Atom, and JSON feeds, YouTube channels and playlists, iCalendar (.ics) calendars, and ordinary sites it can find a feed for. It hides what your rules say to hide, learns what you like from your votes, writes a one-sentence summary of each item it shows, merges the same story from several sources into one line, and has a briefing ready each morning. It runs as one Node process with one SQLite file and serves a web app you can install on a phone or desktop and read offline.

The AI parts run on a model server on your own machine or on any OpenAI-style endpoint you point it at. Without a model, Juhandu still works as a reader: rules that need no model keep hiding and sorting items, and briefings and pipes show headlines in place of summaries.

A clone needs Node 26 or newer. From the project folder, `pnpm start` serves the app at http://127.0.0.1:8787, and `pnpm install` is needed only for the type checker. `docker compose up -d --build` runs the same app in a container. [docs/SETUP.md](docs/SETUP.md) lists every setting, and the other guides are linked under [More](#more).

## There is no sign-in yet

Juhandu has no accounts and no password today, and sign-in is planned for a later release. Until then, anyone who can reach the port can read your feeds, change your rules, replace feed logins and see your settings. The server listens only on 127.0.0.1 by default and prints a warning at start-up if `JUHANDU_HOST` points it anywhere else. If you expose it to a network, put a reverse proxy that authenticates every request in front of it, such as Cloudflare Access, and set `JUHANDU_PUBLIC_HOST` to the proxy's public name; without it, the web app's API calls through that name are refused. [docs/SETUP.md](docs/SETUP.md#running-behind-a-reverse-proxy) shows the setup, and [SECURITY.md](SECURITY.md) has the details.

## What it does

```mermaid
flowchart TD
  Tick["tick"] --> Polling{"polling is already true?"}
  Polling -->|"yes"| Return["Return"]
  Polling -->|"no"| Lock["Set polling true"]
  Lock --> Ingest["Ingestor.pollDue"]
  Ingest --> Process["Processor.run<br/>Embed, resolve durations and evaluate rules"]
  Process --> Summaries["ItemSummarizer.run background<br/>When chat capability exists"]
  Summaries --> Stories["StoryBuilder.run background<br/>When provider, judge and embedder exist"]
  Stories --> Asks["PipeEngine.runAsks background"]
  Asks --> Proposals["Proposer.runIfVotesChanged background"]
  Proposals --> Promote["promoteDue"]
  Promote --> Due{"dailyBriefingDue?"}
  Due -->|"yes"| Brief["Briefer.build<br/>kind daily"]
  Due -->|"no"| Notify["Notifier.deliverDue"]
  Brief --> Notify
  Notify --> Unlock["finally sets polling false"]
  Connect["Connect screen saves settings"] --> Rewire["rewire<br/>Rebuild providers and Watch clients"]
  Rewire -->|"Schedule in 1 second"| Tick
  Rewire -->|"Schedule in 2 seconds"| Videos["readVideos<br/>Separate reading guard"]
  Videos --> Batch["VideoReader.run<br/>JUHANDU_VIDEO_BATCH defaults to 3"]
```

*Source of truth: `src/main.ts` and `src/pipeline/process.ts`. The tick resets its polling guard in a `finally`, so a failed stage cannot wedge it.*

### Feeds

Paste a feed address or a site address on the Reading screen. Juhandu looks for the site's advertised feed and then tries the usual paths such as `/feed`, `/rss.xml` and `/atom.xml`. A YouTube channel, `@handle` or playlist address becomes that channel's or playlist's video feed. Feeds are polled every 30 minutes with conditional requests. A feed that keeps failing is retried less often, down to once a day, and never sooner than the site's `Retry-After` asks.

A feed that needs a login can use a private link, a user name and password, a request header or a session cookie. The login is kept in the secret store, the database holds only a masked copy of the address, and the login is sent only to the site it was given for. The Feeds screen shows a lock on these feeds with Replace login and Remove login.

Every feed has a tier, public or private, which decides where its items may be sent (see Privacy below). Pick the tier and folder when adding a feed on Reading, and change them or the check interval with Edit on the Feeds screen, which labels private feeds. Items follow tier changes at once. OPML imports give their feeds one tier and keep their folders. `POST /api/sources` takes `tier` and `folder`, and `PATCH /api/sources/<id>` also takes `pollMinutes` (5 to 1440).

### Importing from another reader

The Feeds screen imports an OPML file from Inoreader or any reader that exports one, up to 2000 feeds. Folders come along, with nested folders joined by ` / `, and a preview lets you untick feeds and pick the tier for the whole import. Nothing is fetched during the import; the poller picks the new feeds up on its next rounds. Once they have come in, a catch-up step offers to build a briefing from everything unread and then to mark it all read. A feed whose address carries a login (a name and password before the host, or a query value under a name such as token, key, secret, auth, or session) comes in as a private link: it goes in the private tier whatever tier you picked, the feed list shows only its host, and the real address is kept in the secret store and never appears in the preview. If no secret store is set up, those feeds are skipped and the result says how many.

### Rules

A rule can hide an item, favor or demote it, or always show it. Its conditions can be keywords (any or all, over the title, text, or author), a regular expression, a domain (which also matches its subdomains), a YouTube video's length (shorter or longer than a number of minutes, in public feeds only), or a sentence the item should resemble, with optional examples and counter-examples. A rule applies to everything, to one folder, or to one feed. Hide always wins, an always-show rule overrides favor and demote, and enough demotion hides an item on its own. Regular expressions cannot use backreferences, lookahead, or lookbehind, and saving a rule with one shows which construct to remove.

Before a rule goes live you can preview it against up to 1000 items from the last 30 days. The preview uses the scope and kind currently set in the editor, so a rule limited to one feed or folder previews only that feed or folder. For a hide rule the preview also counts how many matches would be newly hidden, meaning matches that no rule hides already, including items you restored. A rule can also be tried quietly, which counts what it would match and changes nothing. Word lists and domain blocklists can be imported as rules: the domain importer reads bare domains, hosts-file lines, `||example.com^` and `*.example.com` entries, up to 20,000 of them. Hidden items go to the Filtered out screen, which names the rule that hid each one and has a Restore button. Each rule name is a link that opens the Rules screen at that rule's editor, and a rule that has since been deleted shows as plain text. Rules tried quietly leave items in Reading.

### Learning your taste

```mermaid
stateDiagram-v2
  state "Votes and reasons" as Votes
  state "Proposer draft" as Draft
  state "Back-test" as Backtest
  state "Pending suggestion on Rules" as Pending
  state "Rejected suggestion" as Rejected
  state "Learned rule in shadow" as Shadow
  state "Active learned rule" as Active
  [*] --> Votes
  Votes --> Draft: Same-sign evidence with chat and embeddings available
  Draft --> Backtest
  Backtest --> Pending: Draft passes
  Backtest --> Rejected: Draft fails
  Pending --> Rejected: User rejects
  Pending --> Shadow: User accepts
  Shadow --> Shadow: Record matches without applying the rule
  Shadow --> Active: promoteDue finds the meter met
  note left of Votes
    Taste orders the briefing and never hides alone
  end note
  note right of Shadow
    Count only votes after acceptance
    Narrow bar needs 30 votes and 95 percent agreement
    Wilson lower bound must reach 0.85
    Match rate at least 10 percent uses the broad bar
    Broad bar needs 50 votes and 98 percent agreement
    Wilson lower bound must reach 0.90
  end note
  note right of Active
    A stable 5 percent audit bypasses this rule
    block wins over pin
    pin wins over soft weights
  end note
```

*Source of truth: `src/proposals/proposer.ts`, `src/taste/meter.ts`, and `src/rules/rules.ts`. Automatic promotion also requires the Wilson lower-bound checks in `meter.ts`.*

Every item gets an embedding from your embedding model. Like or dislike an item and, if you want, add a one-line reason. Juhandu uses your votes to order the briefing; taste alone never hides anything. Now and then the Reading screen asks about an item the model is unsure of, at most three a day by default, and the Rules screen changes the number or switches it off.

When enough of your votes point the same way, a model drafts a rule from them, tests it against your past votes and offers it on the Rules screen. An accepted proposal is tried quietly until it passes a promotion meter: 30 votes at 95 percent agreement, or 50 votes at 98 percent for a rule that would match a tenth or more of your items. A live learned rule still lets 1 in 20 of its matches through so you can check it is still right. Proposals need both a chat model and an embedding model.

Juhandu also suggests a rule when 3 or more votes of the same kind (all likes or all dislikes) give the same reason, even if the votes are about unrelated topics. Reasons are grouped by meaning, so "too long" and "way too lengthy" count together, and the rule drafted from the items behind those votes is tested against all your past votes and the newest items before it appears in Suggested. Rejecting the suggestion stops those votes from being used for another one.

A collapsed section on the Rules screen groups your voted items by topic, and Reset on a topic clears only the votes in that topic and recalculates your taste scores right away without changing other votes or rules. A reset clears at most 500 votes, and you can undo the newest one for 7 days, except for items you have voted on again since.

### Summaries and stories

Each item that is shown gets a one-sentence summary of at most 240 characters, along with a quote from the item that backs it up. Juhandu checks the quote against the item's own text, and a summary whose quote is not found is marked unchecked. Item text that tries to give instructions to the model is flagged. An item with too little text to summarize shows its headline instead.

When several feeds carry the same story, Juhandu finds likely pairs by embedding similarity, asks the judge whether they are the same story, and merges them into one briefing entry with one line and links to every source.

### Briefings

A daily briefing is built once a day after the hour set by `JUHANDU_BRIEFING_HOUR` (7 by default, in the server's local time). It covers the last 24 hours of unread items, up to 12 per folder, with pinned items first, then by taste, then by time. The Briefing screen has Write my briefing for an on-demand one and Plain text for a Markdown copy. Briefings are stored. The catch-up briefing draws on everything unread, with no time window, and it lists up to 8 entries per folder.

### Pipes

The Pipes screen builds new feeds from your existing ones with a form. A pipe reads everything, one folder, one feed or another pipe, then runs steps in order: filter on a field, keep items newer than an age, remove duplicates by address or title, sort, limit (overall or per feed), find and replace, add a tag, use the summary as the text, and ask the model a yes or no question about each item (up to three questions per pipe). A pipe can be published as an Atom feed at `/pipes/<slug>.xml`, unless it reads a private feed.

### Delivery

The Connect screen sends the daily briefing by email, Telegram or Discord. Email goes through Juhandu's own SMTP client (STARTTLS on port 587 by default, or TLS, or none for a local relay), and it will not send a password over an unencrypted link to anything but this machine. Discord delivery either posts to a channel through a webhook or has a Discord bot send you a direct message. Items from private feeds are left out of every message by default; email can be told to include them, and Telegram and Discord never can. A failed send is retried up to three times. Only the latest daily briefing from the past 30 hours goes out automatically, and Send the latest briefing now sends one by hand.

### AI assistants

Juhandu has an MCP server so an AI assistant can read your briefing, items, feeds, rules and pipes. It answers at `/mcp` over HTTP, and `node src/mcp/stdio.ts` bridges it to assistants that speak MCP over standard input and output. The Connect screen can create an access token, which is shown once; once a token exists, every request must carry it. Without a token, the endpoint answers only programs on this machine, so a request through a proxy or one addressed to a name in `JUHANDU_PUBLIC_HOST` needs the token. Letting assistants vote, mark items read or build a briefing is off by default, and so is letting them see private feeds.

### Newsletters

Newsletters can arrive beside your feeds: a mail filter or other program pushes each one to Juhandu as JSON, and it lands in the Newsletters folder at the private tier. Juhandu never logs in to a mailbox.

### Videos

```mermaid
flowchart TD
  Loop["readVideos<br/>Own reading guard<br/>Batch defaults to 3"] --> Video{"Single YouTube video?"}
  Video -->|"no"| None["Store none"]
  Video -->|"yes"| Gemini{"Public video and Gemini ready?"}
  Gemini -->|"yes"| Url["GeminiUrlRung<br/>Read the video address"]
  Gemini -->|"no"| Captions["CaptionsRung<br/>yt-dlp captions and chat digest"]
  Url -->|"Success"| Save["Save video reading"]
  Url -->|"Failure or skip"| Captions
  Captions -->|"Success"| Save
  Captions -->|"Failure, skip or unavailable"| Local{"AppSideRung ready and<br/>an endpoint allowed?"}
  Local -->|"no"| Outcome["Store none or failed<br/>According to whether a rung was tried"]
  Local -->|"yes"| Duration{"Video exceeds 3600 seconds?"}
  Duration -->|"yes"| Outcome
  Duration -->|"no"| Extract["yt-dlp and ffmpeg<br/>Speech and/or frames"]
  Extract --> Endpoints["Allowed speech and/or vision endpoint"]
  Endpoints --> Digest["Merge timeline and digest transcript"]
  Digest -->|"Success"| Save
  Digest -->|"Failure"| Outcome
  Save --> Summary["ItemSummarizer reads the stored text"]
  Captions -.->|"NoEndpointError"| Queued["Leave work queued and stop this batch"]
  Digest -.->|"NoEndpointError"| Queued
```

*Source of truth: `src/video/setup.ts`, `src/video/reader.ts`, and `src/video/gemini.ts`. Gemini reads public videos only.*

For a single YouTube video, Juhandu reads the video before summarizing it, trying three ways in order. Gemini can read a public video from its address with your Google API key. The video's captions can be fetched with yt-dlp and digested by your chat model. Juhandu can also pull the audio and a few frames itself with yt-dlp and ffmpeg and send them to a speech server and a vision server you configure; this way skips videos over an hour long. The Connect screen sets up each way, tests it, and says why any of them is off.

### Watch

The Watch screen shows what to watch next from the shows you follow on Trakt. For each show it gives the next episode, such as S02E03 and its title, a progress bar of how many aired episodes you have seen, and either a note that the episode is out or a countdown to when it airs. Under each show are the services that carry it in your country, with the ones you subscribe to listed first, taken from TMDB's watch-provider data (which TMDB gets from JustWatch). Juhandu only reads from Trakt and never marks anything watched. On a phone, Watch is under More.

Signing in needs only a Trakt app's client id, and Juhandu never sees your Trakt password. To turn it on, create a Trakt app and, for where to watch, get a TMDB read token, as [the setup guide](docs/SETUP.md#watch-trakt-and-tmdb) describes.

### Teaching your own judge

Every yes or no, pick-one and rank decision a model makes is logged in the database with the question and the model that answered. The Connect screen's Teach your own judge section turns these logs and your votes into practice questions for training a small local judge, with one download for each kind of decision: whether two items are the same story, the questions your pipes ask, and whether you would want to read an item. Items from private feeds are left out of those downloads. [docs/SETUP.md](docs/SETUP.md) describes the file format.

### The web app

The screens are Briefing, Reading, Filtered out, Rules, Feeds, Pipes, Watch, and Connect. On a narrow screen a tab bar runs along the bottom with the rest under More. The theme follows the system, and a button switches between system, light and dark. The app installs from the browser, and offline it shows the last items and briefings it loaded, marked as a saved copy.

## Requirements

```mermaid
flowchart TD
  Browser["Browser or installed web app"] --> App["createApp<br/>One Node process<br/>web/ and HTTP API"]
  Stdio["node src/mcp/stdio.ts<br/>JSON-RPC bridge"] -->|"HTTP /mcp"| App
  App --> Store["Store<br/>juhandu.sqlite"]
  App --> Credentials["Credentials and secret store<br/>Feed logins and endpoint keys"]
  Credentials --> Sources["RSS, Atom, JSON, YouTube,<br/>iCalendar and discovered feeds"]
  Sources -->|"Poll results"| Store
  App --> Processing["Background tick<br/>Rules, summaries, stories and briefings"]
  Processing --> Store
  Processing --> Optional["Optional providers<br/>Chat, embeddings and judge"]
  App --> Video["VideoReader"]
  Video --> Tools["yt-dlp and ffmpeg"]
  Video --> VideoServices["Gemini, speech and vision endpoints"]
  App --> Notify["Notifier"]
  Notify --> Delivery["SMTP, Telegram and Discord"]
  App --> Watch["WatchService<br/>Read-only Trakt and TMDB clients"]
  App --> Settings["AppSettings<br/>Connect saves trigger rewire"]
  Settings --> Credentials
  Settings --> Optional
  Optional -->|"Chat capability absent"| Headlines["Briefings show headlines<br/>ItemSummarizer and StoryBuilder are absent"]
```

*Source of truth: `src/main.ts`, `src/api/server.ts`, and `src/mcp/stdio.ts`. Watch sends no data to a decision backend and writes nothing to Trakt.*

Juhandu needs Node 26 or newer. Node runs the TypeScript source directly by stripping the types, so there is no build step, and Juhandu has no runtime npm dependencies ([DEPENDENCIES.md](DEPENDENCIES.md) lists what it does use).

AI features need an embedding model and a chat model, on your own machine or behind an OpenAI-style API. The video reader can also use yt-dlp, ffmpeg, a Google API key for Gemini, a speech-to-text server and a vision server. All of these are optional.

## Getting started

```
git clone https://github.com/neostryder/juhandu.git
cd juhandu
pnpm start
```

Open http://127.0.0.1:8787 and add a feed from the Reading screen. Data goes in a `data` folder in the project unless `JUHANDU_DATA` names another one. `pnpm install` is needed only for the type checker.

Until its steps are done or it is hidden, a short Getting started list on the Briefing and Reading screens covers the first steps: add a feed, connect a chat model, set up video reading, and choose where the briefing goes. Each step links to the place that does it.

Juhandu also runs in Docker. From the project folder, this builds the image and starts it on http://127.0.0.1:8787:

```
docker compose up -d --build
```

[docs/SETUP.md](docs/SETUP.md#running-in-docker) covers settings, secrets, model servers on the host, video tools and upgrades for the container.

## Connecting models

The Connect screen connects models while Juhandu runs: it saves each key in the secret store, tests the connection, and applies the change without a restart. Environment variables work too, and they win over anything saved on the screen. To turn on the AI features that way, point `JUHANDU_EMBED_URL` and `JUHANDU_CHAT_URL` at any OpenAI-style embedding and chat endpoints, such as a model server running on this machine. The start-up log says which model adapter Juhandu chose, or that AI features are off. [docs/SETUP.md](docs/SETUP.md) lists every setting, explains the judges and the optional integrations, and covers secrets and the command-line tools.

## Privacy

```mermaid
flowchart TD
  Tier{"Source tier?"} -->|"public"| Public["Configured endpoints<br/>Gemini for public videos"]
  Tier -->|"private"| Private["Private item"]
  Private --> Gate{"EgressGate<br/>endpoint.local or endpoint name in<br/>JUHANDU_PRIVATE_ALLOW?"}
  Local["Loopback defaults to local<br/>_LOCAL or Connect can override<br/>Cogitator and typed servers count as local"] --> Gate
  Gate -->|"yes"| Send["Allowed endpoint"]
  Gate -->|"no"| Queue["Work waits for an allowed endpoint"]
  Private --> Reject["Gemini, Telegram and Discord<br/>Exclude private items"]
  Private --> Email{"Email includePrivate?"}
  Email -->|"true"| EmailSend["Email includes private items"]
  Email -->|"false"| Withhold["Delivery omits private items"]
  Private --> Pipes["Pipe reads private input<br/>Publication at /pipes/slug.xml is refused"]
  Private --> MCP{"MCP includePrivate grant?"}
  MCP -->|"true"| Expose["MCP includes private feeds"]
  MCP -->|"false"| Hide["MCP hides private feeds"]
  Private --> Export{"Practice export includePrivate?"}
  Export -->|"true"| PrivateExport["Export includes private rows"]
  Export -->|"false"| PublicExport["Export excludes private rows"]
```

*Source of truth: `src/models/egress.ts`, `src/notify/notifier.ts`, and `src/training/export.ts`. Embedding endpoints also need local eligibility when the provider is built.*

Every feed is public or private. Public items may go to any model endpoint you configure. Private items go only to endpoints on this machine and to endpoints you name in `JUHANDU_PRIVATE_ALLOW`. An endpoint counts as on this machine when its address is a loopback address, unless its `_LOCAL` variable or its switch on the Connect screen says otherwise. Cogitator and typed-decision servers are always treated as local, so point them only at machines you control. Gemini only ever sees public videos, and Telegram and Discord never receive private items.

The server contacts the feeds you subscribe to, YouTube when you add a channel or playlist, and the services you configure. The web page loads two fonts from Google Fonts, so your browser contacts fonts.googleapis.com and fonts.gstatic.com; without them the app falls back to fonts already on your device.

For the Watch screen, the server contacts api.trakt.tv and api.themoviedb.org, and your browser loads posters from Trakt's image host. Your Trakt sign-in is kept only in the secret store, nothing from Watch is sent to a model, and nothing is written back to Trakt.

## More

- [docs/SETUP.md](docs/SETUP.md): settings, models, judges, secrets and command-line tools.
- [SECURITY.md](SECURITY.md): what the server exposes and how to report a vulnerability.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to work on the code.
- [AI_USAGE_POLICY.md](AI_USAGE_POLICY.md): how AI is used to build Juhandu and what the running reader sends to models.
- [DEPENDENCIES.md](DEPENDENCIES.md): the development packages, optional programs and services.
- [CHANGELOG.md](CHANGELOG.md): what has changed.

## The name

Juhandu is a word coined from two Guarani roots, juhu ("to find") and andu ("to feel" or "to perceive"). Read together they mean roughly "find and perceive", which is the program's job with feeds: it finds the items and works out which ones matter. Guarani speakers do not use the word, and no Guarani speaker has checked it yet. If you speak Guarani and see a mistake, please open an issue.

## License

Juhandu is licensed under the GNU Affero General Public License, version 3 only. If you run a modified copy for other people over a network, you must offer those people the source code of your modified version.
