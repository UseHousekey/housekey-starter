# Housekey starter

**AI makes apps easy to build. [Housekey](https://github.com/UseHousekey/housekey) makes them easy to share** with the people you choose.

This is your own Housekey: a web app for the people you choose, on your own address. Everyone joins with an invite link, adds the app to their home screen without an app store, and gets one app that adapts to them. Make a copy of this repository, put it on Cloudflare's free plan or on your own machine with Docker, and change the example app, [Full house](#full-house), into what you need: with your own hands, or with the AI coding tool you already use.

![Full house on two phones in the evening: a 3D house with a lit window for each of Alice, Bob and Grandma, each with their own thing in it. Alice, the admin, has answered today's question and reads her answer and Bob's. Grandma uses simple mode: larger text, an answer field and one large Answer button; the two other answers wait until she gives hers.](https://github.com/UseHousekey/housekey/raw/main/docs/images/hero.webp)

> **Status: 0.1, the first public release.** Expect changes before 1.0; the [changelog](https://github.com/UseHousekey/housekey/blob/main/CHANGELOG.md) says what each version changes and what you need to do.

## Quick start

You need a free [Cloudflare](https://dash.cloudflare.com/sign-up) account and a GitHub or GitLab account. You don't need to install anything to put Full house online.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/UseHousekey/housekey-starter)

1. **Click "Deploy to Cloudflare".** Cloudflare copies this starter into a new repository in your GitHub or GitLab account and sets up the build. In the form:
   - keep the suggested database name (Cloudflare creates the database for you);
   - for **SETUP_CODE**, let your password manager make a random code of 16 or more characters, paste it here and keep it in your password manager. Housekey makes a code of its own only when none is set, and that one is harder to find (see [Finding the setup code](#finding-the-setup-code));
   - leave **LOCALE** at `en`, or put `nl` for a Dutch interface;
   - turn off **Enable Preview builds** ([Updating](#updating) says why).

   If Cloudflare asks for access to your GitHub account, it needs **All repositories** to create the copy. Once the deploy works, limit it to this one repository: on GitHub, **Settings** → **Applications** → **Cloudflare Workers and Pages** → **Configure** → **Only select repositories**.
2. **Wait for the first build** (a few minutes). Cloudflare shows the address of your Housekey, something like `https://housekey.<your-name>.workers.dev`. If you want your own domain, [set it up now](#choose-your-address-before-setup), before the next step.
3. **Do the setup right away.** Until setup is done, anyone who has the setup code can become the admin. Open the address: you see the setup page. Enter the setup code, then your name.
4. **Create a passkey.** Your browser asks you to save a passkey on this device (a phone, a computer with a fingerprint reader, Windows Hello or a security key). A passkey replaces a password: you use it to confirm admin actions, and to sign in to the admin section on a new device (when the passkey is synced, for example in iCloud Keychain or Google Password Manager). Setup then opens the admin section, and you are the admin.

   ![The setup page in two steps: first the setup code, then your name and a button to create a passkey](https://github.com/UseHousekey/housekey/raw/main/docs/images/setup.webp)
5. **Open the app.** The admin is a person too and gets the same app: open your address in a new tab. Out of the box that is [Full house](#full-house), a house with one window lit: yours.
6. **Invite the first person.** In the admin section, on **People**, add a person and press **Create invite link**. Send the link, for example in a chat. Everyone gets the same app; there is nothing to assign, and Full house needs no role. Roles come in when your app has parts not everyone may use.

   ![The admin section: Grandma's page with her name and status, the tabs Overview, Devices, Access and Advanced, and on Devices a fresh invite link to copy](https://github.com/UseHousekey/housekey/raw/main/docs/images/admin-person-desktop.webp)
7. **They join.** They open the link on their phone and tap **Join**; the app opens, and their window lights up in your house too. If a chat app opens the link in its own built-in browser, they should open it in Safari or Chrome instead; the join page says so too.

   <img src="https://github.com/UseHousekey/housekey/raw/main/docs/images/join-phone.webp" width="240" alt="The join page on a phone: the Full house icon and name, a picture of the house, &quot;Your window is ready, Grandma. Join, and your light comes on.&quot;, a short explanation and a Join button">
8. **Add the app to the home screen.** Full house offers it when it first opens (on Android from the next start), and in its menu. By hand on Android: browser menu → **Install app**. On iPhone: **Share** → **Add to Home Screen**; the app opens signed in. See [Phones](#phones).
9. **Turn on the update check.** Your copy has the check that runs on update pull requests as `.github/ci.yml`, outside the folder GitHub runs it from, because the Deploy button can't copy files into `.github/workflows/`. On GitHub, open `.github/ci.yml` in your repository and click the pencil (**Edit**). In the file name box, type `workflows/` in front of `ci.yml`, so the path reads `.github/workflows/ci.yml`, and press **Commit changes**. From then on every push and every update pull request gets a check; see [Updating](#updating).

Every push to your repository's main branch rebuilds and redeploys Housekey (Cloudflare runs `npm run build`, then `npm run deploy`, which builds again and deploys). Database changes are applied automatically on the first request after a deploy. To change a file without installing anything, open it in your repository on GitHub, click the pencil (**Edit**), make the change and press **Commit changes**; GitLab has the same in its web editor.

To make the app simpler for someone, open their page, then **Advanced** → **Settings (JSON)**, and enter `{"simpleMode": true}`: Full house then shows larger text and one large button to answer. Settings are free-form JSON that your app reads; see [One app for everyone](https://github.com/UseHousekey/housekey/blob/main/docs/app-contract.md#one-app-for-everyone).

When someone leaves the household, open their page and press **Disable**: their devices are signed out at once, and you can enable them again later. To remove them for good, for example when they ask for it, press **Delete** on the page of the disabled person and confirm with your passkey. Their devices, invites, answers and window in Full house go with them; **Activity** in the admin section keeps its entries, showing them as a deleted person. Backups made before still contain them.

### Choose your address before setup

Passkeys and sign-in cookies belong to one hostname. If you set up Housekey on `housekey.<your-name>.workers.dev` and later move to `family.example.com`, every device has to join again and the admin needs [recovery](#lost-passkeys) to get a passkey for the new address. So decide first:

- **No domain?** Skip this and use the `workers.dev` address. Moving later means everyone joins again.
- **Your own domain (recommended).** The domain's DNS must be on Cloudflare. In the Cloudflare dashboard, open **Workers & Pages**, then your Worker, then **Settings**, **Domains & Routes**, and add a custom domain. Then use only that address.
- **Use one hostname only.** Two addresses mean two separate sign-ins. Once the custom domain works, turn off the `workers.dev` address: in your repository, add `"workers_dev": false` to `wrangler.jsonc` and commit. Change it there, not in the dashboard: each deploy applies `wrangler.jsonc` again and undoes a change made in the dashboard. Keep `workers.dev` on if it is your only address.
- **Always HTTPS.** Housekey only works over HTTPS and redirects plain `http://` page loads to `https://` itself. On your domain, also turn on **Always Use HTTPS** (SSL/TLS, Edge Certificates) and, once everything works, HSTS. Don't turn on HSTS's **Preload** or **Include subdomains** unless you know you need them. `workers.dev` addresses are always HTTPS.

### Finding the setup code

If you chose a `SETUP_CODE` in the deploy form, enter that (a chosen code shorter than 12 characters is ignored). If you didn't, Housekey generates a 12-character code. Find it in any of these places (the setup page lists them too):

1. **The D1 console.** In the Cloudflare dashboard, open **Storage & databases**, then **D1 SQL database**, then your Housekey database, then **Console**, and run `SELECT generated_code FROM hk_setup`.
2. **The Worker logs.** In the Cloudflare dashboard, open **Workers & Pages**, then your Worker, then **Observability**. The code is written there each time the setup page opens; reload the setup page if you don't see it yet.
3. **Wrangler**, for developers (needs the repository on your computer and `npx wrangler login`): `npx wrangler d1 execute DB --remote --command "SELECT generated_code FROM hk_setup"`, or `npx wrangler tail` while you reload the setup page.

With Docker, run `docker compose logs housekey`: the code is printed when the server starts, as `housekey: setup code XXXX-XXXX-XXXX`, and again each time the setup page opens. Without Docker it appears in the server's console output.

The code stops working once setup is done. If too many wrong codes are tried (100 within an hour), the code you chose stops working for good and the setup page asks for the generated code instead.

### If the setup page says *not found*

If the setup page answers *not found* before you finished setup, someone else completed it. Don't use [recovery](#recovery), which would keep their people and devices. Start over with an empty database:

1. In the Cloudflare dashboard, open **Storage & databases**, then **D1 SQL database**, and delete your Housekey database.
2. Create a new one with the same name (**Create**, or `npx wrangler d1 create housekey`) and copy its id.
3. In `wrangler.jsonc` in your repository, put that id in the `d1_databases` entry, replacing the old one if the deploy added it: `{ "binding": "DB", "database_name": "housekey", "database_id": "<new id>" }`. Commit, and the next build uses the empty database.

Only removing the old `database_id` isn't enough: the Worker that's already deployed keeps pointing at the deleted database, and the next deploy fails because it can't find it.

### If the deploy can't create the database

The configuration ships without a `database_id`, so Cloudflare creates a fresh database on the first deploy (automatic creation is still in beta at Cloudflare). If your deploy fails with an error about the D1 database, create one yourself (dashboard: **Storage & databases**, **D1 SQL database**, **Create**, or `npx wrangler d1 create housekey`), copy its id and add it to the `d1_databases` entry in `wrangler.jsonc`: `{ "binding": "DB", "database_name": "housekey", "database_id": "<your id>" }`. If you gave the database another name in the deploy form, `database_name` must match it. Commit, and the next build uses it.

### Without the Deploy button

You can also put a repository you made yourself on Cloudflare: a copy made with **Use this template**, or a folder from `npm create @housekey` that you pushed to GitHub or GitLab.

- **Connect the repository**, so that every push deploys, as with the button. In the Cloudflare dashboard, open **Workers & Pages**, choose **Create**, then the option to import a repository, and pick yours. Set the build command to `npm run build` and the deploy command to `npm run deploy`, as the Deploy button does. A build that runs only `npx wrangler deploy` fails, because the files Housekey generates during the build are missing. There is no form for **SETUP_CODE**: either let Housekey generate one ([Finding the setup code](#finding-the-setup-code)), or add it under your Worker's **Settings** → **Variables and Secrets** as type **Secret** before you open the setup page. Then go on with step 2 of the [quick start](#quick-start). The dashboard's menu names change now and then; if they differ from these, look for the same settings.
- **Deploy from your computer** (needs git and Node 22.19 or later): in a clone of your repository (or a folder from `npm create`), run `npm install`, then `npx wrangler login`, then `npm run deploy`. This creates the Worker and its database like the button does, but later changes only go live when you run `npm run deploy` again. To choose a setup code, run `npx wrangler secret put SETUP_CODE` after the first deploy and before you open the setup page.

### Backups on Cloudflare

Cloudflare keeps the history of your D1 database itself, so there is nothing to set up. Run the commands below in a clone of your repository (or your `npm create` folder) after `npm install` and `npx wrangler login`. They use the database name `housekey`; if you chose another name in the deploy form, use that.

**Time Travel** restores the database to any minute of the last 7 days on the Workers Free plan, or 30 days on Workers Paid. Pick the moment before things went wrong, in UTC, and restore it:

```sh
npx wrangler d1 time-travel restore housekey --timestamp=2026-03-14T08:30:00Z
```

A restore replaces all live data in place, for everyone: answers, people and devices added since that moment are gone, and devices that joined later are signed out. The other way round, devices you signed out, people you disabled or deleted and invites you cancelled since that moment are back: do that again in the admin section after the restore. A restore can itself be undone: its output shows the previous bookmark, and `npx wrangler d1 time-travel restore housekey --bookmark=<that bookmark>` brings the database back to how it was just before. `npx wrangler d1 time-travel info housekey --timestamp=<moment>` shows the bookmark of a moment without changing anything.

**A copy on your computer**, for longer than Time Travel reaches:

```sh
npx wrangler d1 export housekey --remote --output=housekey.sql
```

The export briefly holds up other requests to the database. Like a Docker backup, it contains everyone's sessions and data: keep it private. To use it, import it into a new, empty database with `npx wrangler d1 execute <new database> --remote --file=housekey.sql`, and point the `d1_databases` entry in `wrangler.jsonc` at that database (see [If the deploy can't create the database](#if-the-deploy-cant-create-the-database)). As with Time Travel, devices signed out, people disabled or deleted and invites cancelled after the export are back: do that again.

## Full house

The app this starter comes with. Every person in your Housekey has a window in one 3D house, with their name under it, and their light comes on when they join. It shows what Housekey does: invites, names, live updates and one app that adapts to each person.

- **Windows:** everyone chooses what stands in their window (a lamp, a plant, a cat …) and the colour of their light. The house grows with the number of people, up to 49 windows; the menu lists everyone.
- **A question a day:** you see the others' answers after giving yours. Answers are kept for one day. The admin, or someone with the permission **Ask today’s question** (`house.ask`), can replace today's question with their own.
- **Live:** when someone joins, decorates or answers, open apps show it at once.
- **Notifications, if people want them:** in the menu, each person can turn on notifications on their device for when someone joins and when today's question is up (at 09:00, or when someone asks their own question; that one only once a day, and the person asking sees whether it went out). On iPhone and iPad that works in the app on the home screen.
- **No tracking feel:** everyone sees everyone's name and whether they were here today, never when or for how long.
- **Simple mode** (`{"simpleMode": true}` in a person's settings): large text and one large button to answer. No menu: no notifications switch and no sign-out.
- **The day** follows the instance time zone (see **Scheduled jobs** under [Your own apps and modules](#your-own-apps-and-modules) for how to change it); a new question starts at midnight.
- **Make it yours:** the admin's menu has prompts to copy into an AI coding tool, such as "turn the house into a lighthouse" or "add a shared shopping list". Housekey doesn't change your app by itself: the tool changes the code in your copy of this repository, and your next push or `npm run deploy` gives everyone the new version.

  <img src="https://github.com/UseHousekey/housekey/raw/main/docs/images/make-it-yours.webp" width="340" alt="Make it yours in Full house's menu, which only the admin sees: &quot;AI makes apps easy to build&quot;, a prompt goes into the AI coding tool you use on your copy of the project, and pushing the change gives everyone the new version. Below, prompt cards: Another building, opened to a prompt that turns the house into a lighthouse, with a Copy button; Your own questions; New things for the windows; A shopping list">
- **English and Dutch.**
- **Without 3D** (older phones, no WebGL) the windows show as a plain list.

| To change | Look in |
|---|---|
| The building, garden and light | `apps/full-house/src/scene.ts` |
| Things for the windows | `apps/full-house/src/things.ts`, plus the lists in `apps/full-house/src/model.ts` and `modules/house/src/index.ts` |
| The questions | `apps/full-house/src/questions.ts` |
| Texts | `apps/full-house/src/i18n.ts`, and the notifications in `modules/house/src/index.ts` |
| When the question notification comes | `QUESTION_AT` in `modules/house/src/index.ts` |
| The join page, the icon and the name on the home screen | `apps/full-house/public/` (`manifest.webmanifest`, `join.png` and the icons) |

The 3D house uses [Three.js](https://threejs.org) (MIT licence), loaded after the rest of the app, and the font is [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans) (SIL Open Font License 1.1). The build writes their licence texts to `apps/full-house/dist/licenses.md`, which is served with the app.

## Run with Docker

Housekey also runs on your own machine: a small home server, a NAS that runs Docker, or a rented server. `compose.example.yaml` runs Housekey behind [Caddy](https://caddyserver.com), which gets and renews the HTTPS certificate by itself.

You need:

- a machine that is always on, with [Docker](https://docs.docker.com/get-docker/) and Docker Compose 2.23 or later (check with `docker compose version`), and git;
- a domain name, for example `family.example.com`, whose DNS points at your public IPv4 address. If that address changes now and then, use a dynamic DNS service for the domain. Some internet providers share one address between customers (CGNAT); port forwarding is then impossible, so use the Cloudflare quick start;
- ports 80 and 443 reaching the machine (on a home network: forwarded in your router). Caddy needs both to get the certificate. They must also be free on the machine. If something else uses them (often a NAS's own web interface), set `HTTP_PORT=8080` and `HTTPS_PORT=8443` in `.env` and forward your router's ports 80 and 443 to those. If only one is taken, change only its variable: on Windows port 80 is often held by the system itself (`http.sys`), so with 443 free set just `HTTP_PORT=8080` and forward the router's port 80 to 8080. `docker compose logs caddy` shows certificate problems.

Housekey only works over HTTPS with a certificate every phone trusts; passkeys and the installed app depend on it. A plain `http://192.168.x.x` address on your home network won't work. If you don't want to open ports, use the Cloudflare quick start above instead.

1. **Get the code** and create your settings. Make your own copy of this repository on GitHub with **Use this template**, so that you can keep your changes and [updates](#updating) in it, and turn on its update check as step 9 of the [quick start](#quick-start) says. Then on the machine:
   ```sh
   git clone https://github.com/<you>/<your-copy>
   cd <your-copy>
   cp compose.example.yaml compose.yaml
   ```
   Create a file named `.env` next to it with your domain, the host name only, without `https://`. Decide it now: passkeys and sign-ins belong to this name, and moving later means everyone joins again.
   ```
   HOUSEKEY_DOMAIN=family.example.com
   LOCALE=en
   ```
2. **Start it:** `docker compose up -d --build`. The first build takes a few minutes.
3. **Get the setup code:** `docker compose logs housekey`. While setup is not finished, the code is printed at startup, as `housekey: setup code XXXX-XXXX-XXXX`, and again each time the setup page opens. Use the last code shown.
4. **Do the setup right away** at `https://family.example.com`, then continue with step 4 of the [quick start](#quick-start): create your passkey, open the app, and invite people.

Good to know:

- **Your data** is in the Docker volume `housekey_housekey-data` (the file `housekey.db`). Keep it on the machine's own disk: a named volume, as in the example, not a network share (NFS, SMB), where SQLite's locking is unreliable.
- **One container per database.** Don't run two Housekey containers on the same volume.
- **Housekey's port stays private.** The example doesn't publish port 8787; only Caddy can reach it. Don't add a `ports:` entry for `housekey`: Housekey doesn't check the `Host` header and trusts Caddy to handle HTTPS.
- **`TRUSTED_PROXIES`** tells Housekey which address may report a visitor's real address (rate limits count per visitor, and modules see it as the client IP). The example gives Caddy the fixed address `10.83.47.2` on a small network of its own and trusts exactly that. If `docker compose up` says the address pool overlaps with another network, set `HOUSEKEY_NETWORK` in `.env` to three other numbers, without a trailing dot or `/29`, for example `HOUSEKEY_NETWORK=10.201.7`. Never trust a whole range such as `172.16.0.0/12`: it includes Docker's own gateway, and any process on the machine could then pretend to be any visitor.
- **Docker Desktop** (Windows, macOS) hides visitors' addresses from Caddy, so there everyone shares one rate-limit counter. On Linux each visitor is counted separately, except visitors who connect over IPv6: they share one counter.
- **Works outside, not at home?** Many routers can't reach their own public address from inside the home network. Turn on NAT loopback (hairpin NAT) in the router, or add a local DNS entry that points the domain at the machine's LAN address.
- **Health check:** the image checks `GET /api/hk/health` every 30 seconds, and `docker compose ps` shows `healthy`. It answers 503 when the database can't be prepared, for example after a failed update. Uptime monitors can use the same address; it reveals nothing about your household.
- **The image** builds the server in a Node 22 build stage (`npm ci`, then `npm run build:node`) and copies only `dist/server/server.mjs` and `dist/assets` into a slim Node runtime: no npm, a non-root user, the database in the `/data` volume. `.dockerignore` keeps `node_modules`, build output, local databases and secrets out of the build.

### Backups

```sh
docker compose exec housekey node --disable-warning=ExperimentalWarning -e "process.umask(0o077); require('node:fs').rmSync('/data/housekey-backup.db', { force: true }); new (require('node:sqlite').DatabaseSync)('/data/housekey.db').prepare('VACUUM INTO ?').run('/data/housekey-backup.db')"
docker compose cp housekey:/data/housekey-backup.db ./housekey-backup.db
```

This makes a consistent copy while Housekey runs; copying `housekey.db` itself can miss recent changes that still sit in `housekey.db-wal`. The copy stays in the volume until the next backup replaces it. The image has no `sqlite3` command; Node's built-in SQLite does the job. A backup contains everyone's sessions and data: keep it private and store a copy off the machine. On Windows, run these commands in PowerShell.

To restore `housekey-backup.db`:

```sh
docker compose stop housekey
docker compose run --rm --no-deps -u root -v "$PWD/housekey-backup.db:/restore.db:ro" housekey sh -c "install -o node -g node -m 600 /restore.db /data/housekey.db && rm -f /data/housekey.db-wal /data/housekey.db-shm"
docker compose start housekey
```

Removing the old `-wal` and `-shm` files matters: SQLite would otherwise apply them to the restored file. On a new machine, use the same `HOUSEKEY_DOMAIN`: passkeys and sign-ins belong to it. Devices you signed out, people you disabled or deleted and invites you cancelled after the backup are back: do that again in the admin section.

On Cloudflare, see [Backups on Cloudflare](#backups-on-cloudflare).

### Without Docker

`npm ci` followed by `npm run build:node` builds the server (`dist/server/server.mjs`) and the static files (`dist/assets`); `npm run start:node` runs it with Node 22.19 or later. It needs no other software, but it must sit behind a reverse proxy that handles HTTPS (Caddy, nginx, Traefik, ...). The proxy must also pass WebSocket upgrades on the same address, or apps show their live updates as offline: Caddy and Traefik do so by default; nginx needs `proxy_http_version 1.1;`, `proxy_set_header Upgrade $http_upgrade;` and `proxy_set_header Connection "upgrade";` in its `location`. Settings are environment variables; `start:node` doesn't read `.env`, so set them in your service manager (for example `Environment=` lines in a systemd unit):

| Variable | Meaning |
|---|---|
| `PUBLIC_ORIGIN` | Required. The address people open, such as `https://family.example.com`. Housekey builds every URL from it, whatever the proxy sends. |
| `TRUSTED_PROXIES` | The proxy's address (or a small range), for example `127.0.0.1` when the proxy runs on the same machine. Only requests from there have their `X-Forwarded-For` header read. Without it, every visitor shares one rate-limit counter; with too broad a range, anyone who can reach Housekey directly can pretend to be any visitor, for rate limits and modules' client IP. |
| `HOST` | The address to listen on. Default: every interface. Use `127.0.0.1` when the proxy runs on the same machine, so Housekey isn't reachable from the network directly. |
| `PORT` | Default `8787`. |
| `DATABASE_PATH` | Default `/data/housekey.db` (the Docker location); set your own path outside Docker. The folder is created if missing. One running server per file. |
| `LOCALE` | `en` or `nl`. |
| `SETUP_CODE` | Optional: your own setup code, 16 or more random characters. |
| `TIMEZONE` | Optional: the time zone for module jobs with a daily time, such as `Europe/Amsterdam`. Default: the time zone of the browser you did the setup with. |

Never expose Housekey's port to the internet without the proxy in front: it speaks plain HTTP and doesn't check which hostname was asked for. To try it on your own computer without HTTPS, start it with `HOUSEKEY_INSECURE_LOCAL=1` instead of `PUBLIC_ORIGIN` (in PowerShell: `$env:HOUSEKEY_INSECURE_LOCAL=1; npm run start:node`) and open `http://localhost:8787`; the database then goes to `.data/`.

### Trying Docker on your own computer

To try the Compose setup locally, set `HOUSEKEY_DOMAIN=housekey.localhost` and `COMPOSE_PROJECT_NAME=housekey-try` in `.env` (so the trial never shares containers or volumes with a real instance on the same machine) and open `https://housekey.localhost`: Caddy then issues a certificate from its own local authority. If port 80 is taken (on Windows often by `http.sys`), add `HTTP_PORT=18080`. If 443 is taken too, set `HOUSEKEY_DOMAIN=housekey.localhost:8443` instead and, in `compose.yaml`, replace Caddy's three `ports:` entries with `"8443:8443"` and `"8443:8443/udp"`; `HTTPS_PORT=8443` alone doesn't work, because with a port in the domain Caddy listens on 8443 inside the container too. Browsers refuse passkeys on a certificate they warn about, so trust that authority first (its root certificate is `/data/caddy/pki/authorities/local/root.crt` in the `caddy` container).

## Updating

In short: once a week GitHub may open a pull request with a new Housekey version. Read the changelog, and merge it when its check is green. The details follow.

Your copy gets Housekey from npm: the `@housekey/*` packages in `package.json`, all with the same version. Versions below 1.0 count a new middle number (0.1 → 0.2) as a breaking change, which can need work on your side; a new last number (0.1.0 → 0.1.1) is a fix that needs nothing. The [changelog](https://github.com/UseHousekey/housekey/blob/main/CHANGELOG.md) says what changed in each version and, under "What you need to do", what to change in your copy. Database changes are applied automatically when the new version starts.

**With the Dependabot pull request (nothing to install).** `.github/dependabot.yml` asks GitHub's Dependabot to look for new versions every week. Housekey's packages come together in one pull request; the CI workflow (`.github/workflows/ci.yml`, once [turned on](#quick-start)) then shows on the pull request whether your instance still type-checks, passes its tests and builds. Read the changelog, and merge only after the CI check is green. On Cloudflare with a connected repository, the merge deploys the new version; if you deploy from your computer, pull the merge and run `npm run deploy`. A green check means the update builds and passes its tests. It doesn't prove the update is safe. That is why updates arrive only a week after their release: a broken or hijacked release is usually withdrawn before it reaches you. For a Housekey fix sooner, use `npm run update-housekey` (below). Other dependencies (wrangler, TypeScript, ...) come in a second pull request.

In your Worker's **Settings** → **Build** → **Branch control**, keep preview builds (builds of branches other than `main`) turned off. Dependabot's pull requests are branches of your own repository; a preview build would run the updated packages with Cloudflare's build token, which can deploy, before you have read or merged the update.

GitHub starts Dependabot by itself once `.github/dependabot.yml` is on your repository's default branch; in a fork, only after you turn it on in the repository's settings. Your copy comes with the CI workflow turned off, as `.github/ci.yml`: move it to `.github/workflows/ci.yml` as step 9 of the [quick start](#quick-start) says. Without it, Dependabot's pull requests show no check: don't merge them until it is turned on.

**On your computer** (needs Node 22.19 or later and a clone of your copy):

```sh
npm run update-housekey
```

updates every `@housekey` package together, to the newest version that needs no changes from you, and tells you when a newer version with breaking changes exists. To take that one, read its "What you need to do" in the changelog, then run `npm run update-housekey -- --latest`. If one of your modules doesn't support the new version, the update is undone. Then build and test (`npm run build`, `npm test`), commit `package.json` and `package-lock.json`, and push.

**With Docker**, make a backup first, update your repository in one of the two ways above, then on the server:

```sh
git pull
docker compose build --pull
docker compose up -d --pull always
```

Database changes are applied automatically when the new container starts. The two `--pull` options also bring in security updates of Node and Caddy, so running the last two commands now and then is worthwhile even without a new Housekey version. `compose.yaml` is your copy: when `compose.example.yaml` changes in this starter, compare the two and take over changes.

Going back to the previous version works: the database stays usable by the release before. Going back further needs a backup; see [Migrations](https://github.com/UseHousekey/housekey/blob/main/docs/architecture.md#migrations).

## Your own apps and modules

Build one app. It shows or hides pages per person based on their permissions, and adapts its look with their settings. The [app contract](https://github.com/UseHousekey/housekey/blob/main/docs/app-contract.md#one-app-for-everyone) shows the pattern, and Full house does it on a small scale: the invite button and **Make it yours** only for the admin, **Ask today’s question** only with its permission, and simple mode from the person's settings. An app is a folder of static files with an `index.html` and a standard web app manifest, whose `"housekey"` member holds Housekey's own fields (the app id and the minimum permissions someone needs to use it). Server logic goes in modules: TypeScript packages that add API routes, database tables and permissions.

**Live updates** reach open apps at once: when someone joins, their window lights up on everyone's screen without reloading, and a role or setting you change in the admin section shows on that person's open app the same way. The Durable Object that carries them (`HousekeyLive` in `wrangler.jsonc` and `src/worker.ts`) is part of every copy, also when no module uses it: there is nothing to set up, and the Deploy button creates it. On Cloudflare's free plan an unused object costs nothing; a module that keeps a connection to another service open while someone uses the app costs more of the daily allowance, and its README says how much (see the [free plan limits](https://github.com/UseHousekey/housekey#free-plan-limits)). With Docker they use the same port; the included Caddy configuration passes them through. How a module and an app use them is in the [module contract](https://github.com/UseHousekey/housekey/blob/main/docs/module-contract.md#live-updates) and the [app contract](https://github.com/UseHousekey/housekey/blob/main/docs/app-contract.md#live-updates).

**Scheduled jobs** let a module do something on its own, every few minutes or daily at a set time, such as fetching the state of another service; Full house uses one to start a new day at midnight and one for the 09:00 question notification. There is nothing to set up. On Cloudflare the cron trigger in `wrangler.jsonc` runs them once a minute; the Deploy button creates it, and while no module has a job each run ends at once. It uses one of the five cron triggers a Cloudflare account has: if your other Workers already use all five, a deploy can fail. Then free one in another Worker, or, while no module has a job, remove `triggers` from `wrangler.jsonc`. With Docker and Node the server runs them itself. `npm run dev` doesn't run them by itself: start one round with `curl http://localhost:8787/cdn-cgi/local/scheduled`. Daily times follow the time zone of the browser you did the setup with; the admin section shows it under **Roles**. To use another one, set `TIMEZONE` to a name such as `Europe/Amsterdam`: on Cloudflare under your Worker's **Settings** → **Variables and Secrets** as type **Secret** (a plain text variable is removed by the next deploy) or in `vars` in `wrangler.jsonc`, with Docker in `.env`, and in the environment for Node. How a module declares jobs is in the [module contract](https://github.com/UseHousekey/housekey/blob/main/docs/module-contract.md#scheduled-jobs).

This repository holds only what is yours:

- `src/modules.ts`: the modules to load, read by both `src/worker.ts` (for Cloudflare) and `src/server.ts` (for Node and Docker);
- `housekey.apps.json`: the app folder to include (usually one);
- `apps/full-house` and `modules/house`: the example app and its module, yours to change, rename or remove;
- `seed.json`: example people for your local database;
- `wrangler.jsonc`: the Cloudflare settings, including the Durable Object that carries live updates; `Dockerfile` and `compose.example.yaml`: Docker;
- `package.json`: the Housekey version you use and the commands below.

Housekey itself (the framework, its documentation and its security model) lives in [UseHousekey/housekey](https://github.com/UseHousekey/housekey).

To work on your copy you need git and Node 22.19 or later.

- **No repository yet?** `npm create @housekey@latest my-housekey` puts this starter, for the newest Housekey version, in a new folder `my-housekey` and offers to run `npm install` and `git init` there. Then `cd my-housekey`, run `npm install` if you didn't let it, and go on with the last two commands below. When you want Cloudflare to build it, push the folder to a new GitHub or GitLab repository ([Without the Deploy button](#without-the-deploy-button)). Its options, and what to do behind a proxy, are in the [`@housekey/create` README](https://github.com/UseHousekey/housekey/blob/main/packages/create/README.md). For a home with Home Assistant, `npm create @housekey@latest my-home -- --template home-assistant` starts from the template of the [Home Assistant module](https://github.com/UseHousekey/housekey-home-assistant) instead, which has its own README for the setup.
- **Already have a repository?** Clone it and install:

```sh
git clone https://github.com/<you>/<your-copy>
cd <your-copy>
npm install
npm run seed:local                # example people from seed.json in the local database, prints invite links
npm run dev                       # builds and starts wrangler dev on http://localhost:8787
```

Open one of the printed invite links and press **Join**; Full house opens. Alice and Bob may ask today’s question (replace it with their own); Grandma has simple mode on. Open a second link in another browser profile to watch a window light up. `npm run dev` doesn't run the scheduled jobs by itself, so the day follows UTC until you start one round (see Scheduled jobs above). `seed:local` marks setup as complete, so a seeded database has no admin. To try the setup flow and the admin section, start from an empty local database: `npm run dev` without seeding, open http://localhost:8787, and enter the setup code printed in the wrangler output (or set `SETUP_CODE` of at least 12 characters in `.dev.vars`, see `.dev.vars.example`). Chrome DevTools can emulate a passkey under **WebAuthn**. To reset, delete `.wrangler/state`.

Two messages look like errors but aren't: `npm install` may say that some packages (esbuild, workerd) have install scripts "not yet covered by allowScripts", and `npm test` prints `ExperimentalWarning` lines about Web Crypto. Both are expected.

`npm test` runs the modules' tests, `npm run typecheck` checks the types, `npm run build` builds everything for Cloudflare and `npm run build:node` for Node and Docker.

### Your own module

For example a module `chores`, starting from the house module:

1. **Copy** `modules/house` to `modules/chores`.
2. **Rename.** In `modules/chores/package.json`, set `"name": "chores-module"`. In `src/index.ts`, set the module's `id` to `chores` and its `name` (what the admin sees in the role editor); give each permission and each live topic an id starting with `chores.`, and each permission its own `label` and `description`; start every table **and index** name in the migration and in `sqliteTable(...)` with `chores_`; rename `export const house` to `export const chores`; and remove the routes, jobs and tables you don't need. In `test/`, change the import, `modules: [chores]`, the permission ids and the `/api/chores` paths. The framework's [notes example](https://github.com/UseHousekey/housekey/tree/main/examples/modules/notes) is a smaller module to start from.
3. **Register.** Run `npm install` once, so the new folder is linked. Then add the module to `src/modules.ts`, which both the Cloudflare and the Node entry load:
   ```ts
   import { chores } from 'chores-module';
   // ...
   export const modules = [house, chores];
   ```
4. **Secrets.** A module that needs an access token or another secret value declares it, for example `CHORES_API_TOKEN`. On Cloudflare, set it with `npx wrangler secret put CHORES_API_TOKEN` or in the dashboard as a secret; with Docker, add it to `compose.yaml` and `.env` as the commented `LIGHT_HA_TOKEN` line shows. For `npm run dev`, put it in `.dev.vars`. Add the name without a value to `.dev.vars.example`, so the next person knows to set it, and a description under `cloudflare.bindings` in `package.json`, which the Deploy form shows next to it. A secret that another system sends to the module (such as an automation calling it) must be a random value of at least 32 characters, for example from `openssl rand -hex 32`; the admin section shows a shorter one as too short. Each name in `.dev.vars.example` becomes a field of the Deploy form, so leave out an optional secret most people won't use. The admin section shows which secrets are set. See [Secrets](https://github.com/UseHousekey/housekey/blob/main/docs/module-contract.md#secrets).
5. **Check** with `npm test`, `npm run build`, then commit, including `package-lock.json`, so the deploy build installs the versions you tested.

Give the new permissions to a role in the admin section, and the app can use the module's routes under `/api/chores/`. The [module contract](https://github.com/UseHousekey/housekey/blob/main/docs/module-contract.md) has the rules for routes, tables and migrations.

Other kinds of modules:

- **A remote module** runs as its own service, in any language or on a computer at home; see [Remote modules](https://github.com/UseHousekey/housekey/blob/main/docs/module-contract.md#remote-modules), and [`examples/services/hello`](https://github.com/UseHousekey/housekey/tree/main/examples/services/hello) for a small example service. It is only a declaration, so it needs no workspace: a single file such as `modules/lights.ts`, imported in `src/modules.ts` with `import { lights } from '../modules/lights';`.
- **A module someone else wrote** can come from npm or a git repository; see [A module in its own repository](https://github.com/UseHousekey/housekey/blob/main/docs/module-contract.md#a-module-in-its-own-repository). It runs as your server, so install only modules whose author you trust.

### Your own app

1. **Copy** `apps/full-house` to `apps/family` and set `"name": "family-app"` in its `package.json`. For a plainer start without 3D, copy the framework's [notes example](https://github.com/UseHousekey/housekey/tree/main/examples/apps/notes) and its module instead.
2. **Name it.** In `public/manifest.webmanifest`, set the name, the colours, `housekey.id` (for example `family`), `housekey.permissions` (the minimum permission someone needs to use the app, for example your module's read permission) and the welcome text, and replace the icons and `join.png` (or remove `join` and `welcome` from the manifest, so the join and welcome pages don't show the house).
3. **Register.** In `housekey.apps.json`, replace `apps/full-house/dist` with `apps/family/dist`. Run `npm install` once, so the new folder is linked; `npm run build` builds every app that has a `build` script.
4. **Check** with `npm run dev`, then commit, including `package-lock.json`.

The app can also set the greeting and image on the join page and the look of the public welcome page, or bring its own `join.html` and `welcome.html` templates; see [Join page](https://github.com/UseHousekey/housekey/blob/main/docs/app-contract.md#join-page).

To drop the example, remove `house` from `src/modules.ts`, its entry from `housekey.apps.json`, the folders `apps/full-house` and `modules/house`, and `seed.json` (or change it for your own permissions), then run `npm install`. Removing a module leaves its tables in the database.

Apps whose build needs something other than Node, such as Blazor WebAssembly (.NET), must be published on your computer and the output committed, because the Cloudflare build has only Node. Exclude that folder from line-ending normalisation in `.gitattributes` (`apps/myapp-publish/** -text`), or the deployed files no longer match Blazor's integrity hashes, and don't publish into a folder named `dist`, which `.gitignore` excludes. The [app contract](https://github.com/UseHousekey/housekey/blob/main/docs/app-contract.md#blazor-webassembly) has the details.

### Several apps (advanced)

Most households are best served by one app that adapts to each person through permissions and settings. Several apps fit when the difference lies in the device or in who builds the app: a shared device such as a kitchen tablet, a small app for guests, apps written in different technologies, or apps made by different people. Each app has its own name, icon and colours on the home screen. List more folders in `housekey.apps.json` and name the default app, which everyone without an assigned app gets:

```json
{
  "apps": ["apps/family/dist", "apps/kitchen/dist"],
  "defaultApp": "family"
}
```

With two or more apps, the admin section shows an app picker on each person's page; people without an assigned app get the default app. Without `"defaultApp"` they see a "no app yet" page until the admin assigns one. Once a default exists there is no "no app" choice: everyone gets an app. To keep someone out, disable them or give them no permissions. With a single app, `"defaultApp"` isn't needed and the picker stays hidden.

## Phones

Full house invites everyone once on a phone or tablet, full screen, to add it to the home screen (**Add to home screen**, or **Use in browser** to skip), and keeps the option in its menu while the browser can still add it (on a computer only there, as **Install app**). On Android the button opens the browser's own install dialog; on iPhone and iPad it shows the steps below. Your own apps get the same from `install` in the toolkit (see the [app contract](https://github.com/UseHousekey/housekey/blob/main/docs/app-contract.md#adding-the-app-to-the-home-screen)).

- **Android (Chrome):** after joining, open the browser menu and choose **Install app** or **Add to Home screen**. The installed app stays signed in.
- **iPhone and iPad (Safari):** after joining, tap **Share** (on newer iPhones it sits behind **•••**), then **Add to Home Screen**; keep **Open as Web App** on if it is shown, then tap **Add**. The app on the home screen opens signed in: current iOS takes Safari's sign-in along when it is added. An app added before joining, or on an older iOS, opens on a welcome page with a field for a pairing code instead. Back in Safari, the app shows a pairing code (in Full house: **Show a pairing code** in the menu); type it into the installed app. Codes last 10 minutes and work once. Never read a pairing code out or send it to anyone.

  ![Pairing an iPhone in two steps: in Safari, Full house shows an eight-digit pairing code; the app on the home screen asks for that code](https://github.com/UseHousekey/housekey/raw/main/docs/images/pairing.webp)
- **Notifications:** when a module sends them, each person turns them on in the app on each device (the app decides where the switch is). They need HTTPS, which Housekey always has, and on iPhone and iPad the app on the home screen: Safari itself can't receive them. If someone said no to the question, they allow them again in the browser's site settings, or on iPhone in **Settings** → **Notifications** → the app. The admin section shows which devices receive notifications.
- **Another device for the same person:** create a new invite link on their page. Devices that are already signed in stay signed in.
- **Changing someone's app** (only with [several apps](#several-apps-advanced)): the installed app shows the new app the next time it opens. On iPhone the home-screen icon and name keep the old app's look until the person removes the icon and adds it again. On Android the icon may update after a day or so; if it doesn't, remove and re-install the app.
- **The admin's phone:** install the admin section from `/admin/` the same way. On iPhone it starts signed out, like any installed app: press **Sign in with your passkey** in it. To sign an installed app in as the admin, use **Pair a device** on your own page in the admin section.

  ![The admin section on a phone: the list of people with their roles and devices, and Grandma's page with a fresh invite link](https://github.com/UseHousekey/housekey/raw/main/docs/images/admin-phone.webp)

## Recovery

### Signed out on every device

A new phone, a lost laptop or cleared browser data signs you out, but your passkey usually stays with you: iCloud Keychain, Google Password Manager and most password managers keep it on your other devices too. Open `/admin/` on your Housekey address, or the **Admin? Sign in with your passkey** link at the bottom of the welcome page, and press **Sign in with your passkey**. Your browser offers the passkey; confirm with your face, fingerprint or PIN, confirm once more, and the admin section opens. The device appears under **Devices** and the sign-in under **Activity**.

Only the passkeys of the person who is the admin now work there, and only once setup is finished. Keep the admin passkey to yourself: anyone who has it, for example through a shared password group or family vault, can sign in as the admin.

### Lost passkeys

If you no longer have any of your passkeys, nobody can open the admin section any more. Recovery reopens setup:

1. In the D1 console (or with `npx wrangler d1 execute DB --remote --command "..."`, which needs the repository on your computer and `npx wrangler login`), run:
   `UPDATE hk_setup SET completed_at = NULL, generated_code = NULL WHERE id = 1`

   With Docker, run the same SQL through Node (the image has no `sqlite3`), then restart Housekey; until it restarts it keeps treating setup as finished. The restart prints the new setup code:
   ```sh
   docker compose exec housekey node --disable-warning=ExperimentalWarning -e "new (require('node:sqlite').DatabaseSync)('/data/housekey.db').exec('UPDATE hk_setup SET completed_at = NULL, generated_code = NULL WHERE id = 1')"
   docker compose restart housekey
   ```
2. Open your Housekey address. The setup page asks for a **newly generated** code (a chosen `SETUP_CODE` is ignored for recovery); find it as described in [Finding the setup code](#finding-the-setup-code).
3. Finish setup with a new passkey. You are the same admin person as before. All your other admin devices are signed out, your old passkeys are removed (they no longer sign in either), and your unused invites and pairing codes are cancelled. Everyone else stays signed in. Your browser or password manager may still offer an old passkey; it no longer works, so delete it there.

While setup is open, nobody can use the apps, so finish it soon. Avoid the lockout in the first place: add a second passkey (for example on your phone and your computer) in the admin section under **Passkeys**.

## Security

- **Your repository is your server.** Whoever can push to its main branch changes the code that runs your instance. Keep write access to yourself, protect the main branch, and limit Cloudflare's access to GitHub or GitLab to this repository (creating the copy needs access to all repositories; narrow it right after the first deploy). Keep Cloudflare's preview builds off (see [Updating](#updating)), so no branch runs with a token that can deploy. Read what an update changes before you merge it. Your copy may be public, so never commit secrets; `.dev.vars` and `.env` files are ignored by git for that reason. An `.npmrc` file is not ignored, because it can hold harmless settings: never put a token in it.
- **Your Cloudflare account or machine is your data.** Anyone with access to your Cloudflare account, or to the Docker machine and its `housekey-data` volume, can read the database and take over the instance. Protect the account with two-factor authentication and keep backups as private as the machine.
- **Modules and apps are trusted code.** Modules run with full database access; app folders are public, so never put secrets or personal data in an app.

The [security model](https://github.com/UseHousekey/housekey#security-model) explains the rest, the [free plan limits](https://github.com/UseHousekey/housekey#free-plan-limits) what fits on Cloudflare's free plan. Please report security problems in Housekey privately, as described in its [security policy](https://github.com/UseHousekey/housekey/blob/main/SECURITY.md), not in a public issue.

## Documentation

- [Housekey](https://github.com/UseHousekey/housekey): features, how it works, security model and free plan limits.
- [App contract](https://github.com/UseHousekey/housekey/blob/main/docs/app-contract.md): how to build an app.
- [Module contract](https://github.com/UseHousekey/housekey/blob/main/docs/module-contract.md): how to write a server module.
- [Architecture](https://github.com/UseHousekey/housekey/blob/main/docs/architecture.md): components, request flow, data model and migrations.
- [Changelog](https://github.com/UseHousekey/housekey/blob/main/CHANGELOG.md): what changed in each version.

## Support

Housekey is free and open source. If it's useful to you, you can [buy me a coffee on Ko-fi](https://ko-fi.com/devJasper).

## License

[MIT](LICENSE)
