#!/usr/bin/env python3
"""
EarthPulse data pipeline
=========================
Fetches live earthquake data from the USGS Earthquake Hazards Program and
active severe weather alerts from the US National Weather Service, tsunami
messages from the US Tsunami Warning Centers, plus cyclones, floods, volcanoes, wildfires and droughts from GDACS, then writes a
compact summary JSON that the static frontend reads directly, and an Atom feed
of M6+ earthquakes that anyone can subscribe to.

All of these APIs are free, public, and require no authentication or API key.
This script uses only the Python standard library on purpose -- no
`pip install` step is needed in CI, which removes an entire class of
CI failures (dependency resolution, version drift, etc).

Run it directly:
    python scripts/fetch_earthquake_data.py

It is normally invoked on a schedule by
.github/workflows/update-data.yml, which commits the resulting files
in data/ back to the repository. GitHub Pages then serves the updated
files automatically -- no separate deploy step is required.
"""
from __future__ import annotations

import csv
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

# ---------------------------------------------------------------------------
# Data sources (all free, keyless, official feeds)
# ---------------------------------------------------------------------------
USGS_DAY_ALL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson"
USGS_WEEK_M25 = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
USGS_MONTH_M45 = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson"
NWS_ACTIVE_ALERTS = "https://api.weather.gov/alerts/active?status=actual&message_type=alert"
TSUNAMI_SITE = "https://www.tsunami.gov"
GDACS_SEARCH = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH"

# NWS asks every consumer to identify itself with a descriptive User-Agent.
# If you fork this project, it's good practice to point this at your own
# repo/contact so NWS can reach you if they ever need to.
USER_AGENT = "EarthPulse/1.0 (https://github.com/RuHRabin/earthpulse)"

# Public address of the dashboard, used for links inside the Atom feed.
# If you fork this project, change it to your own GitHub Pages address.
SITE_URL = "https://ruhrbin.site/earthpulse/"

REQUEST_TIMEOUT = 20
MAX_RETRIES = 3

# A normal month has roughly 500-800 M4.5+ quakes, so this keeps all 30 days and
# only guards against a runaway file during an extreme aftershock sequence.
SIGNIFICANT_LIMIT = 1500

FEED_MIN_MAGNITUDE = 6.0

# GDACS event types (EQ is left out: USGS already covers earthquakes).
HAZARD_TYPES = ("TC", "FL", "VO", "WF", "DR")
HAZARD_SEARCH_DAYS = 30
HAZARD_RECENT_DAYS = 7
HAZARD_LIMIT = 60

# The two US Tsunami Warning Centers, and the bulletins ("products") each one
# publishes. A single earthquake can produce several, for different coasts.
TSUNAMI_CENTRES = {
    "ntwc": ("PAAQ", ("WEAK51", "WEAK53", "WEXX32")),
    "ptwc": ("PHEB", ("WEPA40", "WEPA42", "WECA40", "WECA41", "WECA42", "WECA43",
                      "WEHW40", "WEHW42", "WEGM40", "WEGM42", "WEZS40", "WEZS42")),
}
# Threat messages for other countries. They carry no level, only a headline.
TSUNAMI_INTERNATIONAL = ("WEPA40", "WECA41")
TSUNAMI_RECENT_DAYS = 7
# Most serious first.
TSUNAMI_LEVELS = ("warning", "threat", "advisory", "watch", "cancellation", "information")

MAGNITUDE_BUCKETS = ["<3", "3-4", "4-5", "5-6", "6-7", "7+"]


# ---------------------------------------------------------------------------
# Networking
# ---------------------------------------------------------------------------
def fetch(url: str, parse, accept: str):
    """GET a URL and parse the text, retrying on transient failures.

    Returns None (rather than raising) on final failure so a single flaky
    source never crashes the whole pipeline -- the caller decides how to
    degrade gracefully.
    """
    last_error: Exception | None = None
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            request = urllib.request.Request(
                url,
                headers={"User-Agent": USER_AGENT, "Accept": accept},
            )
            with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT) as response:
                return parse(response.read().decode("utf-8", "replace"))
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError,
                json.JSONDecodeError, OSError) as error:
            last_error = error
            print(f"[warn] attempt {attempt}/{MAX_RETRIES} failed for {url}: {error}",
                  file=sys.stderr)
            if attempt < MAX_RETRIES:
                time.sleep(2 * attempt)
    print(f"[error] giving up on {url}: {last_error}", file=sys.stderr)
    return None


def fetch_json(url: str) -> dict | None:
    return fetch(url, json.loads, "application/json")


def fetch_text(url: str) -> str | None:
    return fetch(url, str, "*/*")


# ---------------------------------------------------------------------------
# Country / region attribution
# ---------------------------------------------------------------------------
# USGS only gives a free-text `place` string, e.g. "148 km WSW of Tual,
# Indonesia" or "10 km N of Ridgecrest, CA". There is no country field, and
# reverse-geocoding every quake would need a paid/limited API -- so we parse
# the string. It is a best-effort heuristic, good for a "where is it
# shaking?" overview rather than for legal/administrative boundaries.
US_STATE_ABBR = {
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL",
    "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT",
    "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI",
    "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY", "DC",
}
# "Georgia" is deliberately absent: USGS uses it for the country, and the
# state is written "GA".
US_STATE_NAMES = {
    "alabama", "alaska", "arizona", "arkansas", "california", "colorado",
    "connecticut", "delaware", "florida", "hawaii", "idaho", "illinois",
    "indiana", "iowa", "kansas", "kentucky", "louisiana", "maine", "maryland",
    "massachusetts", "michigan", "minnesota", "mississippi", "missouri",
    "montana", "nebraska", "nevada", "new hampshire", "new jersey", "new mexico",
    "new york", "north carolina", "north dakota", "ohio", "oklahoma", "oregon",
    "pennsylvania", "rhode island", "south carolina", "south dakota", "tennessee",
    "texas", "utah", "vermont", "virginia", "washington", "west virginia",
    "wisconsin", "wyoming", "puerto rico",
}
# Puerto Rico is reported as its own place by USGS, so keep it separate.
US_STATE_NAMES.discard("puerto rico")

COUNTRY_ALIASES = {
    "fiji islands": "Fiji",
    "fiji region": "Fiji",
    "fiji": "Fiji",
    "kermadec islands": "Kermadec Islands (NZ)",
    "kermadec islands region": "Kermadec Islands (NZ)",
    "sumatra": "Indonesia",
    "south sandwich islands": "South Sandwich Islands",
    "south sandwich islands region": "South Sandwich Islands",
    "russia": "Russia",
    "gulf of california": "Mexico",
}
# Names that begin with a compass word but are places of their own, so
# "North Korea" is not read as "north of Korea".
COMPASS_NAMES = (
    "north korea", "south korea", "south africa", "south sudan", "east timor",
    "western sahara", "central african republic", "northern mariana islands",
    "north macedonia", "northern ireland", "central america",
    "south georgia island", "south shetland islands", "south orkney islands",
    "south sandwich islands",
)
OPEN_OCEAN_WORDS = ("ridge", "rise", "ocean", " sea", "trench", "fracture zone",
                    "plateau", "basin", "antarctic")
OPEN_OCEAN_LABEL = "Open ocean / ridges"

_DIRECTION_PREFIX = re.compile(
    r"^(?:off the |near the |off |near |offshore )?"
    r"(?:(?:east central|west central|northeast|northwest|southeast|southwest|"
    r"northern|southern|eastern|western|central|north|south|east|west)\b"
    r"(?: of the| of)? ?)+"
    r"(?:coast of |the )?",
    re.IGNORECASE,
)


def _is_us(text: str) -> bool:
    lowered = text.lower()
    if "baja" in lowered:
        return False
    return any(re.search(rf"\b{re.escape(name)}\b", lowered) for name in US_STATE_NAMES)


def _strip_directions(text: str) -> str:
    """Drop leading compass phrases: "south of the Fiji Islands" -> "Fiji Islands"."""
    text = re.sub(r"^offshore ", "", text, flags=re.IGNORECASE)
    while not text.lower().startswith(COMPASS_NAMES):
        shorter = re.sub(r"^(?:off|near) the (?:\w+ )?coast of ", "", text, flags=re.IGNORECASE)
        if shorter == text:
            shorter = _DIRECTION_PREFIX.sub("", text, count=1).strip()
        if not shorter or shorter == text:
            break
        text = shorter
    return text


def country_from_place(place: str | None) -> str:
    """Best-effort country/region label from a USGS `place` string."""
    if not place:
        return "Unknown"
    place = place.strip()

    if "," in place:
        tail = place.rsplit(",", 1)[-1].strip()
        if tail.upper() in US_STATE_ABBR or tail.lower() in US_STATE_NAMES:
            return "United States"
    else:
        tail = place
        if _is_us(tail) and tail.lower() not in COUNTRY_ALIASES:
            return "United States"

    if tail.lower() in COUNTRY_ALIASES:
        return COUNTRY_ALIASES[tail.lower()]

    # Strip leading compass phrases: "south of the Fiji Islands" -> "Fiji Islands".
    # Only for comma-less descriptive places: after a comma the tail is already
    # a proper name ("Western Sahara", "South Africa") that must stay intact.
    cleaned = tail
    if "," not in place:
        cleaned = _strip_directions(tail)
    lowered = cleaned.lower()

    if lowered in COUNTRY_ALIASES:
        return COUNTRY_ALIASES[lowered]
    if any(word in f" {lowered}" for word in OPEN_OCEAN_WORDS):
        return OPEN_OCEAN_LABEL
    if lowered.endswith(" region"):
        cleaned = cleaned[: -len(" region")]
        return COUNTRY_ALIASES.get(cleaned.lower(), cleaned)
    return cleaned[:1].upper() + cleaned[1:]


def build_country_summary(quakes: list[dict], limit: int = 15) -> list[dict]:
    """Aggregate quakes by country/region: count, strongest, and share."""
    groups: dict[str, list[dict]] = defaultdict(list)
    for quake in quakes:
        groups[quake["country"]].append(quake)

    rows = []
    for country, items in groups.items():
        strongest = max(items, key=lambda q: q["mag"])
        rows.append({
            "country": country,
            "count": len(items),
            "max_magnitude": strongest["mag"],
            "strongest_place": strongest["place"],
            "strongest_url": strongest["url"],
        })
    rows.sort(key=lambda r: (-r["count"], -r["max_magnitude"], r["country"]))
    return rows[:limit]

# ---------------------------------------------------------------------------
# Earthquakes
# ---------------------------------------------------------------------------
def parse_quake_feature(feature: dict) -> dict:
    props = feature.get("properties", {}) or {}
    geometry = feature.get("geometry", {}) or {}
    coords = geometry.get("coordinates") or [None, None, None]
    lon, lat, depth_km = (list(coords) + [None, None, None])[:3]

    epoch_ms = props.get("time")
    iso_time = (
        datetime.fromtimestamp(epoch_ms / 1000, tz=timezone.utc).isoformat()
        if epoch_ms else None
    )

    return {
        "id": feature.get("id"),
        "mag": props.get("mag"),
        "place": props.get("place"),
        "country": country_from_place(props.get("place")),
        "time": iso_time,
        "lat": lat,
        "lon": lon,
        "depth_km": depth_km,
        "tsunami": bool(props.get("tsunami")),
        "alert": props.get("alert"),  # USGS PAGER level: green/yellow/orange/red
        "url": props.get("url"),
    }


def bucket_magnitude(mag: float | None) -> str:
    if mag is None:
        return "unknown"
    if mag < 3:
        return "<3"
    if mag < 4:
        return "3-4"
    if mag < 5:
        return "4-5"
    if mag < 6:
        return "5-6"
    if mag < 7:
        return "6-7"
    return "7+"


def build_earthquake_summary(day_geo: dict | None, week_geo: dict | None,
                              month_geo: dict | None) -> dict:
    def quakes_from(geo):
        features = (geo or {}).get("features", [])
        parsed = [parse_quake_feature(f) for f in features]
        parsed = [q for q in parsed if q["mag"] is not None]
        parsed.sort(key=lambda q: q["time"] or "", reverse=True)
        return parsed

    day_quakes = quakes_from(day_geo)
    week_quakes = quakes_from(week_geo)
    significant = quakes_from(month_geo)

    strongest_today = max(day_quakes, key=lambda q: q["mag"], default=None)
    strongest_week = max(week_quakes, key=lambda q: q["mag"], default=None)

    magnitude_distribution: dict[str, int] = defaultdict(int)
    for quake in week_quakes:
        magnitude_distribution[bucket_magnitude(quake["mag"])] += 1

    daily = defaultdict(lambda: {"count": 0, "max_mag": 0.0})
    for quake in week_quakes:
        if not quake["time"]:
            continue
        day_key = quake["time"][:10]
        daily[day_key]["count"] += 1
        daily[day_key]["max_mag"] = max(daily[day_key]["max_mag"], quake["mag"] or 0)

    daily_trend = [
        {"date": day, "count": v["count"], "max_magnitude": round(v["max_mag"], 1)}
        for day, v in sorted(daily.items())
    ]

    avg_today = (
        round(sum(q["mag"] for q in day_quakes) / len(day_quakes), 2)
        if day_quakes else None
    )

    return {
        "counts": {"today": len(day_quakes), "week": len(week_quakes)},
        "strongest_today": strongest_today,
        "strongest_week": strongest_week,
        "avg_magnitude_today": avg_today,
        "magnitude_distribution_week": {
            bucket: magnitude_distribution.get(bucket, 0) for bucket in MAGNITUDE_BUCKETS
        },
        "daily_trend_7d": daily_trend,
        # Where is it shaking? Top countries/regions over the past 7 days (M2.5+).
        "by_country_week": build_country_summary(week_quakes),
        "countries_week_total": len({q["country"] for q in week_quakes}),
        # Every M4.5+ quake in the past 30 days: the table and the near-me finder
        # both promise the full window, so don't cut it to the newest few.
        "significant_recent": significant[:SIGNIFICANT_LIMIT],
        # Every quake in the past day, capped so the JSON stays a reasonable size.
        "today_quakes": day_quakes[:500],
        "sources_ok": {
            "day": day_geo is not None,
            "week": week_geo is not None,
            "month": month_geo is not None,
        },
    }


# ---------------------------------------------------------------------------
# US severe weather alerts (secondary panel -- NWS is US-only)
# ---------------------------------------------------------------------------
def parse_alert_feature(feature: dict) -> dict:
    props = feature.get("properties", {}) or {}
    return {
        "id": props.get("id"),
        "event": props.get("event"),
        "severity": props.get("severity") or "Unknown",
        "urgency": props.get("urgency"),
        "area": props.get("areaDesc"),
        "headline": props.get("headline"),
        "sent": props.get("sent"),
        "expires": props.get("expires"),
    }


def build_alerts_summary(alerts_geo: dict | None) -> dict:
    if alerts_geo is None:
        return {"active_count": 0, "by_severity": {}, "top_alerts": [], "unavailable": True}

    alerts = [parse_alert_feature(f) for f in alerts_geo.get("features", [])]
    by_severity: dict[str, int] = defaultdict(int)
    for alert in alerts:
        by_severity[alert["severity"]] += 1

    severity_rank = {"Extreme": 0, "Severe": 1, "Moderate": 2, "Minor": 3, "Unknown": 4}
    alerts.sort(key=lambda a: severity_rank.get(a["severity"], 5))

    return {
        "active_count": len(alerts),
        "by_severity": dict(by_severity),
        "top_alerts": alerts[:30],
        "unavailable": False,
    }


# ---------------------------------------------------------------------------
# Tsunami messages (US Tsunami Warning Centers, NOAA)
# ---------------------------------------------------------------------------
# Each centre has an Atom feed, but it only ever holds the centre's very last
# bulletin. When PTWC sends a threat message for the Pacific and, a minute later,
# an "information" statement for Guam, the feed shows just the harmless one. So
# this reads the latest bulletin of every product instead (the files behind the
# tsunami.gov map), and uses the feed only to catch products not listed above.
#
# When something is unclear it is shown at the higher level, never the lower.
def tsunami_level(category: str) -> str:
    category = category.strip().lower()
    return category if category in TSUNAMI_LEVELS else "threat"


def threat_message_level(bulletin: str | None) -> str:
    """Level of an international threat message, from its "...HEADLINE..." line."""
    match = re.search(r"^\s*\.\.\.(.+?)\.\.\.\s*$", bulletin or "", re.MULTILINE)
    headline = match[1].upper() if match else ""
    if "FINAL" in headline or "CANCEL" in headline:
        return "cancellation"
    return "information" if "INFORMATION" in headline else "threat"


def tidy_place(place: str) -> str:
    """PTWC writes in capitals: "ABOUT 16 MILES EAST OF GUGUAN"."""
    place = " ".join(html.unescape(place).split())
    if not place.isupper():
        return place
    place = re.sub(r"\b(About|Miles?|Of|The|And|Near|Off|Coast|(?:North|South)?(?:East|West)?)\b",
                   lambda word: word[0].lower(), place.title())
    return place[:1].upper() + place[1:]


def tsunami_time(value: str | None) -> str | None:
    """The files write both "2026-11-30T05:00:48Z" and "2026-11-30T03:07:41 UTC"."""
    match = re.match(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d", value or "")
    return f"{match[0]}+00:00" if match else None


def to_float(value: str | None) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def parse_tsunami_product(text: str, centre: str, product: str) -> dict | None:
    """The latest bulletin of one product. The file is JavaScript, not JSON."""
    def field(name):
        match = re.search(rf'"{name}"\s*:\s*(?:"([^"]*)"|([-\d.]+))', text)
        return (match[1] or match[2]) if match else None

    issued, event_dir = tsunami_time(field("bulletinIssueTime")), field("eventDir")
    if not issued or not event_dir or not re.fullmatch(r"/events/[\w/]+/", event_dir):
        return None

    levels = [tsunami_level(c) for c in re.findall(r'"category"\s*:\s*"([^"]*)"', text)]
    level = min(levels, key=TSUNAMI_LEVELS.index) if levels else "threat"
    headline = re.sub(r"<!\[CDATA\[|\]\]>", "", html.unescape(field("headline") or "")).strip(" .") or None
    if level == "information" or (headline and headline.isupper()):
        headline = None  # only "This is a Tsunami Information Statement", or the like
    depth = to_float(field("eventDepth"))
    return {
        "id": f"{centre}-{field('twcEventID')}",
        "centre": centre,
        "level": level,
        "place": tidy_place(field("quakeLocation") or "") or None,
        "mag": to_float(field("eventMagnitude")),
        "time": tsunami_time(field("originTime")),
        "issued": issued,
        "lat": to_float(field("eventLat")),
        "lon": to_float(field("eventLon")),
        "depth_km": depth if field("eventDepthType") == "kilometers" else None,
        "headline": headline,
        "url": f"{TSUNAMI_SITE}{event_dir}{product}.txt",
    }


def parse_tsunami_feed(text: str, centre: str) -> dict | None:
    """The single entry of a centre's Atom feed."""
    def find(pattern):
        match = re.search(pattern, text, re.DOTALL)
        return match[1].strip() if match else None

    issued = tsunami_time(find(r"<entry>.*?<updated>(.*?)</updated>"))
    url = find(r'title="Bulletin" href="(https://www\.tsunami\.gov/events/[^"]+)"')
    if not issued or not url:
        return None
    return {
        "id": f"{centre}-{url.split('/')[-4]}",
        "centre": centre,
        "level": tsunami_level(find(r"Category:</strong>([^<]*)") or ""),
        "place": tidy_place(find(r"<entry>.*?<title>(.*?)</title>") or "") or None,
        "mag": to_float(find(r"Magnitude:\s*</strong>\s*([\d.]+)")),
        "time": None,
        "issued": issued,
        "lat": to_float(find(r"<geo:lat>(.*?)</geo:lat>")),
        "lon": to_float(find(r"<geo:long>(.*?)</geo:long>")),
        "depth_km": None,
        "headline": None,
        "url": url,
    }


def fetch_tsunami_messages(now: datetime) -> dict:
    """Recent messages, one per centre and earthquake, plus the centres that
    could not be read completely (so the page never says "nothing" by mistake)."""
    cutoff = (now - timedelta(days=TSUNAMI_RECENT_DAYS)).isoformat()
    jobs = [(centre, code, product) for centre, (code, products) in TSUNAMI_CENTRES.items()
            for product in (None, *products)]

    def read(job):
        centre, code, product = job
        if product is None:
            text = fetch_text(f"{TSUNAMI_SITE}/events/xml/{code}Atom.xml")
            return parse_tsunami_feed(text, centre) if text else None
        text = fetch_text(f"{TSUNAMI_SITE}/events/js/{code}{product}.js")
        message = parse_tsunami_product(text, centre, product) if text else None
        if message and product in TSUNAMI_INTERNATIONAL and message["issued"] >= cutoff:
            message["level"] = threat_message_level(fetch_text(message["url"]))
        return message

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(read, jobs))

    events: dict[str, dict] = {}
    for (centre, _, product), message in zip(jobs, results):
        if message is None or message["issued"] < cutoff:
            continue
        if product is None and message["url"].split("/")[-2] in TSUNAMI_CENTRES[centre][1]:
            continue  # the product's own file says more
        current = events.get(message["id"])
        rank = TSUNAMI_LEVELS.index
        if current is None or rank(message["level"]) < rank(current["level"]):
            events[message["id"]] = message

    return {
        "messages": sorted(events.values(), key=lambda m: m["issued"], reverse=True),
        "unavailable": sorted({job[0] for job, message in zip(jobs, results) if message is None}),
    }


# ---------------------------------------------------------------------------
# Other natural hazards worldwide (GDACS: a UN / European Commission service)
# ---------------------------------------------------------------------------
def gdacs_url(now: datetime, types: tuple[str, ...], levels: tuple[str, ...]) -> str:
    params = {
        "eventlist": ";".join(types),
        "fromdate": (now - timedelta(days=HAZARD_SEARCH_DAYS)).strftime("%Y-%m-%d"),
        "todate": now.strftime("%Y-%m-%d"),
        "alertlevel": ";".join(levels),
    }
    return f"{GDACS_SEARCH}?{urllib.parse.urlencode(params, safe=';')}"


def fetch_hazards(now: datetime) -> list[dict | None]:
    """GDACS returns at most 100 rows per request, so ask for the serious events
    on their own; hundreds of minor (Green) fires and floods can't crowd them out.
    Minor cyclones and volcanoes are few, and still interesting, so add those."""
    return [
        fetch_json(gdacs_url(now, HAZARD_TYPES, ("Orange", "Red"))),
        fetch_json(gdacs_url(now, ("TC", "VO"), ("Green",))),
    ]


def build_hazards_summary(responses: list[dict | None], now: datetime) -> dict:
    if all(geo is None for geo in responses):
        return {"events": [], "unavailable": True}

    # GDACS reports iscurrent=false even for events it updated today, so recency
    # is judged by the event's last reported date instead.
    cutoff = (now - timedelta(days=HAZARD_RECENT_DAYS)).strftime("%Y-%m-%dT%H:%M:%S")
    events: dict[str, dict] = {}
    for geo in responses:
        for feature in (geo or {}).get("features") or []:
            props = feature.get("properties") or {}
            coords = (feature.get("geometry") or {}).get("coordinates") or []
            etype = props.get("eventtype")
            last_reported = props.get("todate") or props.get("fromdate") or ""
            if etype not in HAZARD_TYPES or last_reported < cutoff:
                continue
            if len(coords) < 2 or not all(isinstance(c, (int, float)) for c in coords[:2]):
                continue
            urls = props.get("url")
            severity = props.get("severitydata") or {}
            event_id = f"{etype}{props.get('eventid')}"
            events[event_id] = {
                "id": event_id,
                "type": etype,
                "name": " ".join((props.get("name") or "").split()) or None,
                "alert": (props.get("alertlevel") or "Green").capitalize(),
                "country": props.get("country") or None,
                "from": props.get("fromdate"),
                "to": last_reported,
                "lat": round(coords[1], 2),
                "lon": round(coords[0], 2),
                "severity_text": severity.get("severitytext") or None,
                "url": urls.get("report") if isinstance(urls, dict) else None,
            }

    rank = {"Red": 0, "Orange": 1, "Green": 2}
    ordered = sorted(events.values(), key=lambda e: e["to"], reverse=True)
    ordered.sort(key=lambda e: rank.get(e["alert"], 3))
    return {"events": ordered[:HAZARD_LIMIT], "unavailable": False}


# ---------------------------------------------------------------------------
# Atom feed (follow major quakes from any feed reader, no server needed)
# ---------------------------------------------------------------------------
def build_atom_feed(quakes: list[dict], now: datetime) -> str:
    """Atom feed of recent M6+ quakes.

    Timestamps come from the quakes, not the clock, so the file (and the git
    history) only changes when the list of quakes does.
    """
    major = [q for q in quakes if q["mag"] >= FEED_MIN_MAGNITUDE and q["time"] and q["url"]]
    ET.register_namespace("", "http://www.w3.org/2005/Atom")
    ns = "{http://www.w3.org/2005/Atom}"
    feed = ET.Element(f"{ns}feed")

    def add(parent, tag, text=None, **attrs):
        node = ET.SubElement(parent, f"{ns}{tag}", attrs)
        node.text = text
        return node

    add(feed, "id", f"{SITE_URL}data/feed.xml")
    add(feed, "title", f"EarthPulse: M{FEED_MIN_MAGNITUDE:g}+ earthquakes")
    add(feed, "subtitle", "Major earthquakes from the past 30 days, from USGS data. "
                          "Not an official warning service.")
    add(feed, "link", rel="self", href=f"{SITE_URL}data/feed.xml")
    add(feed, "link", href=SITE_URL)
    add(feed, "updated", major[0]["time"] if major else now.strftime("%Y-%m-%dT00:00:00+00:00"))
    add(add(feed, "author"), "name", "EarthPulse")

    for quake in major:
        place = quake["place"] or "Unknown location"
        when = datetime.fromisoformat(quake["time"]).strftime("%d %b %Y, %H:%M UTC")
        details = [f"Magnitude {quake['mag']:.1f}, {place}.", f"Time: {when}."]
        if quake["depth_km"] is not None:
            details.append(f"Depth: {quake['depth_km']:.0f} km.")
        if quake["alert"]:
            details.append(f"USGS PAGER impact estimate: {quake['alert']}.")
        if quake["tsunami"]:
            details.append("USGS tsunami flag set: check official tsunami warning centres.")
        entry = add(feed, "entry")
        add(entry, "id", quake["url"])
        add(entry, "title", f"M{quake['mag']:.1f} - {place}")
        add(entry, "link", href=quake["url"])
        add(entry, "published", quake["time"])
        add(entry, "updated", quake["time"])
        add(entry, "summary", " ".join(details))

    ET.indent(feed)
    return ET.tostring(feed, encoding="unicode", xml_declaration=False)


# ---------------------------------------------------------------------------
# Rolling history (one row per UTC day, so the site accumulates a real trend
# the longer it runs)
# ---------------------------------------------------------------------------
def update_history_csv(csv_path: str, today_key: str, count_today: int,
                        max_mag_today: float, avg_mag_today: float | None) -> None:
    header = ["date", "count", "max_magnitude", "avg_magnitude"]
    rows: list[list[str]] = []

    if os.path.exists(csv_path):
        with open(csv_path, newline="", encoding="utf-8") as handle:
            rows = list(csv.reader(handle))

    if not rows:
        rows = [header]

    new_row = [today_key, str(count_today), str(max_mag_today or 0),
               str(avg_mag_today if avg_mag_today is not None else 0)]

    replaced = False
    for i in range(1, len(rows)):
        if rows[i] and rows[i][0] == today_key:
            rows[i] = new_row
            replaced = True
            break
    if not replaced:
        rows.append(new_row)

    # Keep roughly the last year of daily rows so the file doesn't grow forever.
    rows = [rows[0]] + rows[1:][-365:]

    with open(csv_path, "w", newline="", encoding="utf-8") as handle:
        csv.writer(handle).writerows(rows)


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------
def main() -> int:
    script_dir = os.path.dirname(os.path.abspath(__file__))
    data_dir = os.path.normpath(os.path.join(script_dir, "..", "data"))
    os.makedirs(data_dir, exist_ok=True)

    print("Fetching USGS earthquake feeds...")
    day_geo = fetch_json(USGS_DAY_ALL)
    week_geo = fetch_json(USGS_WEEK_M25)
    month_geo = fetch_json(USGS_MONTH_M45)

    if day_geo is None and week_geo is None and month_geo is None:
        print("[error] all USGS feeds failed; leaving existing data/latest.json untouched.",
              file=sys.stderr)
        return 1

    summary = build_earthquake_summary(day_geo, week_geo, month_geo)

    print("Fetching NWS active severe weather alerts...")
    alerts_geo = fetch_json(NWS_ACTIVE_ALERTS)
    summary["us_weather_alerts"] = build_alerts_summary(alerts_geo)

    now = datetime.now(timezone.utc)
    print("Fetching tsunami messages...")
    summary["tsunami"] = fetch_tsunami_messages(now)

    print("Fetching GDACS worldwide hazard events...")
    summary["world_hazards"] = build_hazards_summary(fetch_hazards(now), now)

    summary["generated_at"] = now.isoformat()

    latest_path = os.path.join(data_dir, "latest.json")
    with open(latest_path, "w", encoding="utf-8") as handle:
        # No indentation: whitespace would be about a third of the download.
        json.dump(summary, handle, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {latest_path}")

    if month_geo is not None:  # keep the last good feed if USGS is unreachable
        feed_path = os.path.join(data_dir, "feed.xml")
        with open(feed_path, "w", encoding="utf-8") as handle:
            handle.write('<?xml version="1.0" encoding="utf-8"?>\n')
            handle.write(build_atom_feed(summary["significant_recent"], now) + "\n")
        print(f"Wrote {feed_path}")

    strongest = summary.get("strongest_today")
    update_history_csv(
        os.path.join(data_dir, "history.csv"),
        today_key=now.strftime("%Y-%m-%d"),
        count_today=summary["counts"]["today"],
        max_mag_today=strongest["mag"] if strongest else 0,
        avg_mag_today=summary["avg_magnitude_today"],
    )
    print(f"Updated {os.path.join(data_dir, 'history.csv')}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
