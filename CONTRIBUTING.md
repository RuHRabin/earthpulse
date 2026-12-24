# Contributing to EarthPulse

Thanks for considering it. This project is intentionally small and dependency-light, so most contributions are approachable even without prior context.

## Ways to help

- **Pick something from the roadmap** in [README.md](README.md#roadmap--good-first-issues).
- **Report a bug** — open an issue with what you expected vs. what happened. If it's a data issue, include a link to the specific USGS or NWS event if you can.
- **Improve the data pipeline** (`scripts/fetch_earthquake_data.py`) — more hazard types, better aggregation, smarter history retention.
- **Improve the dashboard** (`js/`, `css/style.css`) — every panel is its own module, so you can usually work on one without touching the others.

## Local setup

No build step, no dependencies to install for the frontend. For the Python script, the standard library is all you need (3.10+).

```bash
git clone https://github.com/RuHRabin/earthpulse.git
cd earthpulse

# Preview the site
python3 -m http.server 8000
# open http://localhost:8000

# Run the data pipeline
python3 scripts/fetch_earthquake_data.py
```

## Add your language

The dashboard's text lives in one file per language, and you don't need to know JavaScript to translate it.

1. Copy `js/lang/en.js` to `js/lang/<code>.js`, for example `es.js` for Spanish.
2. Translate the text on the right of each colon. Leave the names on the left, anything in `{braces}`, and the links and `<strong>` tags as they are. Numbers written inside a sentence are yours to localise; the ones in `{braces}` are done for you.
3. If your language has more plural forms than English, add them next to the `_one` and `_other` versions, for example `history_days_few`.
4. Add one line to `LANGUAGES` at the top of `js/i18n.js`.
5. Run `node --test scripts/test_frontend.mjs`. It lists anything missing.
6. Preview it at `http://localhost:8000/?lang=<code>`.

If you add or change English text, change it in both `index.html` and `js/lang/en.js`, and add the new key to the other languages. The same test checks this.

## Upgrade a CDN library

Libraries are pinned to an exact version with an SRI hash. To upgrade one, change the version in the URL in `index.html` and `bangladesh.html`, then replace `integrity` with the output of:

```bash
curl -s <the new URL> | openssl dgst -sha384 -binary | openssl base64 -A | sed 's/^/sha384-/'
```

## Before opening a PR

- Run `python -m py_compile scripts/*.py` — the same check CI runs.
- If you changed the pipeline, run `python scripts/test_earthquake_data.py`.
- If you touched `index.html` or `js/`, run `node --test scripts/test_frontend.mjs` (Node 22 or newer, nothing to install), then open `index.html` in a browser and check the console for errors.
- Keep the Python pipeline dependency-free if at all possible — it's a deliberate design choice (see the README's "Why this architecture" section) that keeps CI simple and fast.
- If you're adding a new data source, prefer ones that are free and require no API key, so anyone can fork this repo and have it work immediately with zero configuration.

## Design

The visual language is deliberately grounded in seismology and cartography rather than generic dashboard defaults — see the comment at the top of `css/style.css` for the reasoning. If you're adding UI, try to keep color meaningful (it should encode magnitude/severity, not decorate) rather than purely aesthetic.

## Code of conduct

Be kind, assume good faith, and keep discussion focused on the work. This is a small project built for the public good — let's keep it a pleasant place to contribute.
