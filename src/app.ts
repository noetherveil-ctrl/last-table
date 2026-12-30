import data from "./helsinki.json";
import { expand, plan } from "./planner.ts";
import type { Guest, Path, Proposal, Ride, Trip } from "./planner.ts";
import { skyline } from "./skyline.ts";

const names = data.stations;
const stations = names.map((_, i) => i);
const sorted = [...stations].sort((a, b) =>
  names[a]!.localeCompare(names[b]!, "fi"),
);
const edges = expand(data.trips as Trip[]);
const letters = "ABCDEF";
const el = (id: string) => document.getElementById(id)!;
const sel = (id: string) => el(id) as HTMLSelectElement;
const button = (id: string) => el(id) as HTMLButtonElement;
const time = (t: number) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return pad(Math.floor(t / 3600) % 24) + ":" + pad(Math.floor(t / 60) % 60);
};
const duration = (n: number) =>
  `${n >= 60 ? Math.floor(n / 60) + " h " : ""}${n % 60} min`;
const sequence = (a: number, b: number, step: number) =>
  Array.from({ length: (b - a) / step + 1 }, (_, i) => a + i * step);
const readyTimes = sequence(17 * 3600, 21 * 3600, 300);
const deadlines = sequence(21 * 3600 + 900, 26 * 3600, 300);
const buffers = [3, 5, 8, 10, 12, 15, 20];
const walks = [0, 2, 4, 5, 8, 10, 15, 20];
const defaults = (): Guest[] => [
  { home: 16, ready: 1110 * 60, deadline: 1430 * 60 },
  { home: 12, ready: 1125 * 60, deadline: 1480 * 60 },
  { home: 21, ready: 1140 * 60, deadline: 1460 * 60 },
];
let guests = defaults();
let buffer = 8,
  walk = 4,
  safe = true,
  picked = -1;
let active: Proposal | undefined;
const options = (
  values: number[],
  chosen: number,
  label: (v: number) => string,
) =>
  values
    .map(
      (v) =>
        `<option value="${v}"${v === chosen ? " selected" : ""}>${label(v)}</option>`,
    )
    .join("");
const dot = (i: number) => `<span class="tag p${i}">${letters[i]}</span>`;
const line = (s: string) =>
  `<span class="line ${s.startsWith("M") ? "metro" : s === "15" ? "tram" : "train"}">${s}</span>`;

function restore() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const people = hash.getAll("p").map((item) => {
    const [home, ready, deadline] = item.split(".").map(Number);
    return { home, ready, deadline } as Guest;
  });
  if (
    people.length < 2 ||
    people.length > letters.length ||
    people.some(
      (p) =>
        !stations.includes(p.home) ||
        !readyTimes.includes(p.ready) ||
        !deadlines.includes(p.deadline),
    )
  )
    return;
  guests = people;
  const b = Number(hash.get("b")),
    w = Number(hash.get("w"));
  if (buffers.includes(b)) buffer = b;
  if (hash.has("w") && walks.includes(w)) walk = w;
  safe = hash.get("safe") !== "0";
  if (hash.has("stop") && stations.includes(Number(hash.get("stop"))))
    picked = Number(hash.get("stop"));
}

function address() {
  const hash = new URLSearchParams();
  guests.forEach((p) =>
    hash.append("p", [p.home, p.ready, p.deadline].join(".")),
  );
  hash.set("b", String(buffer));
  hash.set("w", String(walk));
  hash.set("safe", safe ? "1" : "0");
  if (picked >= 0) hash.set("stop", String(picked));
  return location.href.split("#")[0] + "#" + hash;
}

function controls() {
  el("guests").innerHTML = guests
    .map(
      (g, i) => `
    <div class="guest">
      <div class="home">${dot(i)}
        <select data-person="${i}" data-field="home" aria-label="Station for ${letters[i]}">${options(sorted, g.home, (v) => names[v]!)}</select>
        ${guests.length > 2 ? `<button class="remove" aria-label="Remove person ${letters[i]}" data-remove="${i}">×</button>` : ""}
      </div>
      <div class="times">
        <label>Ready at<select data-person="${i}" data-field="ready">${options(readyTimes, g.ready, time)}</select></label>
        <label>Home by<select data-person="${i}" data-field="deadline">${options(deadlines, g.deadline, (t) => time(t) + (t >= 86400 ? " +1" : ""))}</select></label>
      </div>
    </div>`,
    )
    .join("");
  button("add").disabled = guests.length === letters.length;
  sel("walk").innerHTML = options(walks, walk, (n) => n + " min");
  sel("buffer").innerHTML = options(buffers, buffer, (n) => n + " min");
}

function legs(rides: Ride[]) {
  if (!rides.length) return "<p>Already at this station.</p>";
  return rides
    .map(
      (r, i) =>
        `<div class="leg">${line(r.line)}<span><b>${time(r.dep)}</b> ${names[r.from]} <span class="arrow">→</span> <b>${time(r.arr)}</b> ${names[r.to]}</span></div>` +
        (i < rides.length - 1
          ? `<small>${(rides[i + 1]!.dep - r.arr) / 60} min to change at ${names[r.to]}</small>`
          : ""),
    )
    .join("");
}

function journey(p: Path, there: Path, i: number, first: boolean) {
  const heading = p.legs.length
    ? p.legs.map((r) => line(r.line)).join("")
    : "Walk";
  const details = p.backups
    .map(
      (rides, j) =>
        `<div class="backup"><strong>Miss the ${time(p.legs[j]!.dep)} at ${names[p.legs[j]!.from]}?</strong>${legs(rides)}</div>`,
    )
    .join("");
  return `<details class="route"><summary>
    ${dot(i)}<span class="to">${names[guests[i]!.home]}${first ? "<small>First to leave</small>" : ""}</span>
    <span class="lines">${heading}</span>
    <span class="range">${p.legs.length ? time(p.dep) + " <span>→</span> " + time(p.arr) : "by " + time(p.arr)}</span>
    </summary>
    <div class="directions"><strong>To dinner</strong>${legs(there.legs)}
    <strong>Back home</strong>${legs(p.legs)}${details}</div>
  </details>`;
}

function render() {
  const result = plan(edges, guests, stations, buffer * 60, walk * 60);
  const ranked = safe ? result.protected : result.plain;
  active = ranked.find((p) => p.station === picked) ?? ranked[0];
  if (active?.station !== picked) picked = -1;
  const best = active;
  button("protected").setAttribute("aria-pressed", String(safe));
  button("plain").setAttribute("aria-pressed", String(!safe));
  button("copy").disabled = !best;
  button("copy").textContent = "Copy plan";
  if (!best) {
    el("results").innerHTML =
      `<div class="empty"><h3>No shared dinner window</h3><p>Try a later curfew, a shorter walk or an earlier start.${safe && result.plain.length ? " There are options without a backup." : ""}</p></div>`;
    el("status").textContent = "No shared dinner window";
    return;
  }
  const plain = result.plain.find((p) => p.station === best.station)!;
  const backup = result.protected.find((p) => p.station === best.station);
  const cost = backup ? plain.minutes - backup.minutes : 0;
  const note = !backup
    ? "No backup plan works at this stop."
    : cost === 0
      ? "A backup is possible without leaving any earlier."
      : safe
        ? `Leave ${cost} min earlier to keep a backup for everyone.`
        : `Stay ${cost} min longer and give up the backup.`;
  const position = ranked.indexOf(best);
  el("status").textContent =
    `${names[best.station]}, ${time(best.start)} to ${time(best.end)}, ${duration(best.minutes)} together.`;
  el("results").innerHTML = `<article class="ticket">${skyline()}
      <div class="stub"><span class="eyebrow">${position === 0 ? "Best meeting point" : "Meeting point · #" + (position + 1)}</span>
      <h2>${names[best.station]}</h2>
      <div class="window">${time(best.start)} <span>→</span> ${time(best.end)}</div>
      <div class="duration">${duration(best.minutes)} together</div></div>
    </article>
    <div class="note"><span>${safe ? "✓" : "!"}</span> ${note}</div>
    <div class="views" role="group" aria-label="View results">
      <button id="showTrips" aria-pressed="true">Rides home</button>
      <button id="showAll" aria-pressed="false">Compare stops <span>${ranked.length}</span></button>
    </div>
    <div id="rides">${best.outbound.map((p, i) => journey(p, best.inbound[i]!, i, best.firstToLeave.includes(i))).join("")}
    <p class="footnote">${best.lastToArrive.map((i) => letters[i]).join(" & ")} ${best.lastToArrive.length > 1 ? "arrive" : "arrives"} last. Allow ${walk} min on foot each way and ${buffer} min to change rides.</p></div>
    <div id="all" hidden>${ranked
      .map(
        (
          p,
          i,
        ) => `<button class="rank" data-stop="${p.station}" aria-pressed="${p === best}"><span>${i + 1}</span>
      <b>${names[p.station]}</b><span class="rank-times">${time(p.start)} – ${time(p.end)}</span>
      <strong>${duration(p.minutes)}</strong></button>`,
      )
      .join("")}
    ${ranked.length < names.length ? `<p class="footnote">${names.length - ranked.length} stops have no shared dinner window.</p>` : ""}</div>`;
  el("showAll").onclick = () => toggleView(true);
  el("showTrips").onclick = () => toggleView(false);
}

function toggleView(all: boolean) {
  el("rides").hidden = all;
  el("all").hidden = !all;
  el("showTrips").setAttribute("aria-pressed", String(!all));
  el("showAll").setAttribute("aria-pressed", String(all));
}

function resetChoice() {
  picked = -1;
  render();
}

el("guests").onchange = (event) => {
  const target = event.target as HTMLSelectElement;
  const g = guests[Number(target.dataset.person)]!;
  g[target.dataset.field as keyof Guest] = Number(target.value);
  resetChoice();
};
el("guests").onclick = (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
    "[data-remove]",
  );
  if (!button || guests.length <= 2) return;
  guests.splice(Number(button.dataset.remove), 1);
  controls();
  resetChoice();
  el("add").focus();
};
el("add").onclick = () => {
  if (guests.length >= letters.length) return;
  guests.push({
    home: stations.find((n) => !guests.some((p) => p.home === n))!,
    ready: 18 * 3600,
    deadline: 86400,
  });
  controls();
  resetChoice();
  el("guests")
    .querySelector<HTMLSelectElement>(".guest:last-child select")
    ?.focus();
};
el("reset").onclick = () => {
  guests = defaults();
  buffer = 8;
  walk = 4;
  safe = true;
  controls();
  resetChoice();
};
sel("walk").onchange = () => {
  walk = Number(sel("walk").value);
  resetChoice();
};
sel("buffer").onchange = () => {
  buffer = Number(sel("buffer").value);
  resetChoice();
};
el("protected").onclick = () => {
  safe = true;
  render();
};
el("plain").onclick = () => {
  safe = false;
  render();
};
el("about").onclick = () => (el("info") as HTMLDialogElement).showModal();
el("results").onclick = (event) => {
  const pick = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-stop]",
  );
  if (!pick) return;
  picked = Number(pick.dataset.stop);
  render();
  el("showTrips").focus({ preventScroll: true });
  el("results").scrollIntoView({ block: "nearest" });
};

const itinerary = (rides: Ride[]) =>
  rides
    .map(
      (r) =>
        `${r.line} ${names[r.from]} ${time(r.dep)} → ${names[r.to]} ${time(r.arr)}`,
    )
    .join(", then ") || "At this station";

el("copy").onclick = async () => {
  if (!active) return;
  const p = active;
  const text = [
    `Dinner near ${names[p.station]} · Fri 8 Jan 2027 · ${time(p.start)}–${time(p.end)}`,
    `Walk ${walk} min each way. Allow ${buffer} min for transfers. ${safe ? "One missed ride covered on the way home." : "No backup required."}`,
    ...p.outbound.map((r, i) =>
      [
        `${letters[i]} from ${names[guests[i]!.home]} · ${itinerary(p.inbound[i]!.legs)}`,
        "Home · " + itinerary(r.legs),
        ...r.backups.map(
          (b, j) => `If you miss the ${time(r.legs[j]!.dep)} · ${itinerary(b)}`,
        ),
      ].join("\n"),
    ),
    "Sample timetable only. Check HSL before travelling.",
    ...(location.protocol === "https:" || location.protocol === "http:"
      ? [address()]
      : []),
  ].join("\n\n");
  try {
    await navigator.clipboard.writeText(text);
    button("copy").textContent = "Copied!";
    setTimeout(() => {
      button("copy").textContent = "Copy plan";
    }, 2000);
  } catch {
    const input = el("manual").querySelector("textarea")!;
    input.value = text;
    (el("manual") as HTMLDialogElement).showModal();
    input.select();
  }
};
restore();
controls();
render();
