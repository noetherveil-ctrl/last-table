import test from "node:test";
import assert from "node:assert/strict";
import { expand, earliest, latest, plan } from "../src/planner.ts";
import data from "../src/helsinki.json" with { type: "json" };

const leg = (from, to, dep, arr, trip = dep) => ({
  from,
  to,
  dep,
  arr,
  trip,
  line: "R",
});
const guest = { home: 2, ready: 0, deadline: 80 };

test("one spare train at the start cannot cover a missed transfer", () => {
  const edges = [leg(0, 1, 10, 20), leg(0, 2, 25, 55), leg(1, 2, 40, 70)];
  const labels = latest(edges, guest, 5);
  assert.equal(labels.plain.get(0).dep, 25);
  assert.equal(labels.protectedPaths.has(0), false);
  edges.push(leg(1, 2, 45, 80));
  const result = latest(edges, guest, 5).protectedPaths.get(0);
  assert.equal(result.dep, 10);
  assert.deepEqual(
    result.backups.map((path) => path[0].dep),
    [25, 45],
  );
});

test("the recovery time applies to alternative departures too", () => {
  const edges = [leg(1, 2, 20, 60), leg(1, 2, 21, 61), leg(1, 2, 26, 81)];
  assert.equal(latest(edges, guest, 5).protectedPaths.has(1), false);
  assert.equal(latest(edges, guest, 1).protectedPaths.get(1).dep, 20);
  assert.throws(() => latest(edges, guest, 0), RangeError);
});

test("stay seated through intermediate calls, including a restricted platform", () => {
  const edges = expand([
    [
      "15",
      [
        [0, 1, 1, 1, 0],
        [1, 2, 3, 0, 0],
        [2, 4, 4, 0, 1],
      ],
    ],
  ]);
  assert.equal(edges.length, 1);
  assert.equal(earliest(edges, { ...guest, home: 0 }, 8).get(2).arr, 4);
  assert.throws(
    () =>
      expand([
        [
          "X",
          [
            [1, 10, 10, 1, 0],
            [2, 9, 9, 0, 1],
          ],
        ],
      ]),
    RangeError,
  );
});

test("after midnight is on the same time axis; walking cuts both ends", () => {
  const people = [
    { home: 0, ready: 86000, deadline: 87600 },
    { home: 1, ready: 86100, deadline: 87660 },
  ];
  const edges = [leg(0, 1, 86200, 86400), leg(1, 0, 87000, 87600)];
  const r = plan(edges, people, [1], 60, 60);
  assert.equal(r.plain[0].minutes, 8);
  assert.deepEqual(r.plain[0].firstToLeave, [0]);
  assert.deepEqual(r.plain[0].lastToArrive, [0]);
  assert.deepEqual(r.protected, []);
  assert.equal(plan(edges, people, [1], 60, 300).plain.length, 0);
});

// Slow independent oracle: enumerate every feasible itinerary, then explicitly
// try missing each boarding and walking to the next platform.
function journeys(edges, start, home, now, deadline, transfer) {
  if (start === home) return [[]];
  const all = [];
  for (const e of edges) {
    if (e.from !== start || e.dep < now || e.arr > deadline) continue;
    for (const rest of journeys(
      edges,
      e.to,
      home,
      e.arr + transfer,
      deadline,
      transfer,
    ))
      all.push([e, ...rest]);
  }
  return all;
}

test("450 small networks agree with exhaustive route enumeration", () => {
  let seed = 3;
  const rnd = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
  };
  for (let example = 0; example < 450; example++) {
    const edges = [];
    for (let j = 0; j < 23; j++) {
      const a = rnd(5),
        b = rnd(5),
        dep = rnd(35);
      if (a !== b) edges.push(leg(a, b, dep, dep + 1 + rnd(7), j));
    }
    edges.sort((a, b) => a.dep - b.dep);
    const transfer = 1 + rnd(4);
    const g = { home: rnd(5), ready: rnd(10), deadline: 29 + rnd(12) };
    const { plain, protectedPaths } = latest(edges, g, transfer);
    const forward = earliest(edges, g, transfer);
    for (let i = 0; i < 5; i++) {
      if (i === g.home) continue;
      const outbound = journeys(edges, g.home, i, g.ready, Infinity, transfer);
      assert.equal(
        forward.get(i)?.arr ?? Infinity,
        Math.min(...outbound.map((p) => p.at(-1).arr)),
      );
      const paths = journeys(edges, i, g.home, 0, g.deadline, transfer);
      const covered = paths.filter((p) =>
        p.every(
          (e) =>
            journeys(
              edges,
              e.from,
              g.home,
              e.dep + transfer,
              g.deadline,
              transfer,
            ).length > 0,
        ),
      );
      for (const [map, choices] of [
        [plain, paths],
        [protectedPaths, covered],
      ])
        assert.equal(
          map.get(i)?.dep ?? -Infinity,
          Math.max(...choices.map((p) => p[0].dep)),
        );
    }
  }
});

test("the Helsinki sample matches the walkthrough and every backup can be ridden", () => {
  const edges = expand(data.trips);
  const stations = data.stations.map((_, i) => i);
  const guests = [16, 12, 21].map((home, i) => ({
    home,
    ready: 60 * [1110, 1125, 1140][i],
    deadline: 60 * [1430, 1480, 1460][i],
  }));
  const result = plan(edges, guests, stations, 480, 240);
  assert.equal(data.serviceDate, "2027-01-08");
  assert.equal(data.stations[result.protected[0].station], "Helsinki Central");
  assert.equal(result.plain[0].minutes, 251);
  assert.equal(result.protected[0].minutes, 230);
  assert.equal(
    result.protected[0].outbound[0].backups[0][0].dep,
    23 * 3600 + 33 * 60,
  );
  function check(rides, from, ready, to, deadline) {
    for (const e of rides) {
      assert.equal(e.from, from);
      assert.ok(e.dep >= ready);
      from = e.to;
      ready = e.arr + 480;
    }
    assert.equal(from, to);
    if (rides.length) assert.ok(rides.at(-1).arr <= deadline);
  }
  for (const p of result.protected) {
    guests.forEach((g, i) => {
      check(p.inbound[i].legs, g.home, g.ready, p.station, p.start - 240);
      const path = p.outbound[i];
      check(path.legs, p.station, p.end + 240, g.home, g.deadline);
      assert.equal(path.legs.length, path.backups.length);
      path.legs.forEach((e, j) =>
        check(path.backups[j], e.from, e.dep + 480, g.home, g.deadline),
      );
    });
  }
});
