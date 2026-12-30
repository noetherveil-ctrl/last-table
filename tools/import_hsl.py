"""Reduce one HSL GTFS service day to evening trains at selected stations."""

import argparse
import csv
import datetime as dt
import io
import json
import zipfile
from collections import defaultdict
from pathlib import Path

STATIONS = (
    "Kivenlahti", "Matinkylä", "Tapiola", "Aalto-yliopisto", "Keilaniemi",
    "Lauttasaari", "Kamppi", "Helsinki Central", "Hakaniemi", "Sörnäinen",
    "Kalasatama", "Itäkeskus", "Vuosaari", "Mellunmäki", "Pasila",
    "Huopalahti", "Leppävaara", "Espoo", "Kirkkonummi", "Myyrmäki",
    "Lentoasema", "Tikkurila", "Kerava", "Malmi", "Oulunkylä",
)
ALIASES = {
    "Rautatientori": "Helsinki Central",
    "Helsinki": "Helsinki Central",
    "Tikkurila/VR": "Tikkurila",
    "Oulunkylän asema": "Oulunkylä",
    "Huopalahden asema": "Huopalahti",
    "Leppävaaran asema": "Leppävaara",
}
TYPES = {"109", "1", "900"}


def seconds(text):
    h, m, s = map(int, text.split(":"))
    return 3600 * h + 60 * m + s


def active_services(calendar, exceptions, day):
    stamp = day.strftime("%Y%m%d")
    weekday = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")[
        day.weekday()
    ]
    active = {
        row["service_id"]
        for row in calendar
        if row["start_date"] <= stamp <= row["end_date"] and row[weekday] == "1"
    }
    for row in exceptions:
        if row["date"] == stamp:
            if row["exception_type"] == "1":
                active.add(row["service_id"])
            elif row["exception_type"] == "2":
                active.discard(row["service_id"])
    return active


def extract(archive, day):
    def rows(table):
        with archive.open(table + ".txt") as raw:
            with io.TextIOWrapper(raw, encoding="utf-8-sig", newline="") as text:
                yield from csv.DictReader(text)

    services = active_services(rows("calendar"), rows("calendar_dates"), day)
    routes = {
        row["route_id"]: row["route_short_name"]
        for row in rows("routes")
        if row["route_type"] in TYPES
    }
    trips = {
        row["trip_id"]: routes[row["route_id"]]
        for row in rows("trips")
        if row["service_id"] in services and row["route_id"] in routes
    }
    if not trips:
        raise ValueError("no rail services on this date in the supplied feed")
    names = {}
    for row in rows("stops"):
        name = row["stop_name"].strip().removesuffix(" (M)")
        name = ALIASES.get(name, name)
        if name in STATIONS:
            names[row["stop_id"]] = STATIONS.index(name)

    calls = defaultdict(list)
    # HSL stop_times is large. Prefilter by its unquoted first field before
    # decoding the full CSV record. This is specific to this feed's layout.
    lookup = {key.encode(): key for key in trips}
    with archive.open("stop_times.txt") as source:
        header = next(csv.reader([next(source).decode("utf-8-sig")]))
        if header[0] != "trip_id":
            raise ValueError("unexpected HSL stop_times layout")
        for raw in source:
            key = lookup.get(raw.partition(b",")[0].strip(b'"'))
            if key is None:
                continue
            row = dict(zip(header, next(csv.reader([raw.decode("utf-8")])), strict=True))
            station = names.get(row["stop_id"])
            if station is None:
                continue
            arrive, depart = seconds(row["arrival_time"]), seconds(row["departure_time"])
            if depart < 17 * 3600 or arrive > 26 * 3600:
                continue
            board = row["pickup_type"] in ("0", "")
            exit_here = row["drop_off_type"] in ("0", "")
            calls[key].append((int(row["stop_sequence"]), station, arrive, depart, board, exit_here))

    result = []
    for key, stops in sorted(calls.items()):
        if len(stops) > 1:
            sequence = [[station, a, d, int(board), int(exit_here)]
                        for _, station, a, d, board, exit_here in sorted(stops)]
            result.append([trips[key], sequence])
    if not result:
        raise ValueError("no trips connect the selected stations")
    return {
        "serviceDate": day.isoformat(),
        "feedVersion": next(rows("feed_info"))["feed_version"],
        "stations": STATIONS,
        "trips": result,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("date", type=dt.date.fromisoformat)
    parser.add_argument("--output", type=Path, default=Path("src/helsinki.json"))
    args = parser.parse_args()
    with zipfile.ZipFile(args.archive) as archive:
        result = extract(archive, args.date)
    args.output.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n"
    )
    print(len(result["trips"]), "scheduled trips")
