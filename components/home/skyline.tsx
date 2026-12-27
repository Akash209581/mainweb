/**
 * City skyline drawn as thin vertical bars on a 1440 x 778 field. Each building lists its
 * left edge, its right edge and its roof height (y, measured down from the top).
 * Add a city by adding an entry to CITIES; every other venue uses the neutral skyline.
 */
type Tone = "far" | "near" | "tall" | "venue";
type Building = [tone: Tone, from: number, to: number, roof: number | ((x: number) => number)];

const GROUND = 778;
const STEP = 6;

const LEFT: Building[] = [
  ["far", 7, 71, 720], ["far", 73, 83, 745], ["far", 85, 137, 696], ["far", 139, 197, 730],
  ["far", 199, 215, 757], ["far", 217, 263, 682], ["far", 265, 335, 712], ["far", 337, 347, 750],
  ["far", 349, 395, 674], ["far", 397, 407, 760], ["far", 409, 467, 706], ["far", 469, 479, 750],
  ["far", 481, 527, 660], ["far", 529, 533, 745], ["far", 535, 605, 694], ["far", 607, 617, 758],
  ["far", 619, 665, 628], ["far", 667, 671, 758]
];
/** The same low buildings repeated beyond the left edge, for screens wider than the drawing. */
const BEYOND: Building[] = [1, 2].flatMap((copy) =>
  LEFT.map(([tone, from, to, roof]): Building => [tone, from - copy * 672, to - copy * 672, roof])
);
const RIGHT: Building[] = [
  ["near", 1075, 1115, 606], ["far", 1117, 1151, 564], ["far", 1213, 1259, 538],
  ["far", 1261, 1265, 750], ["far", 1351, 1361, 608], ["far", 1363, 1386, 552], ["near", 1387, 1440, 628]
];
const VENUE: Building = ["venue", 1153, 1211, (x) => {
  const offset = Math.abs(x - 1182);
  return offset < 4 ? 406 : offset < 22 ? 460 : 474;
}];

/** Roof heights stepping down either side of a spire. */
const spire = (centre: number, steps: number[]) => (x: number) =>
  steps[Math.min(steps.length - 1, Math.round(Math.abs(x - centre) / STEP))];

interface City {
  buildings: Building[];
  /** An optional building with an opening through it. */
  ring?: { cx: number; cy: number; rx: number; ry: number; holeX: number; holeY: number };
}

const CITIES: Record<string, City> = {
  dubai: {
    buildings: [
      ["near", 673, 707, 686], ["far", 709, 725, 666], ["near", 727, 755, 650], ["near", 889, 935, 628],
      ["tall", 939, 1072, spire(1005, [142, 258, 310, 370, 370, 438, 510, 510, 582, 582, 658, 658])],
      ["near", 1269, 1343, (x) => 682 - 165 * Math.sin((((x - 1269) / 72) * Math.PI) / 2) ** 0.8],
      ["near", 1347, 1348, 448]
    ],
    ring: { cx: 822, cy: 704, rx: 66, ry: 74, holeX: 32, holeY: 41 }
  }
};
const NEUTRAL: City = {
  buildings: [
    ["near", 673, 725, 650], ["far", 727, 791, 596], ["near", 793, 845, 540], ["far", 847, 887, 612],
    ["near", 889, 935, 566],
    ["tall", 939, 1072, (x) => (x < 965 ? 420 : x < 1047 ? 300 : 372)],
    ["near", 1267, 1349, (x) => 470 + (x - 1267) * 1.2]
  ]
};

const TONES: Tone[] = ["far", "near", "tall", "venue"];

function draw({ buildings, ring }: City): Record<Tone, string> {
  const paths: Record<Tone, string> = { far: "", near: "", tall: "", venue: "" };
  for (const [tone, from, to, roof] of [...BEYOND, ...LEFT, ...buildings, ...RIGHT, VENUE])
    for (let x = from + 2; x <= to; x += STEP)
      paths[tone] += `M${x} ${Math.round(typeof roof === "number" ? roof : roof(x))}V${GROUND}`;
  if (ring)
    for (let x = ring.cx - ring.rx + 3; x < ring.cx + ring.rx; x += STEP) {
      const offset = x - ring.cx;
      const outer = ring.ry * Math.sqrt(1 - (offset / ring.rx) ** 2);
      const top = Math.round(ring.cy - outer);
      const bottom = Math.round(ring.cy + outer);
      if (Math.abs(offset) < ring.holeX) {
        const hole = ring.holeY * Math.sqrt(1 - (offset / ring.holeX) ** 2);
        paths.near += `M${x} ${top}V${Math.round(ring.cy - hole)}M${x} ${Math.round(ring.cy + hole)}V${bottom}`;
      } else paths.near += `M${x} ${top}V${bottom}`;
    }
  return paths;
}

const DRAWN = Object.fromEntries(Object.entries(CITIES).map(([city, spec]) => [city, draw(spec)]));
const DRAWN_NEUTRAL = draw(NEUTRAL);

/** Decorative skyline for the city named in `place`. */
export function Skyline({ place }: { place: string }) {
  const city = Object.keys(DRAWN).find((name) => place.toLowerCase().includes(name));
  const paths = city ? DRAWN[city] : DRAWN_NEUTRAL;
  return (
    <svg className="hero-skyline" viewBox="0 0 1440 778" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      {TONES.map((tone) => (
        <path key={tone} className={`hero-bars-${tone}`} d={paths[tone]} />
      ))}
      <text x="1184" y="388" textAnchor="middle">
        The venue
      </text>
    </svg>
  );
}
