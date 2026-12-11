# Changelog

All notable changes to Juhandu are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project aims to follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Each new entry opens with `[Visible]` or `[Internal]`, and may add a category tag such as `[UI]`, `[Security]`, or `[Compatibility]`.

## [Unreleased]

### Added

- [Visible] [UI] **Rule links on the Filtered out screen.** Each rule named in an item's "Hidden by" line now links to the Rules screen, scrolls to that rule, and opens its editor. A rule that has since been deleted appears as plain text.
- [Visible] [UI] **Wider rule preview.** The rule editor's preview now checks up to 1000 items from the last 30 days instead of the newest 200, using the editor's current scope and kind. Hide rules also show how many matches would be newly hidden.
- [Visible] [UI] **Repeated vote reasons now produce suggested rules.** When 3 or more likes, or 3 or more dislikes, give the same reason, Juhandu drafts a filter rule from the items behind them, tests it against past votes and the newest items, and lists it in Suggested with the votes it is based on. Reasons are grouped by meaning, so differently worded reasons count together. Reasons from private feeds go to local models only.
- [Visible] [UI] **Rules can now reset what Juhandu learned about one topic.** A new collapsed section lists topics, and each row shows up to three item titles with the topic's liked and disliked counts. Reset asks for confirmation inline and clears only the votes in that topic, so rules and votes outside it stay as they are, and taste scores are recalculated right away. The newest reset can be undone for 7 days, except for items voted on again since. Topics with more than 500 votes have Reset disabled. Scripts get the same through `GET /api/taste/topics` and `POST /api/taste/reset`, with undo at `POST /api/taste/reset/<id>/undo`.
- [Visible] [UI] **Newsletters can arrive beside feeds through the mail door.** A mail filter or other program posts each message as JSON to `POST /inbound/mail` with a `jhm_` bearer token that you make, replace, or remove under Newsletter mail on the Connect screen, which also shows the last message time and today's count. Each newsletter becomes one source in the Newsletters folder at the private tier, and each issue becomes one item. A message already held answers 200 `{"inserted":false}`, so senders can retry safely. Bodies are capped at 2 MB and senders at 120 messages a minute.

### Changed

- [Internal] **Briefing delivery keeps background client diagnostics out of the server log.** The setup guide covers direct delivery by email, Telegram, and Discord.
- [Visible] [Compatibility] **Windows upgrades preserve launcher settings.** Reinstalling captures the previous default port, typed-server list or server-file reference, lane model, and embedding address, model, and tag. Fresh installs use 8787. Pass `-Port` to override the port. Set `JUHANDU_TYPED_CONFIG` or `JUHANDU_TYPED_URLS` and `JUHANDU_TYPED_LANE_MODEL` to replace the typed defaults, and include `typed` in `JUHANDU_JUDGE` with `-TypedActs` or `JUHANDU_TYPED_ACTS=1` to use its answers. Saved embedding settings take priority over migrated defaults. Set `JUHANDU_EMBED_URL`, `JUHANDU_EMBED_MODEL`, and `JUHANDU_EMBED_TAG` to override them.
- [Visible] **Briefing delivery reports a notice acknowledgment separately from a direct send.**

### Fixed

- [Visible] [Security] **Feed requests connect only to checked addresses.** A public feed cannot use a redirect or a discovered link to reach a private network by changing its DNS answer.
- [Visible] [Security] **SMTP authentication errors omit credentials and reply text.** The error names the failed step and gives the SMTP status code.
- [Visible] [Security] **The web server serves only shipped assets.** Docker excludes local environment files and configuration overrides from its build context.
- [Visible] **Automatic delivery finds the newest daily briefing even when newer manual briefings exist.**
- [Visible] **Backup restore checks the database before creating the destination.** Restore requires Node 26 or newer and a filesystem with hard links. An existing file is refused.

## [0.5.0] - 2026-10-22

### Changed

- [Visible] [Compatibility] **Juhandu now finds Cogitator's discovery file in `D:\Cogitator` before the older `%LOCALAPPDATA%\Cogitator` folder.** `JUHANDU_COGITATOR_HOME` names any other install folder and is checked first, so a later move needs a setting instead of an update.
- [Visible] [Compatibility] **Juhandu now waits out a Cogitator request that a person's own request pushed aside.** When Cogitator answers 503 with the code `preempted`, Juhandu waits the `Retry-After` time (20 seconds when there is none) and sends the same request again, for background work as well as interactive work. It does not count the wait as a failure, and after two minutes of it the work stays queued for the next cycle.
- [Visible] [Compatibility] **Juhandu no longer falls back to Cogitator's retired `embed` role.** Embeddings come from the `embed-gemma2` role only, so a gateway that has just the old role leaves embedding work queued instead of getting vectors from a model that is gone.
- [Visible] [Compatibility] **A plain embedding endpoint now defaults to the model name and tag `embeddinggemma-2`, where it used to default to Nomic.** An endpoint that still serves Nomic needs `JUHANDU_EMBED_MODEL` and `JUHANDU_EMBED_TAG` set to the old names, or its items are embedded again under the new tag.

## [0.4.0] - 2026-10-17

### Added

- [Visible] [UI] **Each feed has a tier, a folder, and a check interval, set when it is added and changeable later.** The add box on Reading has a Folder box and a menu for who may read the feed's text: Public lets a hosted model read it, and Private keeps it to local models. The Feeds screen labels private feeds and gives every feed an Edit control for its tier, its folder, and how often it is checked, anywhere from every 5 minutes to once a day. Items follow their feed's tier right away, so once a feed is private, hosted models stop seeing its text. In the API, `PATCH /api/sources/<id>` takes `folder`, `tier`, and `pollMinutes` (a whole number from 5 to 1440), and fields left out stay as they were.
- [Visible] [Compatibility] **An iCalendar (.ics) address can be added like any feed.** Each event becomes an item named after its summary, and the item's text holds the start time, the place, and the description. Start times with no zone are read as UTC. Items are dated when Juhandu fetched them, so an upcoming event shows up as new. Reminder (alarm) text is dropped, and only http and https event links are kept. A calendar address with a private token in it is added as a private link, so the token never ends up as an item link. Trakt's personal shows calendar is one that works.
- [Visible] [UI] **Rules can now match YouTube videos by length with the new Video length condition.** You set it to shorter or longer than a number of minutes, from 0.1 to 10080, so a hide rule for videos under 2 minutes keeps Shorts-length clips out of Reading. The condition works only on YouTube videos from public feeds, and it never matches items from a private feed, live streams, removed or private videos, or any video whose length cannot be found. A video whose length is not known yet stays undecided until a later check, and the rule preview counts only videos with a known length. Juhandu reads each length from the video's own page, or from the YouTube Data API when `JUHANDU_YOUTUBE_API_KEY` or the `youtube/key` secret is set, and `JUHANDU_DURATIONS=off` turns the lookups off. In the API the condition is `{"type":"duration","op":"under","seconds":120}`, or `"op":"over"` for longer videos.
- [Visible] [UI] **The new Watch screen shows the next episode to watch for each show you follow on Trakt.** Each show has its episode number and title, a progress bar of the aired episodes you have seen, a countdown when the episode is not out yet, and where to watch it in your country, with your own services first. Juhandu only reads from Trakt and never marks anything watched. The screen needs a Trakt app's client id in `JUHANDU_TRAKT_CLIENT_ID`, and where to watch also needs a TMDB read token in `JUHANDU_TMDB_READ_TOKEN`.

### Changed

- [Visible] [UI] **The open app checks for new items every five minutes instead of every minute when the browser asks to save data.**
- [Visible] [Security] **Regular expressions in rules and in pipe filter and rewrite steps cannot use backreferences, lookahead, or lookbehind.** Saving a rule or pipe with `\1`, `\k<name>`, `(?=...)`, `(?!...)`, `(?<=...)`, or `(?<!...)` fails with a message naming the construct, and a stored pattern that already uses one never matches. Every other pattern runs on a linear-time engine, so one with nested repeats such as `(a+)+$` finishes in milliseconds, and groups, alternation, character classes, and named groups work as before.
- [Visible] [Security] **Feed fetches now follow redirects one hop at a time, and a feed or site at a public address can no longer redirect a fetch to this machine or a private network.** The fetch stops with an error when a redirect points at loopback, 10.x, 172.16-31.x, 192.168.x, link-local addresses such as 169.254.x, shared 100.64.x, IPv6 local ranges, or names such as localhost, .local, .internal, or a bare single-word host, and when you add a page, links to those addresses on a public page are skipped during feed discovery. An address you type in yourself can still be on your own network, so feeds from a home server keep working, but only numeric addresses and those reserved names are checked, so a public name that resolves to a private address is not caught.
- [Visible] [Security] **Off-machine backups are encrypted before they leave the Docker host.** `scripts/backup-to-r2.sh` encrypts each copy with the passphrase in `JUHANDU_BACKUP_PASSPHRASE` and uploads it as a `.sqlite.gz.enc` file, and without a passphrase it stops before uploading anything unless `JUHANDU_BACKUP_ENCRYPT=off` is set. A restore reads both the encrypted backups and the older plain ones.
- [Visible] [Security] **A merged story line, the one summary shown for several items about the same story, is now private when any item in the story is private, even one already read or outside the briefing's time window.** Email, Telegram, and Discord digests and the MCP briefing leave the line out unless that channel allows private items, and the app still shows it. Briefings saved before this change treat every story line as private.
- [Visible] [Security] **The JSON API's Origin check now fills in the scheme's default port before comparing ports.** An Origin must use the port named in the Host, or port 80 or 443 when the Host names none, so a page at http://host no longer passes as the same site as a server on another port. The mark_read MCP tool no longer accepts item ids above 2147483648.
- [Visible] [Security] **Removing a stored secret reports an error when a source the app cannot change, such as an environment variable, still provides it.** Before, the secret looked removed while that source kept supplying it.
- [Visible] [Security] **The Jev gateway token can be kept in the secret store as `jev/gateway_token`.** It fills `JUHANDU_JEV_GATEWAY_TOKEN` when neither that variable nor `JUHANDU_JEV_GATEWAY_TOKEN_FILE` is set.
- [Visible] [Security] **Juhandu now refuses a feed address, a redirect, or a feed link found on a page when its host name resolves to a private or reserved address.** Before, only literal addresses such as 10.0.0.1 were refused, so a name like 10.0.0.1.nip.io or an internal hostname got through. A name that does not resolve still fails the usual way. An address that changes between the name lookup and the connection is not caught.
- [Visible] [Security] **The /mcp endpoint now rejects a request whose Origin is a local page on a different port from the server.** Before, any loopback Origin was accepted. A page on the server's own port still works, and so does a request with no Origin.
- [Visible] [Security] **The MCP list_rules tool now leaves out rules scoped to a private feed unless the MCP connection is allowed to see private feeds.** A rule like that names its feed and can quote the feed's text.
- [Visible] [Security] **A rule sentence drafted from your votes is now embedded at the private tier when any voted item behind it is private.** That sentence goes only to a private (local) embedding endpoint. Before, it was always embedded at the public tier.
- [Internal] [Security] **The XML parser no longer rescans its whole open-element stack for each closing tag that matches no open element.** A document with thousands of stray closing tags now parses in linear time.
- [Visible] [Security] **The embedding endpoint must be on this machine, because embeddings carry item text and rule sentences.** It counts as local at a loopback address or with `JUHANDU_EMBED_LOCAL=1`, and at any other address embeddings stay off and the start-up log says so.

## [0.3.0] - 2026-10-16

### Added

- [Visible] [UI] **Reading can be triaged by swipe or keyboard.** On a touch screen, swiping an item right Likes it and swiping left Dislikes it, and a swipe starts only on the card body, never on its buttons or links. On a keyboard, j and k move between items, l likes, d dislikes, o opens, and r refreshes. The shortcuts button in the Reading toolbar turns both the keys and the swipes off or back on.
- [Visible] [UI] **Pulling down at the top of Reading on a phone refreshes it.** While the app is open it also checks for new items every minute and shows a "N new. Show them" pill, so the list stays put under the item being read.
- [Visible] [UI] **The home-screen icon shows the unread count and has shortcuts.** On systems that support app badges, the installed icon carries the number of unread items. A long press on it opens Briefing, Reading, Filtered out, or Add a feed.
- [Visible] [UI] **Juhandu appears in the phone's share sheet.** Sharing a link to it opens Add a feed with the address already filled in.
- [Visible] [Compatibility] **The `jev` judge can send its requests through a Jev gateway.** With `JUHANDU_JEV_GATEWAY_URL` and `JUHANDU_JEV_GATEWAY_TOKEN` (or `JUHANDU_JEV_GATEWAY_TOKEN_FILE`) set, every Jev request goes to the gateway first, and private items are marked sensitive so the gateway keeps them off hosted Jev. A request goes straight to hosted Jev only when the gateway cannot be reached or fails on its own and a direct key is set, and never after the gateway refuses it. The gateway alone is enough to turn on the `jev` judge.
- [Visible] [Backup] **A nightly copy of the database can go to an S3-compatible bucket such as Cloudflare R2.** `scripts/backup-to-r2.sh` runs on the Docker host, takes a consistent copy while Juhandu keeps running, and can download the newest backup for a restore.

### Changed

- [Visible] [UI] **Reading shows 40 items at a time and loads more while scrolling.** The next 40 arrive as the list nears the bottom, and "That is everything." marks the end. Rows outside the screen are not drawn, so long lists scroll smoothly.
- [Visible] [UI] **The app opens faster.** The Rules, Feeds, Pipes, and Connect screens load when first opened, and they are fetched quietly in the background after start. The scripts the first screen needs are preloaded, and the web fonts no longer hold up the first paint.
- [Visible] [UI] **Every screen fits a phone without sideways scrolling.** The browser's own pull-to-refresh and bounce no longer compete with the app's, the tap highlight is gone, and the Getting started links are easier to tap.
- [Visible] [UI] **Juhandu has a new home-screen and browser-tab icon, a golden herald's horn with a burgundy banner.** The icon is a photographic image in 192 and 512 pixel sizes, with a separate maskable version that fits Android's circular and rounded crops, and it replaces the drawn seal icon and the script that generated it. A phone fetches a linked icon without the sign-in cookie, so behind an access proxy the old icon links got a login page back and the home screen showed a plain letter tile; the page now carries its small icons inside itself, so they always load.

- [Visible] [Compatibility] **Juhandu embeds text with EmbeddingGemma 2 through Cogitator's `embed-gemma2` role.** A gateway without that role gets the requests on its `embed` role (Nomic Embed Text v1.5), as before. Vectors from different models are never compared, so the first run after the upgrade embeds every item again in the background. Each item keeps its old vector until the new one is ready, and nothing waits on the work. Each model now gets the prefixes it was trained with: EmbeddingGemma 2 puts "title: none | text: " before items and "task: search result | query: " before rule sentences and examples, and other models keep "clustering: " for both. `JUHANDU_EMBED_DOC_PREFIX` and the new `JUHANDU_EMBED_QUERY_PREFIX` override them, and the new `JUHANDU_COGITATOR_EMBED_ROLE` names the role that embeds text. Two cutoffs moved so they let through about as many pairs as before. Two items now need a similarity of 0.82 (was 0.8) before the judge is asked whether they are the same story, set by `JUHANDU_MERGE_SIMILARITY`, and two voted items count as the same topic for rule proposals at 0.75 (was 0.72).

### Fixed

- [Visible] [Compatibility] **Embeddings answered by another machine in a Cogitator role's chain are accepted.** Cogitator can name the serving model with its machine attached, such as `embeddinggemma-2@alpha`, and Juhandu used to read that as a different model and discard the vectors. It now ignores the machine name.
- [Visible] [Compatibility] **A single private or restricted YouTube video no longer pauses Gemini for an hour.** When Google answers a video request with a 403, Juhandu checks the key with a plain request that names no video, and pauses Gemini only if that request is refused too; otherwise only that video is marked as one Gemini cannot read, and the next video goes to Gemini as usual. A 401 or an invalid-key 400 still pauses Gemini at once.
- [Visible] [Compatibility] **Screens loaded on demand now carry the version in their address.** Before this, an upgrade could leave a cache serving the old copy of a screen.
- [Visible] [Compatibility] **The home-screen manifest is now requested with the sign-in cookie.** Behind an access proxy, the phone now finds the app's name and icon instead of a login page.
- [Visible] [Security] **Assistant write tools only change items the assistant can read.** The vote_item and mark_read MCP tools leave items from private feeds untouched unless private feeds are turned on for the assistant.
- [Visible] [Security] **Rule proposal drafts go to the model at the private tier whenever they include a title from a private feed.** Every liked or disliked title in the request now sets the tier, where before only the items being clustered did.
- [Visible] [Security] **Removing a stored secret clears it from every backend, including an older key file kept beside the current store.** The removal reports an error if any backend could not delete the secret. Removing a feed deletes its stored login first and keeps the feed if that step fails, so the owner can retry.
- [Visible] [Security] **The JSON API now compares the port as well as the host name when it checks a request's Origin.** A request whose Origin names a different port than the Host it was sent to counts as cross-site, even when that host name is allowed. Setups behind a proxy on port 80 or 443 behave as before.

## [0.2.1] - 2026-10-10

### Fixed
- [Visible] [Compatibility] **Juhandu can use a Cogitator gateway on another machine.** Requests used to go to the loopback address in the gateway's discovery document and were refused, so items never got summaries. Juhandu now sends them to the host it reached the gateway at.

## [0.2.0] - 2026-10-10

### Added

- [Visible] **Juhandu can run in Docker with the included `Dockerfile` and `compose.yaml`.** The container runs as an unprivileged user, keeps the database and secrets in a data volume, reports its health from `/api/health`, and publishes the port on 127.0.0.1 only. The image includes yt-dlp for reading video captions, and building with `VIDEO_TOOLS=full` adds ffmpeg as well.
- [Visible] [UI] **The Connect screen sets up models and video reading, with a Test button for each.** Chat and embedding endpoints, Cogitator, the Gemini key, and the speech and vision servers can be saved without a restart. Keys go to the secret store, and an environment variable still wins over a saved value. When the Gemini key fails its Test, the card says so until a later Test passes or a new key is saved.
- [Visible] [UI] **A Getting started list on the Briefing and Reading screens tracks the first steps.** It covers adding a feed, connecting a chat model, setting up video reading, and choosing where the briefing goes, and links each step to its screen. Once hidden, it comes back from a button at the top of the Connect screen.
- [Visible] [UI] **Discord delivery can send the briefing as a direct message from a Discord bot.** The Discord card on the Connect screen chooses between posting to a channel through a webhook and a direct message, which needs the bot's token and your Discord user id. Both secrets can be saved, and only the chosen way's secret is used.
- [Visible] [UI] **Keyword and regular expression rules can search an item's link as well as its title, text, and author.** The rule editor has a link checkbox beside the other fields, so a regular expression on the link that matches `youtube.com/shorts/` hides YouTube Shorts.

### Changed

- [Visible] [UI] **The reasons a way of reading videos is off name the fix in plain words.** The Connect screen says when yt-dlp or ffmpeg is missing and how to add it, in Docker or on the host.
- [Visible] [UI] **Small text on several screens is larger, and the light theme's dim accent and the pressed toolbar buttons meet WCAG AA contrast.**

### Fixed

- [Visible] **A new release shows up on the first load, even behind a caching proxy.** Script and stylesheet addresses carry a fingerprint of the app's files, the page is checked with the server on every load, and the offline copy is rebuilt for each release.
- [Visible] [Security] **The MCP endpoint no longer treats a request through a proxy as local.** Without an access token, a request that carries a proxy header such as `X-Forwarded-For` or `Cf-Connecting-Ip`, or that is addressed to a name in `JUHANDU_PUBLIC_HOST`, is refused.
- [Visible] **A Gemini key that Google reports as invalid pauses Gemini for an hour, as a refused key already did.** An invalid key used to be tried again on every video.
- [Visible] [UI] **The AI assistants section describes what assistants can do with the switches as they are set.** It used to say assistants could only read, even when changes were switched on.
- [Visible] [API] **Paging the reading list with `before` (and the MCP tool's `before_id`) now visits every item once.** Pages used to repeat or skip items when published dates and item ids disagreed, as with a feed that backfills older posts. An id that does not exist now returns an empty page instead of the first page again.
- [Visible] [Security] **OPML import no longer stores a login found inside a feed address in the clear.** An address with a name and password before the host, or a query value such as `token` or `key`, is now added as a masked private link with the real address in the secret store, the same as adding one by hand. Without a secret store, those feeds are left out and the import result says how many.

## [0.1.0] - 2026-10-09

### Added

- [Visible] [Security] **The server listens on 127.0.0.1 by default and warns at start-up when it is set to listen anywhere else.** Juhandu has no sign-in, so the warning recommends a reverse proxy with authentication.
- [Visible] [Security] **The API refuses requests from other sites, requests addressed to unexpected host names, and bodies that are not JSON.** Only this machine's own names and those in `JUHANDU_PUBLIC_HOST` are answered, which blocks web pages and DNS rebinding from using it through your browser, so a reverse proxy with a public name needs that name in `JUHANDU_PUBLIC_HOST`.
- [Visible] [UI] **A web app with seven screens: Briefing, Reading, Filtered out, Rules, Feeds, Pipes, and Connect.** It follows the system's light or dark theme, shows a tab bar on phones, installs from the browser, and shows the last loaded items and briefings when offline.
- [Visible] **Feeds can be added by feed address, site address or YouTube address.** Juhandu reads RSS, Atom, RDF and JSON Feed, finds a site's feed on its own, and polls each feed every 30 minutes, backing off when a feed keeps failing.
- [Visible] **Each feed has a tier, public or private, and can sit in a folder.** Private items go only to model endpoints on the same machine or to endpoints listed in `JUHANDU_PRIVATE_ALLOW`.
- [Visible] [Security] **Feeds can use a private link, a user name and password, a request header or a session cookie to log in.** Logins are kept in the secret store and sent only to the site they were given for.
- [Visible] **OPML files from Inoreader or any other reader can be imported with their folders.** A preview comes first, and a catch-up step afterwards builds a briefing from everything unread and offers to mark it all read.
- [Visible] [UI] **Rules can hide, favor, demote or always show items.** Conditions cover keywords, regular expressions, domains and resemblance to a written sentence, a rule can be tried quietly before it acts, and a preview shows what a draft rule would catch among recent items.
- [Visible] **Word lists and domain blocklists can be imported as rules.** The domain importer reads bare domains, hosts-file lines and adblock-style entries.
- [Visible] [UI] **Hidden items appear on the Filtered out screen with the rule that hid them and a Restore button.**
- [Visible] **Likes and dislikes, with an optional one-line reason, teach Juhandu your taste.** Taste orders the briefing and never hides an item by itself.
- [Visible] **The Reading screen sometimes asks about an item the model is unsure of.** It asks at most three times a day by default, and the Rules screen changes the number or switches it off.
- [Visible] **A model proposes rules from groups of similar votes.** An accepted rule is tried quietly until it passes a promotion meter, and a live learned rule still lets 1 in 20 of its matches through as a check.
- [Visible] **Each shown item gets a one-sentence summary backed by a quote from the item.** The quote is checked against the item's text, a summary whose quote is not found is marked unchecked, and an item too short to summarize shows its headline.
- [Visible] **The same story from several feeds is merged into one briefing entry with one line and links to every source.**
- [Visible] **A daily briefing is built each morning after the hour set by `JUHANDU_BRIEFING_HOUR`.** Briefings are stored, can also be written on demand, and have a plain text view.
- [Visible] [UI] **Pipes build new feeds from existing ones with a form.** Steps filter, keep recent items, remove duplicates, sort, limit, find and replace, tag, use the summary and ask the model a yes or no question, and a pipe can be published as an Atom feed.
- [Visible] [Compatibility] **AI features work with any OpenAI-style embedding and chat endpoint, or with Cogitator, an optional local model host.** Without a model, the reader, the rules that need no model, headline briefings and pipes keep working.
- [Visible] **Yes or no, pick-one and rank decisions go through a chain of judges, and every decision is logged.** The chat model judges by default. A typed-decision server you run yourself, or the hosted Jev service, can take over or just log its answers for comparison.
- [Visible] **Videos are read before they are summarized.** Gemini reads public videos by address, captions are fetched with yt-dlp, and the app can send a video's audio and frames to a speech server and a vision server you configure.
- [Visible] **The daily briefing can be sent by email, Telegram and Discord, with retries.** Private items are left out by default, and Telegram and Discord never receive them.
- [Visible] [Security] **An MCP server lets an AI assistant read the briefing, items, feeds, rules and pipes.** Writes and private feeds are off by default, an access token can be required, and `node src/mcp/stdio.ts` connects assistants that use standard input and output.
- [Visible] **The Teach your own judge section on the Connect screen turns your votes and logged decisions into practice questions.** Each JSONL row is labeled by your vote, the Jev answer or a typed server's answer. Private items are left out, and `node src/training/cli.ts` exports the same rows from the command line.
- [Visible] [Security] **Secrets live in a secret store that reads environment variables, Bitwarden Secrets Manager, the operating system's credential store or a folder of files.** They never reach the database, the API or the log, and `node src/secrets/cli.ts` manages them from the command line.
# Changelog

All notable changes to Juhandu are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project aims to follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Configured briefing channels send a tier 4 item-count receipt to Cresset first and use direct delivery only if Cresset does not acknowledge it. Mode `both` behaves like `cresset`. Private-feed email uses SMTP alone.

- [Visible] [UI] **Rule links on the Filtered out screen.** Each rule named in an item's "Hidden by" line now links to the Rules screen, scrolls to that rule, and opens its editor. A rule that has since been deleted appears as plain text.
- [Visible] [UI] **Wider rule preview.** The rule editor's preview now checks up to 1000 items from the last 30 days instead of the newest 200, using the editor's current scope and kind. Hide rules also show how many matches would be newly hidden.
- [Visible] [UI] **Repeated vote reasons now produce suggested rules.** When 3 or more likes, or 3 or more dislikes, give the same reason, Juhandu drafts a filter rule from the items behind them, tests it against past votes and the newest items, and lists it in Suggested with the votes it is based on. Reasons are grouped by meaning, so differently worded reasons count together. Reasons from private feeds go to local models only.
- [Visible] [UI] **Rules can now reset what Juhandu learned about one topic.** A new collapsed section lists topics, and each row shows up to three item titles with the topic's liked and disliked counts. Reset asks for confirmation inline and clears only the votes in that topic, so rules and votes outside it stay as they are, and taste scores are recalculated right away. The newest reset can be undone for 7 days, except for items voted on again since. Topics with more than 500 votes have Reset disabled. Scripts get the same through `GET /api/taste/topics` and `POST /api/taste/reset`, with undo at `POST /api/taste/reset/<id>/undo`.
- [Visible] [UI] **Newsletters can arrive beside feeds through the mail door.** A mail filter or other program posts each message as JSON to `POST /inbound/mail` with a `jhm_` bearer token that you make, replace, or remove under Newsletter mail on the Connect screen, which also shows the last message time and today's count. Each newsletter becomes one source in the Newsletters folder at the private tier, and each issue becomes one item. A message already held answers 200 `{"inserted":false}`, so senders can retry safely. Bodies are capped at 2 MB and senders at 120 messages a minute.

### Fixed

- [Visible] [Compatibility] **The status screen now checks a Cogitator gateway on another machine instead of the Juhandu machine itself.** If the gateway advertised a local address such as localhost, a 127.x.x.x address, 0.0.0.0, or ::1, model requests reached the right host, but the health check probed that local address on the Juhandu machine. Health checks now go to the host Juhandu reached, with any different port the gateway advertises and any path prefix on the address Juhandu used, such as /cogitator. Gateways with non-local addresses and gateways on the Juhandu machine work as before.

## [0.5.0] - 2026-10-22

### Changed

- [Visible] [Compatibility] **Juhandu now finds Cogitator's discovery file in `D:\Cogitator` before the older `%LOCALAPPDATA%\Cogitator` folder.** `JUHANDU_COGITATOR_HOME` names any other install folder and is checked first, so a later move needs a setting instead of an update.
- [Visible] [Compatibility] **Juhandu now waits out a Cogitator request that a person's own request pushed aside.** When Cogitator answers 503 with the code `preempted`, Juhandu waits the `Retry-After` time (20 seconds when there is none) and sends the same request again, for background work as well as interactive work. It does not count the wait as a failure, and after two minutes of it the work stays queued for the next cycle.
- [Visible] [Compatibility] **Juhandu no longer falls back to Cogitator's retired `embed` role.** Embeddings come from the `embed-gemma2` role only, so a gateway that has just the old role leaves embedding work queued instead of getting vectors from a model that is gone.
- [Visible] [Compatibility] **A plain embedding endpoint now defaults to the model name and tag `embeddinggemma-2`, where it used to default to Nomic.** An endpoint that still serves Nomic needs `JUHANDU_EMBED_MODEL` and `JUHANDU_EMBED_TAG` set to the old names, or its items are embedded again under the new tag.

## [0.4.0] - 2026-10-17

### Added

- [Visible] [UI] **Each feed has a tier, a folder, and a check interval, set when it is added and changeable later.** The add box on Reading has a Folder box and a menu for who may read the feed's text: Public lets a hosted model read it, and Private keeps it to local models. The Feeds screen labels private feeds and gives every feed an Edit control for its tier, its folder, and how often it is checked, anywhere from every 5 minutes to once a day. Items follow their feed's tier right away, so once a feed is private, hosted models stop seeing its text. In the API, `PATCH /api/sources/<id>` takes `folder`, `tier`, and `pollMinutes` (a whole number from 5 to 1440), and fields left out stay as they were.
- [Visible] [Compatibility] **An iCalendar (.ics) address can be added like any feed.** Each event becomes an item named after its summary, and the item's text holds the start time, the place, and the description. Start times with no zone are read as UTC. Items are dated when Juhandu fetched them, so an upcoming event shows up as new. Reminder (alarm) text is dropped, and only http and https event links are kept. A calendar address with a private token in it is added as a private link, so the token never ends up as an item link. Trakt's personal shows calendar is one that works.
- [Visible] [UI] **Rules can now match YouTube videos by length with the new Video length condition.** You set it to shorter or longer than a number of minutes, from 0.1 to 10080, so a hide rule for videos under 2 minutes keeps Shorts-length clips out of Reading. The condition works only on YouTube videos from public feeds, and it never matches items from a private feed, live streams, removed or private videos, or any video whose length cannot be found. A video whose length is not known yet stays undecided until a later check, and the rule preview counts only videos with a known length. Juhandu reads each length from the video's own page, or from the YouTube Data API when `JUHANDU_YOUTUBE_API_KEY` or the `youtube/key` secret is set, and `JUHANDU_DURATIONS=off` turns the lookups off. In the API the condition is `{"type":"duration","op":"under","seconds":120}`, or `"op":"over"` for longer videos.
- [Visible] [UI] **The new Watch screen shows the next episode to watch for each show you follow on Trakt.** Each show has its episode number and title, a progress bar of the aired episodes you have seen, a countdown when the episode is not out yet, and where to watch it in your country, with your own services first. Juhandu only reads from Trakt and never marks anything watched. The screen needs a Trakt app's client id in `JUHANDU_TRAKT_CLIENT_ID`, and where to watch also needs a TMDB read token in `JUHANDU_TMDB_READ_TOKEN`.

### Changed

- [Visible] [UI] **The open app checks for new items every five minutes instead of every minute when the browser asks to save data.**
- [Visible] [Security] **Regular expressions in rules and in pipe filter and rewrite steps cannot use backreferences, lookahead, or lookbehind.** Saving a rule or pipe with `\1`, `\k<name>`, `(?=...)`, `(?!...)`, `(?<=...)`, or `(?<!...)` fails with a message naming the construct, and a stored pattern that already uses one never matches. Every other pattern runs on a linear-time engine, so one with nested repeats such as `(a+)+$` finishes in milliseconds, and groups, alternation, character classes, and named groups work as before.
- [Visible] [Security] **Feed fetches now follow redirects one hop at a time, and a feed or site at a public address can no longer redirect a fetch to this machine or a private network.** The fetch stops with an error when a redirect points at loopback, 10.x, 172.16-31.x, 192.168.x, link-local addresses such as 169.254.x, shared 100.64.x, IPv6 local ranges, or names such as localhost, .local, .internal, or a bare single-word host, and when you add a page, links to those addresses on a public page are skipped during feed discovery. An address you type in yourself can still be on your own network, so feeds from a home server keep working, but only numeric addresses and those reserved names are checked, so a public name that resolves to a private address is not caught.
- [Visible] [Security] **Off-machine backups are encrypted before they leave the Docker host.** `scripts/backup-to-r2.sh` encrypts each copy with the passphrase in `JUHANDU_BACKUP_PASSPHRASE` and uploads it as a `.sqlite.gz.enc` file, and without a passphrase it stops before uploading anything unless `JUHANDU_BACKUP_ENCRYPT=off` is set. A restore reads both the encrypted backups and the older plain ones.
- [Visible] [Security] **A merged story line, the one summary shown for several items about the same story, is now private when any item in the story is private, even one already read or outside the briefing's time window.** Email, Telegram, and Discord digests and the MCP briefing leave the line out unless that channel allows private items, and the app still shows it. Briefings saved before this change treat every story line as private.
- [Visible] [Security] **The JSON API's Origin check now fills in the scheme's default port before comparing ports.** An Origin must use the port named in the Host, or port 80 or 443 when the Host names none, so a page at http://host no longer passes as the same site as a server on another port. The mark_read MCP tool no longer accepts item ids above 2147483648.
- [Visible] [Security] **Removing a stored secret reports an error when a source the app cannot change, such as an environment variable, still provides it.** Before, the secret looked removed while that source kept supplying it.
- [Visible] [Security] **The Jev gateway token can be kept in the secret store as `jev/gateway_token`.** It fills `JUHANDU_JEV_GATEWAY_TOKEN` when neither that variable nor `JUHANDU_JEV_GATEWAY_TOKEN_FILE` is set.
- [Visible] [Security] **Juhandu now refuses a feed address, a redirect, or a feed link found on a page when its host name resolves to a private or reserved address.** Before, only literal addresses such as 10.0.0.1 were refused, so a name like 10.0.0.1.nip.io or an internal hostname got through. A name that does not resolve still fails the usual way. An address that changes between the name lookup and the connection is not caught.
- [Visible] [Security] **The /mcp endpoint now rejects a request whose Origin is a local page on a different port from the server.** Before, any loopback Origin was accepted. A page on the server's own port still works, and so does a request with no Origin.
- [Visible] [Security] **The MCP list_rules tool now leaves out rules scoped to a private feed unless the MCP connection is allowed to see private feeds.** A rule like that names its feed and can quote the feed's text.
- [Visible] [Security] **A rule sentence drafted from your votes is now embedded at the private tier when any voted item behind it is private.** That sentence goes only to a private (local) embedding endpoint. Before, it was always embedded at the public tier.
- [Internal] [Security] **The XML parser no longer rescans its whole open-element stack for each closing tag that matches no open element.** A document with thousands of stray closing tags now parses in linear time.
- [Visible] [Security] **The embedding endpoint must be on this machine, because embeddings carry item text and rule sentences.** It counts as local at a loopback address or with `JUHANDU_EMBED_LOCAL=1`, and at any other address embeddings stay off and the start-up log says so.

## [0.3.0] - 2026-10-16

### Added

- [Visible] [UI] **Reading can be triaged by swipe or keyboard.** On a touch screen, swiping an item right Likes it and swiping left Dislikes it, and a swipe starts only on the card body, never on its buttons or links. On a keyboard, j and k move between items, l likes, d dislikes, o opens, and r refreshes. The shortcuts button in the Reading toolbar turns both the keys and the swipes off or back on.
- [Visible] [UI] **Pulling down at the top of Reading on a phone refreshes it.** While the app is open it also checks for new items every minute and shows a "N new. Show them" pill, so the list stays put under the item being read.
- [Visible] [UI] **The home-screen icon shows the unread count and has shortcuts.** On systems that support app badges, the installed icon carries the number of unread items. A long press on it opens Briefing, Reading, Filtered out, or Add a feed.
- [Visible] [UI] **Juhandu appears in the phone's share sheet.** Sharing a link to it opens Add a feed with the address already filled in.
- [Visible] [Compatibility] **The `jev` judge can send its requests through an Augur Jev gateway.** With `JUHANDU_JEV_GATEWAY_URL` and `JUHANDU_JEV_GATEWAY_TOKEN` (or `JUHANDU_JEV_GATEWAY_TOKEN_FILE`) set, every Jev request goes to the gateway first, and private items are marked sensitive so the gateway keeps them off hosted Jev. A request goes straight to hosted Jev only when the gateway cannot be reached or fails on its own and a direct key is set, and never after the gateway refuses it. The gateway alone is enough to turn on the `jev` judge.
- [Visible] [Backup] **A nightly copy of the database can go to an S3-compatible bucket such as Cloudflare R2.** `scripts/backup-to-r2.sh` runs on the Docker host, takes a consistent copy while Juhandu keeps running, and can download the newest backup for a restore.

### Changed

- [Visible] [UI] **Reading shows 40 items at a time and loads more while scrolling.** The next 40 arrive as the list nears the bottom, and "That is everything." marks the end. Rows outside the screen are not drawn, so long lists scroll smoothly.
- [Visible] [UI] **The app opens faster.** The Rules, Feeds, Pipes, and Connect screens load when first opened, and they are fetched quietly in the background after start. The scripts the first screen needs are preloaded, and the web fonts no longer hold up the first paint.
- [Visible] [UI] **Every screen fits a phone without sideways scrolling.** The browser's own pull-to-refresh and bounce no longer compete with the app's, the tap highlight is gone, and the Getting started links are easier to tap.
- [Visible] [UI] **Juhandu has a new home-screen and browser-tab icon, a golden herald's horn with a burgundy banner.** The icon is a photographic image in 192 and 512 pixel sizes, with a separate maskable version that fits Android's circular and rounded crops, and it replaces the drawn seal icon and the script that generated it. A phone fetches a linked icon without the sign-in cookie, so behind an access proxy the old icon links got a login page back and the home screen showed a plain letter tile; the page now carries its small icons inside itself, so they always load.

- [Visible] [Compatibility] **Juhandu embeds text with EmbeddingGemma 2 through Cogitator's `embed-gemma2` role.** A gateway without that role gets the requests on its `embed` role (Nomic Embed Text v1.5), as before. Vectors from different models are never compared, so the first run after the upgrade embeds every item again in the background. Each item keeps its old vector until the new one is ready, and nothing waits on the work. Each model now gets the prefixes it was trained with: EmbeddingGemma 2 puts "title: none | text: " before items and "task: search result | query: " before rule sentences and examples, and other models keep "clustering: " for both. `JUHANDU_EMBED_DOC_PREFIX` and the new `JUHANDU_EMBED_QUERY_PREFIX` override them, and the new `JUHANDU_COGITATOR_EMBED_ROLE` names the role that embeds text. Two cutoffs moved so they let through about as many pairs as before. Two items now need a similarity of 0.82 (was 0.8) before the judge is asked whether they are the same story, set by `JUHANDU_MERGE_SIMILARITY`, and two voted items count as the same topic for rule proposals at 0.75 (was 0.72).

### Fixed

- [Visible] [Compatibility] **Embeddings answered by another machine in a Cogitator role's chain are accepted.** Cogitator can name the serving model with its machine attached, such as `embeddinggemma-2@bilbo`, and Juhandu used to read that as a different model and discard the vectors. It now ignores the machine name.
- [Visible] [Compatibility] **A single private or restricted YouTube video no longer pauses Gemini for an hour.** When Google answers a video request with a 403, Juhandu checks the key with a plain request that names no video, and pauses Gemini only if that request is refused too; otherwise only that video is marked as one Gemini cannot read, and the next video goes to Gemini as usual. A 401 or an invalid-key 400 still pauses Gemini at once.
- [Visible] [Compatibility] **Screens loaded on demand now carry the version in their address.** Before this, an upgrade could leave a cache serving the old copy of a screen.
- [Visible] [Compatibility] **The home-screen manifest is now requested with the sign-in cookie.** Behind an access proxy, the phone now finds the app's name and icon instead of a login page.
- [Visible] [Security] **Assistant write tools only change items the assistant can read.** The vote_item and mark_read MCP tools leave items from private feeds untouched unless private feeds are turned on for the assistant.
- [Visible] [Security] **Rule proposal drafts go to the model at the private tier whenever they include a title from a private feed.** Every liked or disliked title in the request now sets the tier, where before only the items being clustered did.
- [Visible] [Security] **Removing a stored secret clears it from every backend, including an older key file kept beside the current store.** The removal reports an error if any backend could not delete the secret. Removing a feed deletes its stored login first and keeps the feed if that step fails, so the owner can retry.
- [Visible] [Security] **The JSON API now compares the port as well as the host name when it checks a request's Origin.** A request whose Origin names a different port than the Host it was sent to counts as cross-site, even when that host name is allowed. Setups behind a proxy on port 80 or 443 behave as before.

## [0.2.1] - 2026-10-10

### Fixed
- [Visible] [Compatibility] **Juhandu can use a Cogitator gateway on another machine.** Requests used to go to the loopback address in the gateway's discovery document and were refused, so items never got summaries. Juhandu now sends them to the host it reached the gateway at.

## [0.2.0] - 2026-10-10

### Added

- [Visible] **Juhandu can run in Docker with the included `Dockerfile` and `compose.yaml`.** The container runs as an unprivileged user, keeps the database and secrets in a data volume, reports its health from `/api/health`, and publishes the port on 127.0.0.1 only. The image includes yt-dlp for reading video captions, and building with `VIDEO_TOOLS=full` adds ffmpeg as well.
- [Visible] [UI] **The Connect screen sets up models and video reading, with a Test button for each.** Chat and embedding endpoints, Cogitator, the Gemini key, and the speech and vision servers can be saved without a restart. Keys go to the secret store, and an environment variable still wins over a saved value. When the Gemini key fails its Test, the card says so until a later Test passes or a new key is saved.
- [Visible] [UI] **A Getting started list on the Briefing and Reading screens tracks the first steps.** It covers adding a feed, connecting a chat model, setting up video reading, and choosing where the briefing goes, and links each step to its screen. Once hidden, it comes back from a button at the top of the Connect screen.
- [Visible] [UI] **Discord delivery can send the briefing as a direct message from a Discord bot.** The Discord card on the Connect screen chooses between posting to a channel through a webhook and a direct message, which needs the bot's token and your Discord user id. Both secrets can be saved, and only the chosen way's secret is used.
- [Visible] [UI] **Keyword and regular expression rules can search an item's link as well as its title, text, and author.** The rule editor has a link checkbox beside the other fields, so a regular expression on the link that matches `youtube.com/shorts/` hides YouTube Shorts.

### Changed

- [Visible] [UI] **The reasons a way of reading videos is off name the fix in plain words.** The Connect screen says when yt-dlp or ffmpeg is missing and how to add it, in Docker or on the host.
- [Visible] [UI] **Small text on several screens is larger, and the light theme's dim accent and the pressed toolbar buttons meet WCAG AA contrast.**

### Fixed

- [Visible] **A new release shows up on the first load, even behind a caching proxy.** Script and stylesheet addresses carry a fingerprint of the app's files, the page is checked with the server on every load, and the offline copy is rebuilt for each release.
- [Visible] [Security] **The MCP endpoint no longer treats a request through a proxy as local.** Without an access token, a request that carries a proxy header such as `X-Forwarded-For` or `Cf-Connecting-Ip`, or that is addressed to a name in `JUHANDU_PUBLIC_HOST`, is refused.
- [Visible] **A Gemini key that Google reports as invalid pauses Gemini for an hour, as a refused key already did.** An invalid key used to be tried again on every video.
- [Visible] [UI] **The AI assistants section describes what assistants can do with the switches as they are set.** It used to say assistants could only read, even when changes were switched on.
- [Visible] [API] **Paging the reading list with `before` (and the MCP tool's `before_id`) now visits every item once.** Pages used to repeat or skip items when published dates and item ids disagreed, as with a feed that backfills older posts. An id that does not exist now returns an empty page instead of the first page again.
- [Visible] [Security] **OPML import no longer stores a login found inside a feed address in the clear.** An address with a name and password before the host, or a query value such as `token` or `key`, is now added as a masked private link with the real address in the secret store, the same as adding one by hand. Without a secret store, those feeds are left out and the import result says how many.

## [0.1.0] - 2026-10-09

### Added

- [Visible] [Security] **The server listens on 127.0.0.1 by default and warns at start-up when it is set to listen anywhere else.** Juhandu has no sign-in, so the warning recommends a reverse proxy with authentication.
- [Visible] [Security] **The API refuses requests from other sites, requests addressed to unexpected host names, and bodies that are not JSON.** Only this machine's own names and those in `JUHANDU_PUBLIC_HOST` are answered, which blocks web pages and DNS rebinding from using it through your browser, so a reverse proxy with a public name needs that name in `JUHANDU_PUBLIC_HOST`.
- [Visible] [UI] **A web app with seven screens: Briefing, Reading, Filtered out, Rules, Feeds, Pipes, and Connect.** It follows the system's light or dark theme, shows a tab bar on phones, installs from the browser, and shows the last loaded items and briefings when offline.
- [Visible] **Feeds can be added by feed address, site address or YouTube address.** Juhandu reads RSS, Atom, RDF and JSON Feed, finds a site's feed on its own, and polls each feed every 30 minutes, backing off when a feed keeps failing.
- [Visible] **Each feed has a tier, public or private, and can sit in a folder.** Private items go only to model endpoints on the same machine or to endpoints listed in `JUHANDU_PRIVATE_ALLOW`.
- [Visible] [Security] **Feeds can use a private link, a user name and password, a request header or a session cookie to log in.** Logins are kept in the secret store and sent only to the site they were given for.
- [Visible] **OPML files from Inoreader or any other reader can be imported with their folders.** A preview comes first, and a catch-up step afterwards builds a briefing from everything unread and offers to mark it all read.
- [Visible] [UI] **Rules can hide, favor, demote or always show items.** Conditions cover keywords, regular expressions, domains and resemblance to a written sentence, a rule can be tried quietly before it acts, and a preview shows what a draft rule would catch among recent items.
- [Visible] **Word lists and domain blocklists can be imported as rules.** The domain importer reads bare domains, hosts-file lines and adblock-style entries.
- [Visible] [UI] **Hidden items appear on the Filtered out screen with the rule that hid them and a Restore button.**
- [Visible] **Likes and dislikes, with an optional one-line reason, teach Juhandu your taste.** Taste orders the briefing and never hides an item by itself.
- [Visible] **The Reading screen sometimes asks about an item the model is unsure of.** It asks at most three times a day by default, and the Rules screen changes the number or switches it off.
- [Visible] **A model proposes rules from groups of similar votes.** An accepted rule is tried quietly until it passes a promotion meter, and a live learned rule still lets 1 in 20 of its matches through as a check.
- [Visible] **Each shown item gets a one-sentence summary backed by a quote from the item.** The quote is checked against the item's text, a summary whose quote is not found is marked unchecked, and an item too short to summarize shows its headline.
- [Visible] **The same story from several feeds is merged into one briefing entry with one line and links to every source.**
- [Visible] **A daily briefing is built each morning after the hour set by `JUHANDU_BRIEFING_HOUR`.** Briefings are stored, can also be written on demand, and have a plain text view.
- [Visible] [UI] **Pipes build new feeds from existing ones with a form.** Steps filter, keep recent items, remove duplicates, sort, limit, find and replace, tag, use the summary and ask the model a yes or no question, and a pipe can be published as an Atom feed.
- [Visible] [Compatibility] **AI features work with any OpenAI-style embedding and chat endpoint, or with Cogitator, an optional local model host.** Without a model, the reader, the rules that need no model, headline briefings and pipes keep working.
- [Visible] **Yes or no, pick-one and rank decisions go through a chain of judges, and every decision is logged.** The chat model judges by default. A typed-decision server you run yourself, or the hosted Jev service, can take over or just log its answers for comparison.
- [Visible] **Videos are read before they are summarized.** Gemini reads public videos by address, captions are fetched with yt-dlp, and the app can send a video's audio and frames to a speech server and a vision server you configure.
- [Visible] **The daily briefing can be sent by email, Telegram and Discord, with retries.** Private items are left out by default, and Telegram and Discord never receive them.
- [Visible] [Security] **An MCP server lets an AI assistant read the briefing, items, feeds, rules and pipes.** Writes and private feeds are off by default, an access token can be required, and `node src/mcp/stdio.ts` connects assistants that use standard input and output.
- [Visible] **The Teach your own judge section on the Connect screen turns your votes and logged decisions into practice questions.** Each JSONL row is labeled by your vote, the Jev answer or a typed server's answer. Private items are left out, and `node src/training/cli.ts` exports the same rows from the command line.
- [Visible] [Security] **Secrets live in a secret store that reads environment variables, Bitwarden Secrets Manager, the operating system's credential store or a folder of files.** They never reach the database, the API or the log, and `node src/secrets/cli.ts` manages them from the command line.
