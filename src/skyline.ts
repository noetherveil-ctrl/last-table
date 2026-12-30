/** A small print of the central station, drawn on a 420 × 240 grid. */
export function skyline() {
  const buildings = [
    [0, 28, 19],
    [31, 53, 36],
    [89, 28, 27],
    [123, 41, 59],
    [166, 26, 46],
    [195, 28, 78],
    [227, 48, 32],
    [281, 37, 28],
    [343, 56, 58],
    [405, 25, 40],
  ] as const;
  const city = buildings
    .map(([x, w, h]) => {
      const lights = Array.from(
        { length: Math.floor(w / 9) },
        (_, i) =>
          `<path d="M${x + 5 + i * 9} ${170 - h}v${h - 6}" stroke="#8eafb1" opacity=".45" stroke-width="3" stroke-dasharray="4 6"/>`,
      ).join("");
      return `<rect x="${x}" y="${162 - h}" width="${w}" height="${h + 14}" fill="#325269"/>${lights}`;
    })
    .join("");
  const stars = Array.from(
    { length: 30 },
    (_, i) =>
      `<circle cx="${((i * 71 + 15) % 392) + 10}" cy="${(i * i * 31 + 13) % 92}" r="${i % 5 === 1 ? 1.5 : 0.85}" fill="#ffebbc" opacity=".7"/>`,
  ).join("");
  const windows = Array.from(
    { length: 10 },
    (_, i) =>
      `<rect x="${68 + i * 32}" y="182" rx="2" width="23" height="11" fill="${i % 4 === 2 ? "#c8905b" : "#ffe8ad"}"/>`,
  ).join("");
  return `<svg class="sky" viewBox="0 0 420 240" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="night" x2="0" y2="1"><stop stop-color="#17324d"/><stop offset=".76" stop-color="#4f7383"/><stop offset="1" stop-color="#f5b979"/></linearGradient>
      <linearGradient id="fade"><stop stop-color="#162e46"/><stop offset="1" stop-color="#162e46" stop-opacity="0"/></linearGradient>
    </defs>
    <rect width="420" height="240" fill="url(#night)"/>${stars}
    <circle cx="162" cy="66" r="28" fill="#ffdd97"/>
    <path d="M83 69h82M121 74h81M317 95h75M54 111h87" stroke="#b3d4cf" stroke-linecap="round" stroke-width="3" opacity=".45"/>
    <path d="M30 162l50-37 17 8 54-24 49 24 83-21 53 21 55-24 34 10v70H30" fill="#45647a"/>
    ${city}
    <path d="M276 172V57l4-6h4V38l9-14 10 14v13h5l3 6v115" fill="#0e2338"/>
    <path d="M279 58h28v104h-28z" fill="#df8c59"/>
    <path d="M282 51v-9l11-17 11 17v9z" fill="#82b0a6"/>
    <path d="M293 11v15m-18 31h37m-34 33h31" stroke="#0e2338" stroke-width="2"/>
    <circle cx="293" cy="74" r="10.3" fill="#ffe5aa" stroke="#142d46" stroke-width="2"/>
    <path d="M293 67v7l-4 3M285 96v46m8-46v46m8-46v46" stroke="#142d46" stroke-width="2.5"/>
    <path d="M171 173v-27h40v-4a25 25 0 0 1 50 0v4h69v27" fill="#b3664d"/>
    <path d="M217 171v-26a19 19 0 1 1 38 0v26" fill="#ffdc99" stroke="#0f2539" stroke-width="3"/>
    <path d="M236 126v45m-11-40v40m22-40v40m-30-25h38m-38 11h38M178 152h28m61 0h56" stroke="#25354a" stroke-width="2"/>
    <path d="M0 167h420v73H0" fill="#11283e"/>
    <path d="M66 174h354v30H35l12-19q6-11 19-11" fill="#f16b40"/>
    <path d="M63 180l-9 14H41l9-14zM166 175v28m136-28v28" stroke="#11283e" stroke-width="4" fill="#12283d"/>
    ${windows}
    <path d="M32 209h388M64 215h356" stroke="#60818b" stroke-width="2"/>
    <path d="M84 226h133m85-1h118m-148 8h67" stroke="#426373" stroke-width="3"/>
    <rect width="168" height="240" fill="url(#fade)"/>
  </svg>`;
}
