# Medsis server, on cPanel

The online half of Medsis: Google sign-in, sealed copies of a record, and sealed updates for family. Everything it stores was encrypted on a laptop first, so it cannot read any of it.

The app never connects to Postgres itself. If it did, the database password would be inside every copy of Medsis.

Your cPanel needs three things: **PostgreSQL Databases** (version 10 or newer), **Setup Node.js App** (Node 18 or newer), and **HTTPS** on the domain. If one is missing, ask the host.

## 1. The database

In cPanel, open **PostgreSQL Databases**. Create a database, create a user with a long password of letters and numbers only, and add the user to the database. cPanel puts your account name in front of both names.

The server makes its own tables the first time it starts.

## 2. Google

At [console.cloud.google.com](https://console.cloud.google.com):

1. Make a project, and fill in the **OAuth consent screen**: External, with the scopes `openid`, `email` and `profile`.
2. Under **Credentials**, create an **OAuth client ID** of type **Desktop app**. Keep the client ID and secret for step 3.
3. While the consent screen is in "Testing", only the test users you list there can sign in. Publish it when others should.

## 3. The server

On your computer, run `npm run server`. It makes one file, `server/dist/app.js`.

In cPanel, open **Setup Node.js App** and create an application:

| Field | Value |
|---|---|
| Node.js version | 18 or newer |
| Application mode | Production |
| Application root | `medsis-server` |
| Application URL | a subdomain or folder, such as `medsis.yourdomain.com` |
| Application startup file | `app.js` |

Add these environment variables on the same page, never in a file that is shared:

| Name | Value |
|---|---|
| `DATABASE_URL` | `postgres://USER:PASSWORD@127.0.0.1:5432/DATABASE` |
| `GOOGLE_CLIENT_ID` | from step 2 |
| `GOOGLE_CLIENT_SECRET` | from step 2 |

Upload `app.js` into `medsis-server` with File Manager, then press **Restart**. There is nothing to install.

Open `https://medsis.yourdomain.com/health`. It should show `{"ok":true}`.

## 4. The app

Put the address in `resources/online.json`, then build Medsis again:

```json
{ "server": "https://medsis.yourdomain.com" }
```

The app refuses an address without HTTPS, except on the same computer. With an empty address, Medsis works only offline and shows no Google button.

## Trying it on your own computer first

Save the file Google gave you as `server/google.json` (git ignores it). With Docker running, `npm start` or `npm run dev` then starts Postgres, the server and Medsis together. `resources/online.json` already points to it. (`npm run server:local` starts the server alone.)

## If something is wrong

| What you see | Look at |
|---|---|
| `/health` shows an error page | The app's log in cPanel. It names the missing variable, or says why the database refused. |
| "Google did not accept this sign-in" | The client ID and secret, and that the client is of type Desktop app. |
| It never gets past "Saving online…" | The host's firewall (ModSecurity) or its upload limit. Medsis sends up to 8 MB at a time, or up to 35 MB for a single very large paper. |

## Good to know

- Turn on backups for the database in cPanel.
- If two laptops change the same thing while apart, the newest edit wins. The other is kept, still sealed, in `old_items` for 90 days.
- Each person has 1 GB of room.
- Someone who loses their recovery code and every laptop cannot get their record back. Nobody can open it, including you.
