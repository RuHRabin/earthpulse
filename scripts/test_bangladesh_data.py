#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import sys
import unittest
from datetime import datetime, timedelta, timezone

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_bangladesh_data as bd  # noqa: E402

NOW = datetime(2026, 12, 11, 6, 0, tzinfo=timezone.utc)


def ms(days_ago: float) -> int:
    return int((NOW - timedelta(days=days_ago)).timestamp() * 1000)


def mock_usgs() -> dict:
    def feat(fid, mag, place, lon, lat, depth, days_ago):
        return {"id": fid, "properties": {"mag": mag, "place": place, "time": ms(days_ago),
                                          "url": f"https://earthquake.usgs.gov/earthquakes/eventpage/{fid}"},
                "geometry": {"type": "Point", "coordinates": [lon, lat, depth]}}
    return {"features": [
        feat("us1", 4.6, "27 km NE of Sylhet, Bangladesh", 92.1, 25.1, 18.0, 1.2),
        feat("us2", 3.4, "Tripura, India", 91.7, 23.8, 10.0, 3.5),
        feat("us3", 5.1, "Myanmar-India border region", 93.4, 24.2, 52.0, 9.0),
        feat("us4", 2.9, "12 km SW of Cox's Bazar, Bangladesh", 91.9, 21.4, 12.5, 18.0),
        {"id": "bad", "properties": {"mag": None, "time": ms(1)}, "geometry": {"coordinates": [91, 24]}},
    ]}


def mock_gdacs() -> dict:
    def feat(etype, eid, name, alert, country, lon, lat, frm, to, current, text):
        return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": {"eventtype": etype, "eventid": eid, "name": name,
                               "alertlevel": alert, "country": country, "iso3": "XXX",
                               "fromdate": frm, "todate": to, "iscurrent": str(current).lower(),
                               "severitydata": {"severitytext": text},
                               "url": {"report": f"https://www.gdacs.org/report.aspx?eventtype={etype}&eventid={eid}"}}}
    return {"type": "FeatureCollection", "features": [
        feat("TC", 1001351, "Tropical Cyclone SAMPLE-26", "Orange", "India", 86.2, 14.6,
             "2026-12-08T18:00:00", "2026-12-11T00:00:00", True,
             "Tropical Storm (maximum wind speed of 83 km/h)"),
        feat("FL", 1102000, "Flood in Assam", "Green", "India", 92.5, 26.2,
             "2026-12-02T00:00:00", "2026-12-10T00:00:00", True, "Flood"),
        feat("TC", 1001000, "Tropical Cyclone FAR-AWAY", "Green", "Fiji", 178.0, -17.0,
             "2026-12-02T00:00:00", "2026-12-10T00:00:00", True, "far"),
        feat("VO", 1, "Old volcano", "Green", "India", 93.9, 12.3,
             "2026-08-01T00:00:00", "2026-08-05T00:00:00", False, "ended"),
        feat("EQ", 5, "Earthquake in Bangladesh", "Green", "Bangladesh", 91, 24,
             "2026-12-10T00:00:00", "2026-12-10T00:00:00", True, "M4"),
    ]}


BASE_DAILY = {
    "weather_code": [3, 61, 63, 3, 2, 1, 1],
    "temperature_2m_max": [27.5, 26.6, 25.9, 27.0, 27.1, 27.4, 27.8],
    "apparent_temperature_max": [30, 29, 28, 30, 30, 31, 31],
    "precipitation_sum": [0.0, 6.2, 12.0, 0.4, 0.0, 0.0, 0.0],
    "wind_gusts_10m_max": [24, 30, 33, 26, 22, 20, 20],
}

OVERRIDES = {
    "sylhet": {"precipitation_sum": {2: (96.5, 101.0, 40.0)}, "weather_code": {2: (95, 95, 63)}},
    "coxsbazar": {"precipitation_sum": {1: (52.0, 48.0, 20.0)}, "wind_gusts_10m_max": {1: (71, 66, 50)}},
    "barishal": {"wind_gusts_10m_max": {2: (93, 70, 60)}},
    "rajshahi": {"precipitation_sum": {1: (120.0, 5.0, 3.0)}},
}


def mock_forecast() -> list:
    dates = [(NOW + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(7)]
    out = []
    for meta in bd.DIVISIONS:
        daily = {"time": dates}
        for var, values in BASE_DAILY.items():
            for m_index, model in enumerate(bd.WEATHER_MODELS):
                series = list(values)
                for day, per_model in OVERRIDES.get(meta["id"], {}).get(var, {}).items():
                    series[day] = per_model[m_index]
                daily[f"{var}_{model}"] = series
        out.append({"latitude": meta["lat"], "longitude": meta["lon"], "daily": daily})
    return out


def mock_flood() -> list:
    dates = [(NOW + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(-7, 10)]
    shapes = {
        "jamuna": [41000 + 600 * i for i in range(17)],
        "padma": [52000 - 1500 * i for i in range(17)],
        "meghna": [9800 + (150 if 5 < i < 12 else 0) for i in range(17)],
        "surma": [610 + 40 * i for i in range(17)],
        "teesta": [900 for _ in range(17)],
    }
    out = []
    for meta in bd.RIVERS:
        values = [float(v) for v in shapes[meta["id"]]]
        p25 = [None] * 7 + [round(v * 0.85, 1) for v in values[7:]]
        p75 = [None] * 7 + [round(v * 1.2, 1) for v in values[7:]]
        out.append({"latitude": meta["lat"], "longitude": meta["lon"],
                    "daily_units": {"river_discharge": "m³/s"},
                    "daily": {"time": dates, "river_discharge": values,
                              "river_discharge_p25": p25, "river_discharge_p75": p75}})
    return out


def mock_fetch(url: str):
    if url.startswith(bd.USGS_QUERY):
        return mock_usgs()
    if url.startswith(bd.GDACS_SEARCH):
        return mock_gdacs()
    if url.startswith(bd.OPEN_METEO_FORECAST):
        return mock_forecast()
    if url.startswith(bd.OPEN_METEO_FLOOD):
        return mock_flood()
    raise AssertionError(f"unexpected url {url}")


class BangladeshDataTests(unittest.TestCase):
    def test_haversine_dhaka_to_chattogram(self):
        distance = bd.haversine_km(*bd.DHAKA, 22.34, 91.83)
        self.assertTrue(205 < distance < 225, distance)

    def test_assess_day_thresholds(self):
        self.assertEqual(bd.assess_day(0, 25, 10, 1), {"rain": 0, "heat": 0, "wind": 0, "thunder": 0})
        self.assertEqual(bd.assess_day(44, 36, 62, 95), {"rain": 1, "heat": 1, "wind": 1, "thunder": 1})
        self.assertEqual(bd.assess_day(89, 38, 89, 99), {"rain": 2, "heat": 2, "wind": 2, "thunder": 2})
        self.assertEqual(bd.assess_day(None, None, None, None), {"rain": 0, "heat": 0, "wind": 0, "thunder": 0})

    def test_consensus_needs_two_models(self):
        self.assertEqual(bd.consensus([2, 0, 0]), (0, 0))
        self.assertEqual(bd.consensus([2, 1, 0]), (1, 2))
        self.assertEqual(bd.consensus([2, 2, 0]), (2, 2))
        self.assertEqual(bd.consensus([2, 2, 2]), (2, 3))
        self.assertEqual(bd.consensus([1]), (1, 1))
        self.assertEqual(bd.consensus([0]), (0, 0))
        self.assertEqual(bd.consensus([]), (0, 0))

    def test_forecast_url_requests_three_models(self):
        url = bd.forecast_url()
        self.assertIn("models=ecmwf_ifs025,gfs_seamless,icon_seamless", url)
        self.assertIn("timezone=Asia%2FDhaka", url)

    def test_quakes_skip_bad_rows_and_count_windows(self):
        quakes = bd.build_quakes(mock_usgs(), NOW)
        self.assertEqual(quakes["count_30d"], 4)
        self.assertEqual(quakes["count_7d"], 2)
        self.assertEqual(quakes["strongest_30d"]["mag"], 5.1)
        self.assertEqual(quakes["items"][0]["id"], "us1")

    def test_quake_url_is_a_bounded_query(self):
        url = bd.quake_url(NOW)
        for part in ("format=geojson", "minlatitude=18.0", "maxlongitude=94.0", "minmagnitude=2.5"):
            self.assertIn(part, url)

    def test_gdacs_filters_region_type_and_ended_events(self):
        events = bd.parse_gdacs(mock_gdacs(), NOW)
        ids = [e["id"] for e in events]
        self.assertIn("TC1001351", ids)
        self.assertIn("FL1102000", ids)
        self.assertNotIn("TC1001000", ids)
        self.assertNotIn("VO1", ids)
        self.assertNotIn("EQ5", ids)
        self.assertEqual(events[0]["alert"], "Orange")

    def test_gdacs_keeps_events_that_name_bangladesh(self):
        geo = {"features": [{"geometry": {"coordinates": [60.0, 10.0]},
                             "properties": {"eventtype": "FL", "eventid": 9, "name": "Far but affects BD",
                                            "alertlevel": "Orange", "todate": "2026-12-10T00:00:00",
                                            "iscurrent": "true",
                                            "affectedcountries": [{"iso3": "BGD"}]}}]}
        self.assertEqual(len(bd.parse_gdacs(geo, NOW)), 1)

    def test_divisions_use_model_consensus(self):
        by_id = {d["id"]: d for d in bd.build_divisions(mock_forecast())}
        sylhet_day = by_id["sylhet"]["days"][2]
        self.assertEqual(sylhet_day["risk"]["rain"], 2)
        self.assertEqual(sylhet_day["agree"]["rain"], 2)
        self.assertEqual(sylhet_day["risk"]["thunder"], 1)
        self.assertEqual(sylhet_day["rain_mm"], 96.5)
        self.assertEqual(sylhet_day["models"], 3)
        self.assertEqual(by_id["rajshahi"]["days"][1]["risk"]["rain"], 0)
        self.assertEqual(by_id["rajshahi"]["worst"], 0)
        self.assertEqual(by_id["barishal"]["days"][2]["risk"]["wind"], 1)
        self.assertEqual(by_id["coxsbazar"]["days"][1]["risk"]["rain"], 1)
        self.assertEqual(by_id["dhaka"]["worst"], 0)

    def test_divisions_accept_single_model_payload(self):
        dates = [(NOW + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(7)]
        payload = [{"daily": dict(BASE_DAILY, time=dates)} for _ in bd.DIVISIONS]
        payload[0]["daily"]["precipitation_sum"] = [100.0] + [0.0] * 6
        divisions = bd.build_divisions(payload)
        self.assertEqual(divisions[0]["days"][0]["risk"]["rain"], 2)
        self.assertEqual(divisions[0]["days"][0]["models"], 1)

    def test_risk_summary(self):
        summary = {r["type"]: r for r in bd.summarize_risks(bd.build_divisions(mock_forecast()))}
        self.assertEqual(summary["rain"]["level"], 2)
        self.assertEqual(summary["rain"]["divisions"][0], "sylhet")
        self.assertIn("coxsbazar", summary["rain"]["divisions"])
        self.assertNotIn("rajshahi", summary["rain"]["divisions"])
        self.assertIn("barishal", summary["wind"]["divisions"])
        self.assertNotIn("heat", summary)

    def test_risk_summary_respects_horizon(self):
        divisions = bd.build_divisions(mock_forecast())
        divisions[0]["days"][5]["risk"]["heat"] = 2
        self.assertFalse([r for r in bd.summarize_risks(divisions) if r["type"] == "heat"])

    def test_wrong_forecast_count_returns_none(self):
        self.assertIsNone(bd.build_divisions({"daily": {}}))

    def test_river_trends_and_ensemble_range(self):
        rivers = {r["id"]: r for r in bd.build_rivers(mock_flood(), "2026-12-11")}
        self.assertEqual(rivers["jamuna"]["trend"], "steady")
        self.assertEqual(rivers["padma"]["trend"], "falling")
        self.assertEqual(rivers["teesta"]["trend"], "steady")
        self.assertEqual(rivers["surma"]["trend"], "rising")
        self.assertEqual(rivers["jamuna"]["now"], 41000 + 600 * 7)
        self.assertLess(rivers["surma"]["peak_low"], rivers["surma"]["peak"])
        self.assertGreater(rivers["surma"]["peak_high"], rivers["surma"]["peak"])
        self.assertNotIn("low", rivers["surma"]["series"][0])

    def test_classify_trend_guards_zero_discharge(self):
        self.assertEqual(bd.classify_trend(0, 10, 10), "steady")

    def test_report_degrades_to_previous_sections(self):
        previous = bd.build_report(NOW, {}, fetch=mock_fetch)

        def flaky(url):
            return None if url.startswith(bd.USGS_QUERY) else mock_fetch(url)
        report = bd.build_report(NOW + timedelta(hours=7), previous, fetch=flaky)
        self.assertEqual(report["stale_sections"], ["earthquakes"])
        self.assertEqual(report["earthquakes"], previous["earthquakes"])

    def test_weather_and_rivers_are_reused_while_fresh(self):
        previous = bd.build_report(NOW, {}, fetch=mock_fetch)
        calls = []

        def tracking(url):
            calls.append(url)
            return mock_fetch(url)
        bd.build_report(NOW + timedelta(minutes=15), previous, fetch=tracking)
        self.assertFalse([u for u in calls if u.startswith(bd.OPEN_METEO_FORECAST)])
        self.assertFalse([u for u in calls if u.startswith(bd.OPEN_METEO_FLOOD)])
        calls.clear()
        later = bd.build_report(NOW + timedelta(hours=1), previous, fetch=tracking)
        self.assertTrue([u for u in calls if u.startswith(bd.OPEN_METEO_FORECAST)])
        self.assertFalse([u for u in calls if u.startswith(bd.OPEN_METEO_FLOOD)])
        self.assertEqual(later["fetched_at"]["rivers"], previous["fetched_at"]["rivers"])

    def test_sample_data_is_never_reused(self):
        sample = bd.build_report(NOW, {}, fetch=mock_fetch)
        sample["sample"] = True
        calls = []

        def tracking(url):
            calls.append(url)
            return mock_fetch(url)
        bd.build_report(NOW + timedelta(minutes=5), sample, fetch=tracking)
        self.assertTrue([u for u in calls if u.startswith(bd.OPEN_METEO_FLOOD)])

    def test_report_returns_none_when_everything_fails(self):
        self.assertIsNone(bd.build_report(NOW, {}, fetch=lambda url: None))

    def test_gdacs_falls_back_to_plain_query(self):
        calls = []

        def fetch(url):
            calls.append(url)
            if url.startswith(bd.GDACS_SEARCH) and "?" in url:
                return None
            return mock_fetch(url)
        report = bd.build_report(NOW, {}, fetch=fetch)
        self.assertTrue(report["regional_events"])
        self.assertIn(bd.GDACS_SEARCH, calls)


def write_sample() -> None:
    report = bd.build_report(NOW, {}, fetch=mock_fetch)
    report["sample"] = True
    report["fetched_at"] = {}
    out = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "bangladesh.json"))
    with open(out, "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print("wrote", out)


if __name__ == "__main__":
    if "--write-sample" in sys.argv:
        write_sample()
    else:
        unittest.main()
