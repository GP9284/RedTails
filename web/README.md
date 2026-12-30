# RedTails web app

Virgin Atlantic flights on a map and in a list, each headed by the aircraft's name, with its route, how far it has got
and roughly how long is left. Choose a flight for photos of the aircraft to swipe through, when it took off,
when it's due to land and how long the flight is. You can search by plane name, flight, city,
airport code (LHR or EGLL) or registration, and **Filters** narrows the list and the map by where a flight is from
and to, whether it's in the air, and the type of aircraft.
Tick **I’ve flown on this plane** to mark an aircraft. Ticks are saved on your device only.
**My planes** lists the whole fleet to tick off, counts how many you've flown on, and can show just those, or the rest.

## Put it on your iPhone or iPad

1. In the repository on GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**. This is only needed once.
2. Merge to `main`. The **Web app** workflow tests the app and publishes it. If it ran before step 1, open it under **Actions** and choose **Run workflow**.
3. Open the published address in Safari, tap **Share**, then **Add to Home Screen**.

## Turn on live flights

Until this is done the app shows made-up sample flights, and says so.

The position service, [adsb.lol](https://adsb.lol), doesn't let web pages ask it directly, so a small
relay has to sit in between. [`relay/worker.js`](relay/worker.js) is one for Cloudflare Workers.

1. Make a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.
2. Create a Worker, replace its code with `relay/worker.js` and deploy it.
3. Put the Worker's address in [`app/js/config.js`](app/js/config.js) and merge to `main`.

4. Give the relay a free [adsb.lol key](https://www.adsb.lol/docs/open-data/free-adsb-api): in the
   Worker's **Settings → Variables and Secrets**, add a **Secret** named `ADSB_LOL_KEY`. Don't put
   the key in this repository. Without one, adsb.lol often refuses the relay.

### Remember planes that fly out of range

The receivers can't hear much over oceans. The relay can keep each plane's last position until it's heard again.

1. In Cloudflare, open **Storage & Databases → KV** and create a namespace, for example `redtails`.
2. Open the Worker, then **Settings → Bindings → Add → KV namespace**. Set the variable name to `PLANES`, choose the namespace and deploy.
3. In the Worker's **Settings**, find **Cron Triggers** (under **Triggers**) and add `*/5 * * * *`.

Every five minutes is 288 requests a day, which leaves room within adsb.lol's daily allowance for the app itself.

If the app is published somewhere other than `gp9284.github.io`, add that address to `ALLOWED` in the relay.

## Run it on a computer

There's nothing to install or build. In this folder, `npm start` serves the app at
http://localhost:8000, and `npm test` runs the tests. They need Python 3 and Node 20.12 or newer.

## Known limits

- **Coverage.** Positions come from volunteers' ground receivers, so flights disappear over
  mid-ocean and remote areas. They stay listed as "Out of range" with their last position,
  if the app had seen them.
- **No position.** Some planes are heard without saying where they are. They're listed, but not put on the map.
- **Daily allowance.** adsb.lol allows 500 requests a day without a key, counted by network
  address, and Cloudflare's addresses are shared with other people's Workers. A free key raises
  the limit. The relay asks at most about once a minute in each Cloudflare location it runs in.
- **Routes** are looked up by callsign on [adsbdb.com](https://adsbdb.com) and can be wrong or
  missing. A route that contradicts the aircraft's position or heading is hidden.
- **Lines and times** are great-circle estimates, not the filed flight path or a schedule. The
  position feed has no departure or arrival times, so they're worked out from distance and speed
  and can be out by half an hour or more. A take-off is exact only if the app was open to see it.
- **Photos** come from [Wikimedia Commons](https://commons.wikimedia.org), found by registration.
  They're of the right aircraft but may be a few years old, and a new one may have none. Each is
  shown with its photographer and licence, which must stay.
- **Aircraft of another type** than the four in the fleet, such as a leased stand-in, won't appear.

## Layout

- `app/`: everything that's published
- `app/js/flights.js`: which aircraft count, their status, and remembering those out of range
- `app/js/sources.js` and `app/js/feed.js`: fetching positions and routes, and putting them together
- `app/js/app.js` and `app/js/map.js`: the list and the map
- `app/js/photos.js`: finding a photo of an aircraft
- `app/js/names.js`: each aircraft's name, and who is on its nose where Virgin says. Add new ones
  here as they join the fleet. The nose artwork belongs to Virgin, so don't copy it into the app
- `app/js/samples.js`: the made-up flights
- `app/sw.js`: lets the app open offline. New files need adding to its list
- `relay/`: the relay for live positions
- `tests/`: tests for the parts that don't need a browser

## Before going further

- adsb.lol data is [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
- Route data has its own [conditions](https://adsbdb.com) on copying and publishing.
- Map tiles are OpenStreetMap's own: free for light use, with no guarantee, and not to be saved
  for offline use. See the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/).
- The map library, [Leaflet](https://leafletjs.com), is loaded from unpkg, so the map needs a connection.
- "Virgin" and "Virgin Atlantic" are trademarks. RedTails has its own name and icon; keep the
  unofficial notice and don't add their logo.

The type is Montserrat, used under the SIL Open Font License, in `app/fonts`. It stands in for
Gotham, the font on Virgin Atlantic's site, which needs a paid licence.
