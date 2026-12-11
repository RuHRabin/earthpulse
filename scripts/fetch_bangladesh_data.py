#!/usr/bin/env python3
from __future__ import annotations

import json
import math
import os
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

USER_AGENT = "EarthPulse/1.0 (https://github.com/RuHRabin/earthpulse)"
REQUEST_TIMEOUT = 25
MAX_RETRIES = 3

USGS_QUERY = "https://earthquake.usgs.gov/fdsnws/event/1/query"
GDACS_SEARCH = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH"
OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_FLOOD = "https://flood-api.open-meteo.com/v1/flood"

QUAKE_BOX = {"minlatitude": 18.0, "maxlatitude": 28.5,
             "minlongitude": 87.0, "maxlongitude": 94.0}
QUAKE_MIN_MAG = 2.5
QUAKE_DAYS = 30
QUAKE_LIMIT = 200

GDACS_BOX = {"lat": (5.0, 30.0), "lon": (78.0, 102.0)}
GDACS_DAYS = 30
GDACS_EVENT_TYPES = ("TC", "FL", "VO", "WF", "DR")

DHAKA = (23.8103, 90.4125)
COAST_POINTS = [(21.45, 91.98), (22.34, 91.83), (22.00, 90.30), (22.45, 89.60)]

WEATHER_MODELS = ("ecmwf_ifs025", "gfs_seamless", "icon_seamless")
WEATHER_MAX_AGE = timedelta(minutes=55)
RIVER_MAX_AGE = timedelta(hours=6)

DIVISIONS = [
    {"id": "dhaka", "en": "Dhaka", "bn": "ঢাকা", "lat": 23.81, "lon": 90.41},
    {"id": "chattogram", "en": "Chattogram", "bn": "চট্টগ্রাম", "lat": 22.34, "lon": 91.83},
    {"id": "rajshahi", "en": "Rajshahi", "bn": "রাজশাহী", "lat": 24.37, "lon": 88.60},
    {"id": "khulna", "en": "Khulna", "bn": "খুলনা", "lat": 22.82, "lon": 89.55},
    {"id": "barishal", "en": "Barishal", "bn": "বরিশাল", "lat": 22.70, "lon": 90.37},
    {"id": "sylhet", "en": "Sylhet", "bn": "সিলেট", "lat": 24.90, "lon": 91.87},
    {"id": "rangpur", "en": "Rangpur", "bn": "রংপুর", "lat": 25.74, "lon": 89.25},
    {"id": "mymensingh", "en": "Mymensingh", "bn": "ময়মনসিংহ", "lat": 24.75, "lon": 90.41},
    {"id": "coxsbazar", "en": "Cox's Bazar", "bn": "কক্সবাজার", "lat": 21.45, "lon": 91.98},
]

RIVERS = [
    {"id": "jamuna", "en": "Brahmaputra-Jamuna", "bn": "ব্রহ্মপুত্র-যমুনা",
     "near_en": "near Bahadurabad", "near_bn": "বাহাদুরাবাদ এলাকা", "lat": 25.18, "lon": 89.67},
    {"id": "padma", "en": "Ganges-Padma", "bn": "গঙ্গা-পদ্মা",
     "near_en": "near Hardinge Bridge", "near_bn": "হার্ডিঞ্জ ব্রিজ এলাকা", "lat": 24.07, "lon": 89.03},
    {"id": "meghna", "en": "Meghna", "bn": "মেঘনা",
     "near_en": "near Bhairab Bazar", "near_bn": "ভৈরব বাজার এলাকা", "lat": 24.05, "lon": 91.00},
    {"id": "surma", "en": "Surma", "bn": "সুরমা",
     "near_en": "near Sylhet", "near_bn": "সিলেট এলাকা", "lat": 24.90, "lon": 91.87},
    {"id": "teesta", "en": "Teesta", "bn": "তিস্তা",
     "near_en": "near Dalia", "near_bn": "ডালিয়া এলাকা", "lat": 26.19, "lon": 89.04},
]

RAIN_WATCH_MM, RAIN_WARN_MM = 44.0, 89.0
HEAT_WATCH_C, HEAT_WARN_C = 36.0, 38.0
GUST_WATCH_KMH, GUST_WARN_KMH = 62.0, 89.0
THUNDER_CODES = {95: 1, 96: 2, 99: 2}

RISK_TYPES = ("rain", "heat", "wind", "thunder")
DAILY_VARS = ("weather_code", "temperature_2m_max", "apparent_temperature_max",
              "precipitation_sum", "wind_gusts_10m_max")


def fetch_json(url: str):
    last_error: Exception | None = None
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            request = urllib.request.Request(
                url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
            with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT) as response:
                return json.loads(response.read().decode("utf-8"))
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError,
                json.JSONDecodeError, OSError) as error:
            last_error = error
            print(f"[warn] attempt {attempt}/{MAX_RETRIES} failed for {url}: {error}",
                  file=sys.stderr)
            if attempt < MAX_RETRIES:
                time.sleep(2 * attempt)
    print(f"[error] giving up on {url}: {last_error}", file=sys.stderr)
    return None


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = p2 - p1
    dlmb = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlmb / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(a))


def km_to_coast(lat: float, lon: float) -> int:
    return round(min(haversine_km(lat, lon, c[0], c[1]) for c in COAST_POINTS))


def quake_url(now: datetime) -> str:
    params = dict(QUAKE_BOX)
    params.update({
        "format": "geojson",
        "starttime": (now - timedelta(days=QUAKE_DAYS)).strftime("%Y-%m-%dT%H:%M:%S"),
        "minmagnitude": QUAKE_MIN_MAG,
        "orderby": "time",
        "limit": QUAKE_LIMIT,
    })
    return f"{USGS_QUERY}?{urllib.parse.urlencode(params)}"


def build_quakes(geo: dict | None, now: datetime) -> dict | None:
    if geo is None:
        return None
    items = []
    for feature in geo.get("features", []):
        props = feature.get("properties") or {}
        coords = (feature.get("geometry") or {}).get("coordinates") or []
        if props.get("mag") is None or len(coords) < 2 or props.get("time") is None:
            continue
        lon, lat = coords[0], coords[1]
        items.append({
            "id": feature.get("id"),
            "mag": round(float(props["mag"]), 1),
            "place": props.get("place"),
            "time": datetime.fromtimestamp(props["time"] / 1000, tz=timezone.utc).isoformat(),
            "lat": round(lat, 3),
            "lon": round(lon, 3),
            "depth_km": round(coords[2], 1) if len(coords) > 2 and coords[2] is not None else None,
            "km_from_dhaka": round(haversine_km(lat, lon, *DHAKA)),
            "url": props.get("url"),
        })
    items.sort(key=lambda q: q["time"], reverse=True)
    week_ago = (now - timedelta(days=7)).isoformat()
    strongest = max(items, key=lambda q: q["mag"]) if items else None
    return {
        "count_7d": sum(1 for q in items if q["time"] >= week_ago),
        "count_30d": len(items),
        "strongest_30d": strongest,
        "items": items[:60],
        "window_days": QUAKE_DAYS,
        "min_magnitude": QUAKE_MIN_MAG,
    }


def gdacs_url(now: datetime) -> str:
    params = {
        "eventlist": ";".join(GDACS_EVENT_TYPES),
        "fromdate": (now - timedelta(days=GDACS_DAYS)).strftime("%Y-%m-%d"),
        "todate": now.strftime("%Y-%m-%d"),
        "alertlevel": "Green;Orange;Red",
    }
    return f"{GDACS_SEARCH}?{urllib.parse.urlencode(params, safe=';')}"


def _truthy(value) -> bool:
    return value is True or str(value).lower() == "true"


def parse_gdacs(geo: dict | None, now: datetime) -> list[dict] | None:
    if geo is None:
        return None
    lat_lo, lat_hi = GDACS_BOX["lat"]
    lon_lo, lon_hi = GDACS_BOX["lon"]
    cutoff = (now - timedelta(days=3)).strftime("%Y-%m-%dT%H:%M:%S")
    events = []
    for feature in geo.get("features", []):
        props = feature.get("properties") or {}
        coords = (feature.get("geometry") or {}).get("coordinates") or []
        etype = props.get("eventtype")
        if etype not in GDACS_EVENT_TYPES or len(coords) < 2:
            continue
        lon, lat = coords[0], coords[1]
        affected = props.get("affectedcountries") or []
        names_bd = props.get("iso3") == "BGD" or any(
            isinstance(c, dict) and c.get("iso3") == "BGD" for c in affected)
        in_box = lat_lo <= lat <= lat_hi and lon_lo <= lon <= lon_hi
        if not (in_box or names_bd):
            continue
        if (props.get("todate") or "9999") < cutoff and not _truthy(props.get("iscurrent")):
            continue
        severity = props.get("severitydata") or {}
        urls = props.get("url") or {}
        events.append({
            "id": f"{etype}{props.get('eventid')}",
            "type": etype,
            "name": props.get("name") or props.get("eventname"),
            "alert": (props.get("alertlevel") or "Green").capitalize(),
            "country": props.get("country"),
            "from": props.get("fromdate"),
            "to": props.get("todate"),
            "lat": round(lat, 2),
            "lon": round(lon, 2),
            "severity_text": severity.get("severitytext"),
            "km_to_bd_coast": km_to_coast(lat, lon),
            "affects_bd": names_bd,
            "url": urls.get("report") if isinstance(urls, dict) else None,
        })
    order = {"Red": 0, "Orange": 1, "Green": 2}
    events.sort(key=lambda e: (order.get(e["alert"], 3), e["km_to_bd_coast"]))
    return events[:20]


def forecast_url() -> str:
    params = {
        "latitude": ",".join(str(d["lat"]) for d in DIVISIONS),
        "longitude": ",".join(str(d["lon"]) for d in DIVISIONS),
        "daily": ",".join(DAILY_VARS),
        "models": ",".join(WEATHER_MODELS),
        "timezone": "Asia/Dhaka",
        "forecast_days": 7,
    }
    return f"{OPEN_METEO_FORECAST}?{urllib.parse.urlencode(params, safe=',')}"


def level_for(value: float | None, watch: float, warn: float) -> int:
    if value is None:
        return 0
    if value >= warn:
        return 2
    if value >= watch:
        return 1
    return 0


def assess_day(rain_mm, tmax_c, gust_kmh, code) -> dict:
    return {
        "rain": level_for(rain_mm, RAIN_WATCH_MM, RAIN_WARN_MM),
        "heat": level_for(tmax_c, HEAT_WATCH_C, HEAT_WARN_C),
        "wind": level_for(gust_kmh, GUST_WATCH_KMH, GUST_WARN_KMH),
        "thunder": THUNDER_CODES.get(int(code), 0) if code is not None else 0,
    }


def _at(series, index):
    return series[index] if series and index < len(series) else None


def model_series(daily: dict, var: str) -> dict[str, list]:
    found = {m: daily[f"{var}_{m}"] for m in WEATHER_MODELS if f"{var}_{m}" in daily}
    if not found and var in daily:
        found = {"best_match": daily[var]}
    return found


def consensus(levels: list[int]) -> tuple[int, int]:
    if not levels:
        return 0, 0
    if len(levels) == 1:
        return levels[0], 1 if levels[0] else 0
    ranked = sorted(levels, reverse=True)
    level = ranked[1]
    return level, sum(1 for lv in levels if lv >= level) if level else 0


def median_or_none(values):
    present = [v for v in values if v is not None]
    return statistics.median(present) if present else None


def build_division(meta: dict, payload: dict) -> dict:
    daily = payload.get("daily") or {}
    per_var = {var: model_series(daily, var) for var in DAILY_VARS}
    models = sorted({m for series in per_var.values() for m in series})
    days = []
    for i, date in enumerate(daily.get("time") or []):
        model_levels = {k: [] for k in RISK_TYPES}
        values = {var: [] for var in DAILY_VARS}
        for model in models:
            row = {var: _at(per_var[var].get(model), i) for var in DAILY_VARS}
            if all(v is None for v in row.values()):
                continue
            for var, v in row.items():
                values[var].append(v)
            for kind, lv in assess_day(row["precipitation_sum"], row["temperature_2m_max"],
                                       row["wind_gusts_10m_max"], row["weather_code"]).items():
                model_levels[kind].append(lv)
        risk, agree = {}, {}
        for kind in RISK_TYPES:
            risk[kind], agree[kind] = consensus(model_levels[kind])
        rain = median_or_none(values["precipitation_sum"])
        tmax = median_or_none(values["temperature_2m_max"])
        feels = median_or_none(values["apparent_temperature_max"])
        gust = median_or_none(values["wind_gusts_10m_max"])
        days.append({
            "date": date,
            "rain_mm": None if rain is None else round(rain, 1),
            "tmax_c": None if tmax is None else round(tmax, 1),
            "feels_c": None if feels is None else round(feels, 1),
            "gust_kmh": None if gust is None else round(gust),
            "models": len(values["precipitation_sum"]),
            "risk": risk,
            "agree": agree,
        })
    worst = max((lvl for d in days for lvl in d["risk"].values()), default=0)
    return {"id": meta["id"], "en": meta["en"], "bn": meta["bn"],
            "lat": meta["lat"], "lon": meta["lon"], "worst": worst, "days": days}


def build_divisions(payload) -> list[dict] | None:
    if payload is None:
        return None
    items = payload if isinstance(payload, list) else [payload]
    if len(items) != len(DIVISIONS):
        print(f"[warn] expected {len(DIVISIONS)} forecasts, got {len(items)}", file=sys.stderr)
        return None
    return [build_division(meta, item) for meta, item in zip(DIVISIONS, items)]


def summarize_risks(divisions: list[dict], horizon_days: int = 3) -> list[dict]:
    summary = {}
    for division in divisions:
        for day in division["days"][:horizon_days]:
            for kind, level in day["risk"].items():
                if level == 0:
                    continue
                entry = summary.setdefault(kind, {
                    "type": kind, "level": 0, "first_date": day["date"], "divisions": {}})
                entry["level"] = max(entry["level"], level)
                entry["first_date"] = min(entry["first_date"], day["date"])
                previous = entry["divisions"].get(division["id"], 0)
                entry["divisions"][division["id"]] = max(previous, level)
    result = []
    for kind in RISK_TYPES:
        if kind in summary:
            entry = summary[kind]
            result.append({
                "type": kind,
                "level": entry["level"],
                "first_date": entry["first_date"],
                "divisions": sorted(entry["divisions"], key=lambda d: (-entry["divisions"][d], d)),
            })
    result.sort(key=lambda r: -r["level"])
    return result


RIVER_PAST_DAYS = 7
RIVER_FORECAST_DAYS = 10


def flood_url() -> str:
    params = {
        "latitude": ",".join(str(r["lat"]) for r in RIVERS),
        "longitude": ",".join(str(r["lon"]) for r in RIVERS),
        "daily": "river_discharge,river_discharge_p25,river_discharge_p75",
        "past_days": RIVER_PAST_DAYS,
        "forecast_days": RIVER_FORECAST_DAYS,
        "timezone": "Asia/Dhaka",
    }
    return f"{OPEN_METEO_FLOOD}?{urllib.parse.urlencode(params, safe=',')}"


def classify_trend(now_value: float, peak_value: float, last_value: float) -> str:
    if now_value <= 0:
        return "steady"
    peak_change = (peak_value - now_value) / now_value
    end_change = (last_value - now_value) / now_value
    if peak_change >= 0.25:
        return "rising"
    if end_change <= -0.25:
        return "falling"
    return "steady"


def build_river(meta: dict, payload: dict, today: str) -> dict | None:
    daily = payload.get("daily") or {}
    times = daily.get("time") or []
    values = daily.get("river_discharge") or []
    p25 = daily.get("river_discharge_p25") or []
    p75 = daily.get("river_discharge_p75") or []
    series = []
    for i, (t, v) in enumerate(zip(times, values)):
        if v is None:
            continue
        point = {"date": t, "value": round(v, 1)}
        lo, hi = _at(p25, i), _at(p75, i)
        if lo is not None and hi is not None:
            point["low"], point["high"] = round(lo, 1), round(hi, 1)
        series.append(point)
    if not series:
        return None
    current_index = next((i for i, p in enumerate(series) if p["date"] >= today), len(series) - 1)
    now_value = series[current_index]["value"]
    future = series[current_index:]
    peak = max(future, key=lambda p: p["value"])
    change_pct = round((peak["value"] - now_value) / now_value * 100) if now_value > 0 else 0
    return {
        "id": meta["id"], "en": meta["en"], "bn": meta["bn"],
        "near_en": meta["near_en"], "near_bn": meta["near_bn"],
        "lat": meta["lat"], "lon": meta["lon"],
        "unit": (payload.get("daily_units") or {}).get("river_discharge", "m³/s"),
        "now": now_value,
        "peak": peak["value"],
        "peak_low": peak.get("low"),
        "peak_high": peak.get("high"),
        "peak_date": peak["date"],
        "peak_change_pct": change_pct,
        "trend": classify_trend(now_value, peak["value"], future[-1]["value"]),
        "today": today,
        "series": series,
    }


def build_rivers(payload, today: str) -> list[dict] | None:
    if payload is None:
        return None
    items = payload if isinstance(payload, list) else [payload]
    if len(items) != len(RIVERS):
        print(f"[warn] expected {len(RIVERS)} river series, got {len(items)}", file=sys.stderr)
        return None
    rivers = [build_river(meta, item, today) for meta, item in zip(RIVERS, items)]
    return [r for r in rivers if r]


def load_previous(path: str) -> dict:
    try:
        with open(path, encoding="utf-8") as handle:
            return json.load(handle)
    except (OSError, json.JSONDecodeError):
        return {}


def is_fresh(previous: dict, key: str, now: datetime, max_age: timedelta) -> bool:
    if previous.get("sample") or not previous.get(key):
        return False
    stamp = (previous.get("fetched_at") or {}).get(key)
    if not stamp:
        return False
    try:
        return now - datetime.fromisoformat(stamp) < max_age
    except ValueError:
        return False


def build_report(now: datetime, previous: dict, fetch=fetch_json) -> dict | None:
    today = now.astimezone(timezone(timedelta(hours=6))).strftime("%Y-%m-%d")
    fetched_at = dict(previous.get("fetched_at") or {}) if not previous.get("sample") else {}

    print("Fetching USGS earthquakes (Bangladesh region)...")
    quakes = build_quakes(fetch(quake_url(now)), now)
    print("Fetching GDACS regional events...")
    events = parse_gdacs(fetch(gdacs_url(now)), now)
    if events is None:
        events = parse_gdacs(fetch(GDACS_SEARCH), now)

    reused = []
    if is_fresh(previous, "divisions", now, WEATHER_MAX_AGE):
        divisions = previous["divisions"]
        reused.append("divisions")
    else:
        print("Fetching Open-Meteo multi-model division forecasts...")
        divisions = build_divisions(fetch(forecast_url()))
    if is_fresh(previous, "rivers", now, RIVER_MAX_AGE):
        rivers = previous["rivers"]
        reused.append("rivers")
    else:
        print("Fetching GloFAS river outlook via Open-Meteo...")
        rivers = build_rivers(fetch(flood_url()), today)

    fresh = {"earthquakes": quakes, "regional_events": events,
             "divisions": divisions, "rivers": rivers}
    if all(value is None for value in fresh.values()):
        return None

    stale = []
    report = {}
    for key, value in fresh.items():
        if value is None:
            value = previous.get(key)
            stale.append(key)
        elif key not in reused:
            fetched_at[key] = now.isoformat()
        report[key] = value

    report["risk_summary"] = summarize_risks(report["divisions"]) if report.get("divisions") else []
    report["weather_models"] = list(WEATHER_MODELS)
    report["stale_sections"] = stale
    report["fetched_at"] = fetched_at
    report["generated_at"] = now.isoformat()
    report["sample"] = False
    return report


def main() -> int:
    script_dir = os.path.dirname(os.path.abspath(__file__))
    data_dir = os.path.normpath(os.path.join(script_dir, "..", "data"))
    os.makedirs(data_dir, exist_ok=True)
    out_path = os.path.join(data_dir, "bangladesh.json")

    report = build_report(datetime.now(timezone.utc), load_previous(out_path))
    if report is None:
        print("[error] every source failed; leaving existing data/bangladesh.json untouched.",
              file=sys.stderr)
        return 1

    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"Wrote {out_path}"
          + (f" (kept previous data for: {', '.join(report['stale_sections'])})"
             if report["stale_sections"] else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
