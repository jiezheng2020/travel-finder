# Japan Finder

A phone web app for finding restaurants and clothing shops in Japan: search near your
GPS location or by area (Shinjuku, Shibuya, Namba…), save favorites, and see everything on
a map. Every restaurant has a one-tap **Tabelog** button, and you can save restaurants
straight from a Tabelog link.

## Why not Tabelog data directly?

Tabelog has no public API and its terms forbid scraping. So listings, ratings, hours and
locations come from the **Google Places API**, and Tabelog is one tap away:

- **Find on Tabelog** opens a search that lands on the restaurant's Tabelog page.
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

## Develop

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

Optionally put `VITE_GOOGLE_PLACES_KEY=...` in `.env.local` to skip entering the key.

Stack: Vite + React + TypeScript, Leaflet with OpenStreetMap tiles, `vite-plugin-pwa`.
Favorites are stored in the browser (Settings → Back up / Restore to move them).
