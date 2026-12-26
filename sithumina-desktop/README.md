# Sithumina Admin (desktop app)

The Admin dashboard as a Windows desktop app. The public website (`../sithumina`, deployed
on Vercel) has no Admin in it: the website build removes the Admin pages, and the website
refuses any Admin sign-in. Both talk to the same Firebase database.

## What it does

- Starts the Admin server on this computer only (127.0.0.1, a free port; nothing reachable
  from the network) and shows it in a window.
- Uses a Firebase **service account key** chosen once on first start. The key is stored
  encrypted with Windows (DPAPI) and is given only to the local server. Change it later from
  the menu: Admin, Change Firebase key.
- Admin signs in with the Admin ID and password as before. Bookings, riders, lorries and
  payments are written to Firebase, so customers see them on the website by phone number.

## Install on an admin PC

1. Run `Sithumina Admin Setup <version>.exe`.
2. On first start choose the service account key `.json` (Firebase console: Project settings,
   Service accounts, Generate new private key). Keep that file private.

## Build the installer

```
cd ../sithumina && npm install          # once
cd ../sithumina-desktop && npm install  # once
npm run dist                            # builds the Admin server, then dist/Sithumina Admin Setup <version>.exe
```

`npm run build:app` builds only the Admin server into `./server`; `npm start` runs it in
Electron without making an installer. The public Firebase settings come from
`../sithumina/.env` at build time. The service account key is never baked into the app.

The installer is not code signed, so Windows SmartScreen may ask for confirmation on first run.

## Website (Vercel)

`npm run build` in `../sithumina` runs `scripts/prepare-web-build.mjs` first. On Vercel
(`VERCEL=1`) it deletes `src/app/admin` from the build checkout. Elsewhere it changes nothing.
