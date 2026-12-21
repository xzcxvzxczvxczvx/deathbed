"use client";

import { useEffect, useMemo, useRef, useState } from "react";

// All three mazes are gremlin-head silhouettes.
// Level 1: 25 × 13 — clean shape, no interior walls beyond eyes + mouth.
// Level 2: 25 × 13 — same shape, additional interior obstacles.
// Level 3: 31 × 17 — larger gremlin head, bigger eyes, longer mouth.
const LEVELS: string[][] = [
  [
    "#####..###########..#####",
    "####....#########....####",
    "###.....#########.....###",
    "###...................###",
    "##.....................##",
    "##.....###.....###.....##",
    "##.....###.....###.....##",
    "##.....................##",
    "##....G....###....G....##",
    "##.....................##",
    "###...................###",
    "#####......S........#####",
    "#########.......#########",
  ],
  [
    "#####..###########..#####",
    "####....#########....####",
    "###.....#########.....###",
    "###....#.........#....###",
    "##....###.......###....##",
    "##.....###.....###.....##",
    "##.....###.....###.....##",
    "##...####.......####...##",
    "##....G....###....G....##",
    "##....#####...#####....##",
    "###....#####.#####....###",
    "#####......S........#####",
    "#########.......#########",
  ],
  [
    "######..###############..######",
    "#####....#############....#####",
    "####......###########......####",
    "####.......................####",
    "###...#.................#...###",
    "##...........................##",
    "##......####.......####......##",
    "##......####.......####......##",
    "##......####.......####......##",
    "##.#.......................#.##",
    "##........G.........G........##",
    "##.........#########.........##",
    "##...........................##",
    "###.........................###",
    "####.......................####",
    "#######.......S.........#######",
    "############.......############",
  ],
];

type Cell = "#" | "." | " ";
type Dir = "up" | "down" | "left" | "right";
const DIRS: Record<Dir, [number, number]> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
};
const OPP: Record<Dir, Dir> = {
  up: "down", down: "up", left: "right", right: "left",
};
const GHOST_COLORS = ["#ff5f57", "#febc2e", "#a3e635"];

function parseMaze(maze: string[]) {
  const cols = maze[0].length;
  const rows = maze.length;
  const grid: Cell[][] = [];
  let ghostCount = 0;
  for (let y = 0; y < rows; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < cols; x++) {
      const c = maze[y][x];
      if (c === "#") row.push("#");
      else if (c === ".") row.push(".");
      else if (c === "G") {
        ghostCount++;
        row.push(" ");
      } else if (c === "S") row.push(" ");
      else row.push(" ");
    }
    grid.push(row);
  }
  return { grid, cols, rows, ghostCount: Math.max(2, ghostCount) };
}

// Pick N random non-wall positions, ensuring pacman isn't adjacent to any ghost.
function pickRandomSpawns(
  grid: Cell[][],
  ghostN: number,
): { pac: [number, number]; ghosts: [number, number][] } {
  const open: [number, number][] = [];
  for (let y = 0; y < grid.length; y++)
    for (let x = 0; x < grid[0].length; x++)
      if (grid[y][x] !== "#") open.push([x, y]);
  // shuffle
  for (let i = open.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [open[i], open[j]] = [open[j], open[i]];
  }
  const pac = open[0];
  const ghosts: [number, number][] = [];
  for (const pos of open.slice(1)) {
    if (ghosts.length >= ghostN) break;
    // keep ghosts at least 4 manhattan from pacman so the round isn't insta-loss
    const d = Math.abs(pos[0] - pac[0]) + Math.abs(pos[1] - pac[1]);
    if (d < 4) continue;
    ghosts.push(pos);
  }
  // fallback if maze too tight
  while (ghosts.length < ghostN) ghosts.push(open[ghosts.length + 1]);
  return { pac, ghosts };
}

type Ghost = { x: number; y: number; dir: Dir; color: string };

const buildGhosts = (starts: [number, number][]): Ghost[] =>
  starts.map((g, i) => ({
    x: g[0], y: g[1],
    dir: (["left", "right", "up", "down"] as Dir[])[i % 4],
    color: GHOST_COLORS[i % GHOST_COLORS.length],
  }));

const buildDots = (grid: Cell[][]): Set<string> => {
  const s = new Set<string>();
  for (let y = 0; y < grid.length; y++)
    for (let x = 0; x < grid[0].length; x++)
      if (grid[y][x] === ".") s.add(`${x},${y}`);
  return s;
};

export default function PacmanGame({ onClose }: { onClose: () => void }) {
  const [level, setLevel] = useState(0);
  const initial = useMemo(() => parseMaze(LEVELS[level]), [level]);
  const { cols, rows } = initial;

  const initialSpawns = useMemo(
    () => pickRandomSpawns(initial.grid, initial.ghostCount),
    [initial],
  );
  const pacRef = useRef({ x: initialSpawns.pac[0], y: initialSpawns.pac[1] });
  const dirRef = useRef<Dir>("right");
  const queuedRef = useRef<Dir | null>(null);
  const ghostsRef = useRef<Ghost[]>(buildGhosts(initialSpawns.ghosts));
  const dotsRef = useRef<Set<string>>(buildDots(initial.grid));
  const mazeRef = useRef<HTMLDivElement>(null);

  const [score, setScore] = useState(0);
  const [dotsLeft, setDotsLeft] = useState(dotsRef.current.size);
  const [state, setState] = useState<"playing" | "win" | "lose">("playing");

  // reset everything when level changes
  useEffect(() => {
    const spawns = pickRandomSpawns(initial.grid, initial.ghostCount);
    pacRef.current = { x: spawns.pac[0], y: spawns.pac[1] };
    dirRef.current = "right";
    queuedRef.current = null;
    ghostsRef.current = buildGhosts(spawns.ghosts);
    dotsRef.current = buildDots(initial.grid);
    setScore(0);
    setDotsLeft(dotsRef.current.size);
    setState("playing");
  }, [initial]);

  const isWall = (x: number, y: number) =>
    x < 0 || y < 0 || x >= cols || y >= rows || initial.grid[y][x] === "#";

  const renderMaze = () => {
    if (!mazeRef.current) return;
    const pac = pacRef.current;
    const ghosts = ghostsRef.current;
    const dots = dotsRef.current;
    let html = "";
    for (let y = 0; y < rows; y++) {
      html += '<div class="pg-row">';
      for (let x = 0; x < cols; x++) {
        if (x === pac.x && y === pac.y) {
          html += '<span class="pg-pac">@</span>';
          continue;
        }
        const g = ghosts.find((g) => g.x === x && g.y === y);
        if (g) {
          html += `<span class="pg-ghost" style="color:${g.color}">$</span>`;
          continue;
        }
        const cell = initial.grid[y][x];
        if (cell === "#") html += '<span class="pg-wall">#</span>';
        else if (dots.has(`${x},${y}`)) html += '<span class="pg-dot">·</span>';
        else html += "&nbsp;";
      }
      html += "</div>";
    }
    mazeRef.current.innerHTML = html;
  };

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "escape") { onClose(); return; }
      const map: Record<string, Dir> = {
        arrowup: "up", w: "up",
        arrowdown: "down", s: "down",
        arrowleft: "left", a: "left",
        arrowright: "right", d: "right",
      };
      if (map[k]) {
        queuedRef.current = map[k];
        const pac = pacRef.current;
        const [dx, dy] = DIRS[map[k]];
        if (!isWall(pac.x + dx, pac.y + dy)) {
          dirRef.current = map[k];
          queuedRef.current = null;
        }
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, initial]);

  // initial paint + repaint on level change
  useEffect(() => {
    renderMaze();
  }, [initial]);

  // touch: drag to steer (mobile)
  useEffect(() => {
    const el = mazeRef.current;
    if (!el) return;
    let anchor: { x: number; y: number } | null = null;
    const THRESHOLD = 18;

    const applyDir = (d: Dir) => {
      queuedRef.current = d;
      const pac = pacRef.current;
      const [dx, dy] = DIRS[d];
      if (!isWall(pac.x + dx, pac.y + dy)) {
        dirRef.current = d;
        queuedRef.current = null;
      }
    };

    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      anchor = { x: t.clientX, y: t.clientY };
    };
    const onMove = (e: TouchEvent) => {
      if (!anchor) return;
      const t = e.touches[0];
      if (!t) return;
      const dx = t.clientX - anchor.x;
      const dy = t.clientY - anchor.y;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      if (adx < THRESHOLD && ady < THRESHOLD) return;
      if (adx > ady) {
        applyDir(dx > 0 ? "right" : "left");
      } else {
        applyDir(dy > 0 ? "down" : "up");
      }
      anchor = { x: t.clientX, y: t.clientY };
      e.preventDefault();
    };
    const onEnd = () => { anchor = null; };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [initial]);

  // game loop — fresh interval on state or level change
  useEffect(() => {
    if (state !== "playing") return;
    let ghostStep = 0;

    const tick = () => {
      const pac = pacRef.current;
      ghostStep++;

      const q = queuedRef.current;
      if (q) {
        const [dx, dy] = DIRS[q];
        if (!isWall(pac.x + dx, pac.y + dy)) {
          dirRef.current = q;
          queuedRef.current = null;
        }
      }
      const [dx, dy] = DIRS[dirRef.current];
      if (!isWall(pac.x + dx, pac.y + dy)) {
        pac.x += dx;
        pac.y += dy;
      }

      const key = `${pac.x},${pac.y}`;
      if (dotsRef.current.has(key)) {
        dotsRef.current.delete(key);
        setScore((s) => s + 10);
        setDotsLeft(dotsRef.current.size);
        if (dotsRef.current.size === 0) {
          renderMaze();
          setState("win");
          return;
        }
      }

      // ghosts move every other tick
      if (ghostStep % 2 !== 0) {
        renderMaze();
        return;
      }
      const targetX = pac.x;
      const targetY = pac.y;
      const dirs = Object.keys(DIRS) as Dir[];
      ghostsRef.current = ghostsRef.current.map((g) => {
        const cands = dirs.filter((d) => {
          const [ddx, ddy] = DIRS[d];
          return !isWall(g.x + ddx, g.y + ddy);
        });
        const forward = cands.filter((d) => d !== OPP[g.dir]);
        let choice: Dir;
        if (Math.random() < 0.65 && forward.length) {
          choice = forward.reduce((best, d) => {
            const [bdx, bdy] = DIRS[best];
            const [cdx, cdy] = DIRS[d];
            const bdist = Math.abs(g.x + bdx - targetX) + Math.abs(g.y + bdy - targetY);
            const cdist = Math.abs(g.x + cdx - targetX) + Math.abs(g.y + cdy - targetY);
            return cdist < bdist ? d : best;
          }, forward[0]);
        } else {
          const pool = forward.length ? forward : cands;
          choice = pool[Math.floor(Math.random() * pool.length)];
        }
        const [ddx, ddy] = DIRS[choice];
        return { ...g, x: g.x + ddx, y: g.y + ddy, dir: choice };
      });

      if (ghostsRef.current.some((g) => g.x === pac.x && g.y === pac.y)) {
        renderMaze();
        setState("lose");
        return;
      }

      renderMaze();
    };

    const id = window.setInterval(tick, 110);
    return () => window.clearInterval(id);
  }, [state, initial]);

  const restart = () => {
    const spawns = pickRandomSpawns(initial.grid, initial.ghostCount);
    pacRef.current = { x: spawns.pac[0], y: spawns.pac[1] };
    dirRef.current = "right";
    queuedRef.current = null;
    ghostsRef.current = buildGhosts(spawns.ghosts);
    dotsRef.current = buildDots(initial.grid);
    setScore(0);
    setDotsLeft(dotsRef.current.size);
    setState("playing");
  };

  return (
    <div className="pg-bare">
      <div className="pg-levels">
        {LEVELS.map((_, i) => (
          <button
            key={i}
            className={`pg-level ${level === i ? "active" : ""}`}
            onClick={() => setLevel(i)}
          >
            level {i + 1}
          </button>
        ))}
      </div>
      <div className="pg-maze" ref={mazeRef} aria-hidden="true" />
      <div className="pg-status">
        <span className="pg-stat">score <b>{score}</b></span>
        <span className="pg-stat-sep">·</span>
        <span className="pg-stat">dots <b>{dotsLeft}</b></span>
        {state === "win" && (
          <>
            <span className="pg-stat-sep">·</span>
            <span className="pg-win">you won</span>{" "}
            <button className="pg-link" onClick={restart}>play again</button>
          </>
        )}
        {state === "lose" && (
          <>
            <span className="pg-stat-sep">·</span>
            <span className="pg-lose">a gremlin got you</span>{" "}
            <button className="pg-link" onClick={restart}>retry</button>
          </>
        )}
        <span className="pg-stat-sep">·</span>
        <button
          className="pg-link"
          onClick={() => {
            onClose();
            document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        >
          reset
        </button>
      </div>
    </div>
  );
}
