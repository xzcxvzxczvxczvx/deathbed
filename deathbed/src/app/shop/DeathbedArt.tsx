// Same letter glyphs and arch offsets as the hero DEATHBED banner —
// rendered small to fit inside a product card image slot.
const D_LONG = [
  "█████ ", "█    █", "█    █", "█    █", "█    █",
  "█    █", "█    █", "█    █", "█    █", "█████ ",
];
const E = ["██████", "█     ", "█████ ", "█     ", "█     ", "██████"];
const A = [" ████ ", "█    █", "█    █", "██████", "█    █", "█    █"];
const T = ["██████", "  ██  ", "  ██  ", "  ██  ", "  ██  ", "  ██  "];
const H = ["█    █", "█    █", "██████", "█    █", "█    █", "█    █"];
const B = ["█████ ", "█    █", "█████ ", "█    █", "█    █", "█████ "];

const LETTERS: { glyph: string[]; offY: string }[] = [
  { glyph: D_LONG, offY: "2.2em" },
  { glyph: E, offY: "1.2em" },
  { glyph: A, offY: "0.4em" },
  { glyph: T, offY: "0" },
  { glyph: H, offY: "0" },
  { glyph: B, offY: "0.4em" },
  { glyph: E, offY: "1.2em" },
  { glyph: D_LONG, offY: "2.2em" },
];

export default function DeathbedArt({ className = "" }: { className?: string }) {
  return (
    <div className={`tui-arch-row deathbed-art-card ${className}`}>
      {LETTERS.map((l, i) => (
        <pre
          key={i}
          className="tui-banner tui-banner-glyph tui-arch-letter"
          style={{ transform: `translateY(${l.offY})` }}
        >
          {l.glyph.join("\n")}
        </pre>
      ))}
    </div>
  );
}
