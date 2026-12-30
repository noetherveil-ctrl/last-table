/** Seconds since the start of a service day. Midnight is 86400, never zero. */
export type Call = [
  station: number,
  arrival: number,
  departure: number,
  board: number,
  exit: number,
];
export type Trip = [line: string, stops: Call[]];

export interface Ride {
  trip: number;
  line: string;
  from: number;
  to: number;
  dep: number;
  arr: number;
}

export interface Guest {
  home: number;
  ready: number;
  deadline: number;
}

export interface Path {
  dep: number;
  arr: number;
  legs: Ride[];
  /** In a protected path, backups[i] starts where leg i was missed. */
  backups: Ride[][];
}

export interface Proposal {
  station: number;
  start: number;
  end: number;
  minutes: number;
  inbound: Path[];
  outbound: Path[];
  firstToLeave: number[];
  lastToArrive: number[];
}

/** A single ride may pass intermediate stations without a transfer penalty. */
export function expand(trips: Trip[]): Ride[] {
  const edges: Ride[] = [];
  trips.forEach(([line, calls], trip) => {
    for (let i = 0; i < calls.length; i++) {
      const [from, , dep, board] = calls[i]!;
      if (!board) continue;
      for (let j = i + 1; j < calls.length; j++) {
        const [to, arr, , , exit] = calls[j]!;
        if (!exit || from === to) continue;
        if (dep >= arr) throw new RangeError("A ride must take positive time");
        edges.push({ trip, line, from, to, dep, arr });
      }
    }
  });
  return edges.sort(
    (a, b) => a.dep - b.dep || a.arr - b.arr || a.trip - b.trip,
  );
}

const at = (t: number): Path => ({ dep: t, arr: t, legs: [], backups: [] });

/** Forward scan. A label with an earlier arrival can wait for every later ride. */
export function earliest(
  edges: Ride[],
  guest: Guest,
  transfer: number,
): Map<number, Path> {
  const labels = new Map([[guest.home, at(guest.ready)]]);
  for (const edge of edges) {
    const before = labels.get(edge.from);
    if (!before || before.arr + (before.legs.length ? transfer : 0) > edge.dep)
      continue;
    const old = labels.get(edge.to);
    if (
      old &&
      (old.arr < edge.arr ||
        (old.arr === edge.arr && old.legs.length <= before.legs.length + 1))
    )
      continue;
    labels.set(edge.to, {
      dep: before.legs.length ? before.dep : edge.dep,
      arr: edge.arr,
      legs: [...before.legs, edge],
      backups: [],
    });
  }
  return labels;
}

function update(
  labels: Map<number, Path>,
  edge: Ride,
  transfer: number,
  fallback?: Path,
) {
  const next = labels.get(edge.to);
  if (!next || edge.arr + (next.legs.length ? transfer : 0) > next.dep) return;
  const old = labels.get(edge.from);
  const arr = next.legs.length ? next.arr : edge.arr;
  if (
    old &&
    (old.dep > edge.dep ||
      (old.dep === edge.dep &&
        (old.legs.length < next.legs.length + 1 ||
          (old.legs.length === next.legs.length + 1 && old.arr <= arr))))
  )
    return;
  labels.set(edge.from, {
    dep: edge.dep,
    arr,
    legs: [edge, ...next.legs],
    backups: fallback ? [fallback.legs, ...next.backups] : [],
  });
}

/** Two reverse scans fused into one. A miss spends the one remaining backup. */
export function latest(edges: Ride[], guest: Guest, transfer: number) {
  if (!(transfer > 0)) throw new RangeError("Recovery time must be positive");
  const plain = new Map([[guest.home, at(guest.deadline)]]);
  const protectedPaths = new Map(plain);
  for (let i = edges.length - 1; i >= 0; i--) {
    const edge = edges[i]!;
    const fallback = plain.get(edge.from);
    // After a missed departure the passenger is still at the boarding stop.
    // The backup must allow time to reach the next platform.
    if (
      fallback &&
      fallback.legs.length &&
      fallback.dep >= edge.dep + transfer
    ) {
      update(protectedPaths, edge, transfer, fallback);
    }
    update(plain, edge, transfer);
  }
  return { plain, protectedPaths };
}

export function plan(
  edges: Ride[],
  guests: Guest[],
  stations: number[],
  transfer: number,
  walk: number,
) {
  if (
    !guests.length ||
    walk < 0 ||
    transfer <= 0 ||
    guests.some((g) => g.ready >= g.deadline)
  )
    throw new RangeError("Invalid time constraints");
  const routes = guests.map((g) => ({
    there: earliest(edges, g, transfer),
    ...latest(edges, g, transfer),
  }));
  function rank(mode: "plain" | "protectedPaths") {
    const proposals: Proposal[] = [];
    for (const station of stations) {
      const inbound: Path[] = [],
        outbound: Path[] = [];
      for (const r of routes) {
        const a = r.there.get(station),
          b = r[mode].get(station);
        if (!a || !b) break;
        inbound.push(a);
        outbound.push(b);
      }
      if (inbound.length !== guests.length) continue;
      const start = Math.max(...inbound.map((p) => p.arr)) + walk;
      const end = Math.min(...outbound.map((p) => p.dep)) - walk;
      if (end <= start) continue;
      const lastToArrive = inbound.flatMap((p, i) =>
        p.arr + walk === start ? [i] : [],
      );
      const firstToLeave = outbound.flatMap((p, i) =>
        p.dep - walk === end ? [i] : [],
      );
      proposals.push({
        station,
        start,
        end,
        minutes: Math.floor((end - start) / 60),
        inbound,
        outbound,
        lastToArrive,
        firstToLeave,
      });
    }
    return proposals.sort(
      (a, b) => b.minutes - a.minutes || b.end - a.end || a.station - b.station,
    );
  }
  return { plain: rank("plain"), protected: rank("protectedPaths") };
}
