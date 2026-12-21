// Build an arched DEATHBED ASCII wordmark.
// Each letter is 6 chars wide. Letters are shifted vertically per `offsets`.
// Outer Ds are 7 rows tall (1 extra middle row) for subtle elongation.

const D6 = [
  "█████ ",
  "█    █",
  "█    █",
  "█    █",
  "█    █",
  "█████ ",
];
const D7 = [
  "█████ ",
  "█    █",
  "█    █",
  "█    █",
  "█    █",
  "█    █",
  "█████ ",
];
const E = [
  "██████",
  "█     ",
  "█████ ",
  "█     ",
  "█     ",
  "██████",
];
const A = [
  " ████ ",
  "█    █",
  "█    █",
  "██████",
  "█    █",
  "█    █",
];
const T = [
  "██████",
  "  ██  ",
  "  ██  ",
  "  ██  ",
  "  ██  ",
  "  ██  ",
];
const H = [
  "█    █",
  "█    █",
  "██████",
  "█    █",
  "█    █",
  "█    █",
];
const B = [
  "█████ ",
  "█    █",
  "█████ ",
  "█    █",
  "█    █",
  "█████ ",
];

// letter, vertical offset (top row in canvas)
const layout = [
  { g: D7, off: 2 },
  { g: E,  off: 1 },
  { g: A,  off: 0 },
  { g: T,  off: 0 },
  { g: H,  off: 0 },
  { g: B,  off: 0 },
  { g: E,  off: 1 },
  { g: D7, off: 2 },
];

const W = 6;
const blank = " ".repeat(W);
const canvasH = Math.max(...layout.map(l => l.off + l.g.length));

const lines = [];
for (let r = 0; r < canvasH; r++) {
  const cells = layout.map(({ g, off }) => {
    const i = r - off;
    return i >= 0 && i < g.length ? g[i] : blank;
  });
  lines.push(cells.join(" "));
}

console.log(lines.join("\n"));
