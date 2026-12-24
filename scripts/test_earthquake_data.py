#!/usr/bin/env python3
"""Offline tests for fetch_earthquake_data.py: python scripts/test_earthquake_data.py"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from unittest import mock

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_earthquake_data as eq  # noqa: E402

NOW = datetime(2026, 12, 24, 6, 0, tzinfo=timezone.utc)
ATOM = {"a": "http://www.w3.org/2005/Atom"}


def quake(fid, mag, hours_ago, place="10 km N of Somewhere, Japan", **props):
    time_ms = int((NOW - timedelta(hours=hours_ago)).timestamp() * 1000)
    return {"id": fid,
            "properties": {"mag": mag, "place": place, "time": time_ms,
                           "url": f"https://earthquake.usgs.gov/earthquakes/eventpage/{fid}", **props},
            "geometry": {"type": "Point", "coordinates": [140.0, 38.0, 10.0]}}


def hazard(etype, eid, alert, days_ago, name="Event", **props):
    to = (NOW - timedelta(days=days_ago)).strftime("%Y-%m-%dT%H:%M:%S")
    return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [120.123, 14.567]},
            "properties": {"eventtype": etype, "eventid": eid, "name": name, "alertlevel": alert,
                           "country": "Philippines", "fromdate": "2026-12-01T00:00:00", "todate": to,
                           # GDACS really does send "false" for ongoing events.
                           "iscurrent": "false",
                           "severitydata": {"severitytext": "Some severity"},
                           "url": {"report": f"https://www.gdacs.org/report.aspx?eventid={eid}"},
                           **props}}


class SignificantList(unittest.TestCase):
    def test_keeps_the_whole_30_day_window(self):
        month = {"features": [quake(f"q{i}", 4.6, i) for i in range(700)]}
        recent = eq.build_earthquake_summary(None, None, month)["significant_recent"]
        self.assertEqual(len(recent), 700)
        self.assertEqual(recent[0]["id"], "q0")


class Hazards(unittest.TestCase):
    def build(self, *responses):
        return eq.build_hazards_summary(list(responses), NOW)

    def test_recent_events_are_kept_and_old_ones_dropped(self):
        result = self.build({"features": [hazard("TC", 1, "Orange", 1), hazard("WF", 2, "Red", 20)]}, None)
        self.assertFalse(result["unavailable"])
        self.assertEqual([e["id"] for e in result["events"]], ["TC1"])
        self.assertEqual((result["events"][0]["lat"], result["events"][0]["lon"]), (14.57, 120.12))

    def test_most_serious_first_then_newest_without_duplicates(self):
        result = self.build(
            {"features": [hazard("FL", 1, "Orange", 3), hazard("FL", 2, "Orange", 1), hazard("VO", 3, "Red", 5)]},
            {"features": [hazard("VO", 3, "Red", 5), hazard("TC", 4, "Green", 0)]})
        self.assertEqual([e["id"] for e in result["events"]], ["VO3", "FL2", "FL1", "TC4"])

    def test_earthquakes_and_broken_rows_are_skipped(self):
        broken = hazard("FL", 9, "Red", 1)
        broken["geometry"] = None
        self.assertEqual(self.build({"features": [hazard("EQ", 1, "Red", 0), broken, {}]})["events"], [])

    def test_names_are_tidied(self):
        event = self.build({"features": [hazard("VO", 1, "Green", 1, name="Eruption  Krakatau")]})["events"][0]
        self.assertEqual(event["name"], "Eruption Krakatau")

    def test_unavailable_only_when_every_request_failed(self):
        self.assertTrue(self.build(None, None)["unavailable"])
        self.assertFalse(self.build(None, {"features": []})["unavailable"])


class AtomFeed(unittest.TestCase):
    def feed(self, *features, now=NOW):
        quakes = eq.build_earthquake_summary(None, None, {"features": list(features)})["significant_recent"]
        return eq.build_atom_feed(quakes, now)

    def test_only_major_quakes_and_text_is_escaped(self):
        xml = self.feed(quake("big", 6.2, 1, place="Tom & Jerry <Is>", tsunami=1, alert="yellow"),
                        quake("small", 5.9, 2))
        entries = ET.fromstring(xml).findall("a:entry", ATOM)
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0].findtext("a:title", None, ATOM), "M6.2 - Tom & Jerry <Is>")
        self.assertIn("yellow", entries[0].findtext("a:summary", None, ATOM))
        self.assertIn("tsunami", entries[0].findtext("a:summary", None, ATOM))

    def test_unchanged_quakes_give_an_identical_file(self):
        big = quake("big", 7.0, 1)
        self.assertEqual(self.feed(big), self.feed(big, now=NOW + timedelta(days=2)))

    def test_empty_feed_is_valid(self):
        self.assertIsNotNone(ET.fromstring(self.feed()).find("a:updated", ATOM))


class MainRun(unittest.TestCase):
    def test_writes_every_output_file(self):
        def fake_fetch(url):
            if "gdacs" in url:
                recent = hazard("VO", 1, "Orange", 0)
                recent["properties"]["todate"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")
                return {"features": [recent]}
            if "weather.gov" in url:
                return None
            return {"features": [quake("big", 6.5, 1)]}

        with tempfile.TemporaryDirectory() as root:
            with mock.patch.object(eq, "fetch_json", fake_fetch), \
                    mock.patch.object(eq, "__file__", os.path.join(root, "scripts", "x.py")):
                self.assertEqual(eq.main(), 0)
            with open(os.path.join(root, "data", "latest.json"), encoding="utf-8") as handle:
                data = json.load(handle)
            self.assertEqual(data["world_hazards"]["events"][0]["id"], "VO1")
            ET.parse(os.path.join(root, "data", "feed.xml"))
            self.assertTrue(os.path.exists(os.path.join(root, "data", "history.csv")))


if __name__ == "__main__":
    unittest.main()
