# Last Table

If I miss the train after dinner, can I still get home? And if three of us
live on different lines, where should we meet?

I tried this with one Friday evening in Helsinki. Pick two to six home
stations, set when each person can leave and when they need to be back.
Last Table ranks meeting points by **minutes everyone can spend together**.

[Open the demo](https://noetherveil-ctrl.github.io/last-table/) · [Download the offline page](https://github.com/noetherveil-ctrl/last-table/raw/refs/heads/main/docs/index.html)

[![Three friends can meet near Helsinki Central from 19:18 to 23:08 and still have a backup ride home.](docs/preview.jpg)](https://noetherveil-ctrl.github.io/last-table/)

## What a backup costs

Leave the three example stations as they are and switch between the two
return options. The best stop is Helsinki Central in both cases.

| At the table | First person leaves | Time together |
| --- | --- | --- |
| Keep a backup | 23:08 | 3 h 50 min |
| Take the last possible ride | 23:29 | 4 h 11 min |

Where do those 21 minutes go? Open the row for Leppävaara. It takes four
minutes to walk back to the station. The U train leaves at 23:12. Miss it
and there's an L at 23:33 that still gets you there before 23:50.

The more interesting case is **Compare stops → Pasila → Vuosaari**.
There are two ways to get stuck, at Pasila and at the transfer downtown.
The app shows a separate way home for each miss.

## The part I had to think through

It's tempting to look up each person's last two trains. That fails if the two
trains both feed into the same last connection.

I turn each scheduled trip into possible rides between pairs of stops.
Staying on board through a station costs no transfer time. For each person
I scan the rides forward to get the earliest arrivals, then backward keeping
two departure times per station.

* **No backup left.** I can board if I can get home from the next stop by
  my deadline.
* **One backup left.** If I board, I still need a backup at every later
  change. If I miss this ride, I need an ordinary journey from **this stop**
  that leaves after the recovery time.

At each candidate stop, dinner begins when the last person gets there and
ends when the first has to leave. I subtract the walk in both directions.
Ties favor a later finish.

The [planner](src/planner.ts) keeps the actual rides behind each time.
The [tests](tests/planner.test.mjs) compare the scans against exhaustive
enumeration on 450 small networks and check every backup in the example.
Expanding a trip with *k* stops takes quadratic space in *k*. That's a
reasonable trade here with 25 stations. I'd change the representation before
trying to load a whole country's bus network.

## Run locally

Open [docs/index.html](docs/index.html) from disk for the bundled version.
For development, use Node 24, pnpm 11 and Python 3.11 or newer.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm check
pnpm test
python tools/test_import.py
pnpm start
```

Visit [localhost:4173](http://127.0.0.1:4173). Run `pnpm build` after
changes and reload. `pnpm snapshot` also refreshes the GitHub Pages file.
The timetable, fonts and code are all inside that one file. The copy button
includes the group's choices in the URL fragment when served over HTTP.

## Which Friday?

**8 January 2027**, from 17:00 to 02:00 the next morning. I kept 25 stations
on metro, commuter rail and light rail line 15, for 636 trips with at least
two selected calls. Some platforms are grouped together, including
Rautatientori metro and Helsinki Central. Times to change platforms are
estimates. There are no live updates, opening hours, buses or cancellations.
One missed boarding is covered on the return trip only. For actual travel,
check [HSL](https://www.hsl.fi/en).

Timetable adapted from [Helsinki Region Transport, © HSL 2026](https://www.hsl.fi/en/hsl/open-data)
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The [importer](tools/import_hsl.py) used feed version `2026-12-30 04:44:57`.
It applies calendar exceptions, merges station names and filters the
schedule. The [source archive](https://infopalvelut.storage.hsldev.com/gtfs/hsl.zip)
changes daily. The processed [snapshot](src/helsinki.json) is committed so
the example stays reproducible.

```sh
python tools/import_hsl.py hsl.zip 2027-01-08
```

Use a service date covered by your archive. If you change dates, also update
the page copy and the example assertions. The bundled Manrope and Fraunces
fonts include their SIL Open Font License notices in the HTML.
