<h1 align="center">🌍 EarthPulse</h1>

<p align="center">
  A free, ad-free earthquake and severe-weather dashboard that runs <b>with no server, no API keys and no accounts</b>.<br>
  Fork it, flip two switches, and you have your own live copy in about two minutes.
</p>

<p align="center">
  <a href="https://ruhrbin.site/earthpulse/"><b>Live demo</b></a> ·
  <a href="https://ruhrbin.site/projects/earthpulse">Case study</a> ·
  <a href="#deploy-your-own-copy">Deploy your own</a> ·
  <a href="CONTRIBUTING.md">Contribute</a> ·
  <a href="#roadmap--help-wanted">Roadmap</a>
</p>

<p align="center"><img src="docs/screenshot.webp" alt="EarthPulse dashboard showing a world map of earthquakes from the last 24 hours" width="900"></p>

## What you get

- **World map** of earthquakes from the last 24 hours, 7 days or 30 days, sized and coloured by magnitude, with a minimum-magnitude filter, hover tooltips and plain-language popups ("what would this feel like?")
- **A link to any earthquake**: open one on the map and press *Copy link*, or copy it from the address bar
- **Earthquakes near me**: one click finds recent quakes within a radius you choose and draws them on the map. You can also choose any place on the map instead. Your location is used only in your browser and is never sent or stored
- **24-hour replay**: press play, or drag the slider, to watch the past day's earthquakes appear in the order they happened
- **Tectonic plate boundaries** as an optional map layer, so you can see why quakes happen where they do
- **Tsunami messages**: the latest bulletins from the two US Tsunami Warning Centers (Pacific, Caribbean, US and Canada), with a banner while a warning, advisory, watch or threat message is in force
- **Other hazards worldwide**: cyclones, floods, volcanoes, wildfires and droughts from GDACS, as a filterable list and an optional map layer
- **Get told about big ones**: browser notifications for new M5+, M6+ or M7+ quakes and serious tsunami messages while the page is open, and an Atom feed (`data/feed.xml`) of M6+ quakes for any feed reader
- **Summary stats**: quake count, strongest quake, average magnitude, active US weather alerts
- **Charts**: magnitude distribution and a 7-day trend
- **Long-range history chart** built from `data/history.csv` (30 days / 90 days / 1 year / all)
- **Where it's shaking**: the most active countries and regions over 7 days; click a row to filter the table
- **Install it, and use it offline**: add EarthPulse to a phone's home screen or a desktop. Without a connection it opens with the last data it saved (the map background needs a connection)
- **Put the map on your own site**: *Copy embed code* gives you an `<iframe>` with the period, filters and layers you chose
- **Compare two magnitudes**: see how many times more energy one earthquake releases than another
- **Go-bag checklist**: tick off what you have packed; it is saved only in your browser
- **English, Bangla, Spanish and Indonesian**: pick a language in the header, or link to one with `?lang=bn`. Adding another takes one file ([how to](CONTRIBUTING.md#add-your-language)). Place names, weather alerts and official bulletins stay in English, as published
- **Light and dark themes**: follows your OS, with a toggle in the header
- **Bangladesh hazard watch** (`bangladesh.html`, in Bangla and English): a 3-day risk outlook for heavy rain, heat, strong wind and thunderstorms, raised only when at least 2 of 3 weather models (ECMWF, NOAA GFS, DWD ICON) agree; a 7-day forecast for the 8 divisions and Cox's Bazar; a Copernicus GloFAS river-flow outlook with its uncertainty band; earthquakes near Bangladesh; Bay of Bengal cyclones and floods from GDACS; preparedness tips and emergency numbers. These are indicative model outputs, **not official warnings**: the page points people to BMD and FFWC
- **Searchable table** of significant quakes (M4.5+ over 30 days): filter by magnitude and country/region, sort any column, jump to a quake on the map, download the rows as CSV or GeoJSON (for QGIS and other mapping tools), or copy a link to the filtered view (filters live in the URL)
- **US severe-weather alerts** from the National Weather Service: filter by severity, search by state/county/alert type, and see when each alert expires
- **"Reading the numbers" guide** explaining magnitude, depth and the tsunami flag in plain language
- **Helpful status messages**: a warning if the data has gone stale, a retry button if loading fails, and auto-refresh when you return to the tab
- **Keyboard shortcut**: press <kbd>/</kbd> to jump to the earthquake search
- **A history file** (`data/history.csv`) that grows every day, so you own the data
- **Earthquake safety guidance**

## Why it is different

Most dashboards need a database, a backend, or a paid hosting plan. EarthPulse needs only GitHub:

| | |
|---|---|
| **Data updates** | A GitHub Actions cron job fetches the feeds every 15 minutes and commits the result |
| **Hosting** | GitHub Pages |
| **Backend / database** | None |
| **API keys, secrets, third-party accounts** | None |
| **Build step** | None (plain HTML, CSS and JavaScript ES modules) |
| **Script dependencies** | Python standard library only |

That makes it easy to read, easy to fork, and cheap to keep running forever.

## Deploy your own copy

1. **Fork** this repository.
2. **Settings → Actions → General → Workflow permissions** → choose *Read and write permissions*.
3. **Settings → Pages** → Source: *Deploy from a branch* → branch `main`, folder `/ (root)`.
4. **Actions** tab → open *Update hazard data* → **Run workflow**.
5. Your site appears at `https://<your-username>.github.io/<repo-name>/`.
6. Set `SITE_URL` in `scripts/fetch_earthquake_data.py` to that address, so links in your Atom feed point to your copy.

## How it works

```
USGS earthquake feeds ─┐
                       ├─► scripts/fetch_earthquake_data.py ─► data/latest.json
NWS alerts API ────────┤      (GitHub Actions, every 15 min)   data/history.csv
NOAA tsunami bulletins ┤                                       data/feed.xml
GDACS hazard events ───┘
                                                                    │
                          index.html + js/*.js (MapLibre GL) ◄──────┘
                          served by GitHub Pages
```

Map tiles come from [OpenFreeMap](https://openfreemap.org/). The JavaScript is split into small modules (`map.js`, `charts.js`, `table.js`, `alerts.js`, `stats.js`, `countries.js`, `nearby.js`, `playback.js`, `tsunami.js`, `hazards.js`, `notify.js`, `compare.js`, `checklist.js`, `offline.js`, `theme.js`, `i18n.js`) so each part can be understood on its own.

## Data sources

- [USGS Earthquake Hazards Program](https://earthquake.usgs.gov/) GeoJSON feeds
- [National Weather Service](https://www.weather.gov/documentation/services-web-api) alerts API (United States only)
- [US Tsunami Warning Centers](https://www.tsunami.gov/) (NOAA) bulletins
- [GDACS](https://www.gdacs.org/) worldwide cyclones, floods, volcanoes, wildfires and droughts
- [OpenFreeMap](https://openfreemap.org/) base map
- [PB2002 plate boundaries](https://github.com/fraxen/tectonicplates) by Peter Bird (2003), converted by Hugo Ahlenius, Nordpil (ODC-By), simplified here

Please credit these sources if you publish your own copy.

## ⚠️ Not an official warning system

EarthPulse is for awareness and education. Data refreshes every 15 minutes, which is **too slow for life-safety alerts**. In an emergency, follow your national authorities and official alert channels.

## Roadmap &amp; help wanted

Pick anything below. Items marked 🟢 are small and beginner-friendly, and each has (or will have) a matching issue labelled `good first issue`.

- [x] 🟢 Light / dark theme toggle (follows the OS setting, with a header toggle)
- [x] 🟢 SRI hashes on the CDN `<script>` tags (supply-chain hardening)
- [x] 🇧🇩 **Bangladesh page in Bangla**, which can serve as a template for other regions
- [ ] Official FFWC river water levels against danger levels on the Bangladesh page (the FFWC API needs registration with BWDB, so it would need a repository secret)
- [x] 🌐 Translation groundwork, with the dashboard in Bangla, Spanish and Indonesian
- [ ] 🟢 🌐 **More languages** (many high-risk regions are not English-first). See [Add your language](CONTRIBUTING.md#add-your-language)
- [x] Per-country / per-region breakdown view (parsed from USGS place names; a reverse-geocoded version would be more precise)
- [x] Worldwide cyclones, floods, volcanoes, wildfires and droughts (GDACS)
- [x] Tsunami messages from the US Tsunami Warning Centers
- [ ] 🌊 Tsunami bulletins for the Indian Ocean and other regions (needs a free, key-less data source)
- [x] Long-range historical chart from `data/history.csv`
- [x] "Earthquakes near me" (browser geolocation, computed on-device)
- [x] Notifications for M5+/M6+/M7+ events while the page is open, and an Atom feed
- [ ] Notifications when the page is closed (the service worker is there; it still needs a push sender, which needs a server)
- [x] Installable app that opens offline
- [x] Embeddable map, links to single earthquakes, and a 7-day and 30-day map
- [ ] React / Next.js rewrite *(only if it keeps the zero-cost, zero-server property)*

New ideas are welcome. Open an issue or start a discussion.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). In short: fork, make a small change, open a pull request. You do not need to be an expert. Translations, documentation fixes and bug reports are all real contributions.

[Questions or ideas? Join the Discussions tab.](https://github.com/RuHRabin/earthpulse/discussions)

## Author

EarthPulse was started by **Rakib Ul Hasan Rabin** ([ruhrbin.site](https://ruhrbin.site), [GitHub](https://github.com/RuHRabin), [X](https://x.com/RuHRabin)) and is open to contributors.

## License

[MIT](LICENSE). Data belongs to the respective providers and is subject to their terms.
