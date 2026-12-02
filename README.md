# Japan Finder

A phone web app for finding restaurants and clothing shops in Japan: search near your
GPS location or by area (Shinjuku, Shibuya, Namba…), save favorites, and see everything on
a map. Every restaurant has a one-tap **Tabelog** button, and you can save restaurants
straight from a Tabelog link.

## Why not Tabelog data directly?

Tabelog has no public API and its terms forbid scraping. So listings, ratings, hours and
locations come from the **Google Places API**, and Tabelog is one tap away:

- **Tabelog** on each restaurant opens Tabelog's own search for that restaurant's phone
  number, which matches one restaurant whatever language the name is in. If Google has
  no phone number it falls back to a Google search of tabelog.com (**via Google**).
- **Browse Tabelog's own list** above the results opens Tabelog's listing for the same
  spot or area, for places Google doesn't show.
- **+ Tabelog link** (Saved tab): paste a link from Tabelog's Share button; the app finds
  the place on Google so it shows on your map, and the Tabelog button then opens that page.
- **Edit** on a saved place lets you attach a Tabelog link and a note.

## Install on your phone

1. Open <https://jiezheng2020.github.io/travel-finder/> in Safari (iPhone) or Chrome (Android).
2. iPhone: Share → **Add to Home Screen**. Android: menu → **Install app**.
3. Open it from the home screen, tap ⚙︎ and paste your Google API key.
4. Allow location when asked.

## Getting a Google Places API key (about 5 minutes)

1. Go to <https://console.cloud.google.com/>, create a project (e.g. "Japan Finder").
2. Enable billing on it. Google requires a card, but personal use stays within the free
   monthly allowance; you can also set a budget alert.
3. APIs & Services → Library → enable **Places API (New)**.
4. APIs & Services → Credentials → **Create credentials → API key**.
5. Restrict the key: *Application restrictions* → **Websites**, add the app's URL
   (`https://jiezheng2020.github.io/*`); *API restrictions* → **Places API (New)** only.
6. Paste the key into the app's Settings. It is stored only on your phone.

Photos are off by default (Settings) because they use extra quota.

## Accounts and sync (optional, free)

Sign in from Settings to keep favorites, notes and your API key in step between your
phone and your computer. This uses Firebase (Google's free tier). One-time setup:

1. Go to <https://console.firebase.google.com/> → **Add project**. You can pick the same
   Google Cloud project you made for the Places key.
2. **Build → Authentication → Get started**, then enable **Email/Password** and **Google**.
3. **Authentication → Settings → Authorized domains → Add domain**: `jiezheng2020.github.io`.
4. **Build → Firestore Database → Create database** (production mode, any region, e.g.
   `asia-northeast1` Tokyo). Open the **Rules** tab, paste the contents of
   [`firestore.rules`](firestore.rules) and **Publish**.
5. **Project settings (gear) → Your apps → Web (`</>`)**, register an app, and copy the
   `firebaseConfig` values into [`src/firebaseConfig.ts`](src/firebaseConfig.ts).

Those config values are public identifiers, not secrets; the Firestore rules are what
keep each account's data private. With the config left empty the app works without
accounts and stores everything on the device.

The first time you sign in on a device, places already saved there are merged into your
account. After that, changes on one device show up on the others within a second or two.

To test sync locally without a Firebase project:

```sh
npx firebase-tools emulators:start --only auth,firestore --project demo-japan-finder
VITE_FIREBASE_EMULATOR=1 npm run dev
```

## Develop

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

Optionally put `VITE_GOOGLE_PLACES_KEY=...` in `.env.local` to skip entering the key.

Stack: Vite + React + TypeScript, Leaflet with OpenStreetMap tiles, `vite-plugin-pwa`.
Favorites are stored in the browser, and in Firestore when signed in (Settings → Back up / Restore also works).
