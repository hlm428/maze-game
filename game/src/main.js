// Fog Lantern Maze — game state, movement, items, levels, scoring.
// Carry a lantern through a foggy maze: oil burns down, keys open locked
// doors, cracked walls break, thorns cost time, the green beacon is the way out.
import { LEVELS, OIL_PICKUP, SPIKE_PENALTY, CRACK_CHARGES, MOVE_MS } from "./config.js";
import { generateMaze, isWalkable, bfs, WALL } from "./maze.js";
import { draw, fmtTime } from "./render.js";
import { bindInput } from "./input.js";
import { sfx } from "./audio.js";
import { applyShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
let W = 0, H = 0;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();

class Game {
  constructor() {
    this.screen = "title";
    this.levelIndex = 0;
    this.score = 0;
    this.popups = [];
    this.toast = null;
    this.loadLevel(0, 20261212);
  }
  get level() { return LEVELS[this.levelIndex]; }
  loadLevel(index, seed) {
    this.levelIndex = index;
    this.maze = generateMaze(this.level, seed + index * 7919);
    this.player = { x: this.maze.start.x, y: this.maze.start.y, rx: this.maze.start.x, ry: this.maze.start.y, dir: [1, 0] };
    this.moveQueue = [];
    this.moving = null;
    this.elapsed = 0;
    this.moves = 0;
    this.oil = this.level.oil;
    this.keysHeld = 0;
    this.crackCharges = CRACK_CHARGES;
    this.explored = new Set();
    this.trail = new Set();
    this.popups = [];
    this.reveal();
    this.say(`Level ${index + 1}, ${this.level.name}. Find the key, reach the green exit beacon before the oil runs out.`);
  }
  fogRadius() {
    const frac = Math.max(0, Math.min(1, this.oil / this.level.oil));
    return 2.1 + (this.level.fog - 2.1) * Math.sqrt(frac);
  }
  exploredPct() {
    let floors = 0, seen = 0;
    for (let y = 0; y < this.maze.rows; y++) for (let x = 0; x < this.maze.cols; x++) {
      if (this.maze.grid[y][x] !== WALL) { floors++; if (this.explored.has(x + "," + y)) seen++; }
    }
    return floors ? Math.round(100 * seen / floors) : 0;
  }
  reveal() {
    const r = Math.ceil(this.fogRadius()) + 1;
    for (let y = this.player.y - r; y <= this.player.y + r; y++)
      for (let x = this.player.x - r; x <= this.player.x + r; x++) {
        if (x < 0 || y < 0 || x >= this.maze.cols || y >= this.maze.rows) continue;
        if (Math.hypot(x - this.player.x, y - this.player.y) <= this.fogRadius() * 0.66)
          this.explored.add(x + "," + y);
      }
    this.trail.add(this.player.x + "," + this.player.y);
  }
  say(text) { statusEl.textContent = text; }
  showToast(text) { this.toast = { text, until: performance.now() + 2600 }; }
  popup(x, y, text, color) { this.popups.push({ x, y, text, color, at: performance.now() }); }

  confirm() {
    if (this.screen === "title") { this.screen = "playing"; this.showToast("Find the 🗝 key, then reach the ★ EXIT beacon!"); }
    else if (this.screen === "won") {
      if (this.levelIndex < LEVELS.length - 1) { this.loadLevel(this.levelIndex + 1, 20261212); this.screen = "playing"; }
      else { this.score = 0; this.loadLevel(0, 20261212 + Math.floor(Math.random() * 9999)); this.screen = "playing"; }
    } else if (this.screen === "lost") { this.loadLevel(this.levelIndex, 20261212); this.screen = "playing"; }
    else if (this.screen === "map") this.screen = "playing";
  }
  toggleMap() {
    if (this.screen === "playing") this.screen = "map";
    else if (this.screen === "map") this.screen = "playing";
  }
  togglePause() {
    if (this.screen === "playing") this.screen = "paused";
    else if (this.screen === "paused") this.screen = "playing";
  }
  restartLevel() {
    if (this.screen === "title") return;
    this.loadLevel(this.levelIndex, 20261212);
    this.screen = "playing";
    this.showToast("Level restarted — fresh oil, same maze.");
  }
  intentMove(dx, dy) {
    if (this.screen === "title" || this.screen === "won" || this.screen === "lost") { this.confirm(); return; }
    if (this.screen !== "playing") return;
    this.player.dir = [dx, dy];
    if (this.moveQueue.length < 3) this.moveQueue.push([dx, dy]);
  }
  intentBreak() {
    if (this.screen !== "playing") return;
    const [dx, dy] = this.player.dir;
    const tx = this.player.x + dx, ty = this.player.y + dy;
    const crack = this.maze.cracks.find(c => c.x === tx && c.y === ty && !c.broken);
    if (!crack) { this.showToast("Face a brown cracked wall, then SPACE to break it."); return; }
    if (this.crackCharges <= 0) { this.showToast("No break charges left this level!"); sfx.bump(); return; }
    crack.broken = true;
    this.crackCharges--;
    this.maze.grid[ty][tx] = 0;
    this.explored.add(tx + "," + ty);
    sfx.crack();
    this.popup(tx, ty, "CRACKED OPEN!", "#ffc84d");
    this.showToast(`Wall broken! ${this.crackCharges} break charges left.`);
  }
  clickAt(clientX, clientY) {
    if (this.screen !== "playing") { this.confirm(); return; }
    const L = this.layout;
    if (!L) return;
    const gx = Math.floor((clientX - L.ox) / L.cell), gy = Math.floor((clientY - L.oy) / L.cell);
    if (gx < 0 || gy < 0 || gx >= this.maze.cols || gy >= this.maze.rows) return;
    // Walk toward the clicked corridor along the shortest known path.
    const grid = this.maze.grid.map(row => [...row]);
    for (const d of this.maze.doors) if (!d.open && this.keysHeld === 0) grid[d.y][d.x] = WALL;
    const dist = bfs(grid, this.maze.cols, this.maze.rows, { x: gx, y: gy });
    if (dist[this.player.y][this.player.x] < 0) { this.showToast("No path there yet — explore more of the map."); return; }
    this.autoPath = [];
    let { x, y } = this.player;
    while (!(x === gx && y === gy)) {
      const step = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => ({ dx, dy, d: dist[y + dy]?.[x + dx] }))
        .filter(s => s.d !== undefined && s.d >= 0 && s.d < dist[y][x])
        .sort((a, b) => a.d - b.d)[0];
      if (!step) break;
      this.autoPath.push([step.dx, step.dy]);
      x += step.dx; y += step.dy;
      if (this.autoPath.length > 80) break;
    }
  }
  tryStep(dx, dy) {
    const nx = this.player.x + dx, ny = this.player.y + dy;
    const door = this.maze.doors.find(d => d.x === nx && d.y === ny && !d.open);
    if (door) {
      if (this.keysHeld > 0) {
        door.open = true; this.keysHeld--;
        sfx.door();
        this.popup(nx, ny, "DOOR OPEN!", "#ffe066");
        this.showToast("🗝 Key used — locked door open!");
      } else {
        sfx.bump();
        this.showToast("🔒 Locked! Find a gold key in a dead end first.");
        return false;
      }
    }
    if (!isWalkable(this.maze, nx, ny, true)) { sfx.bump(); return false; }
    this.moving = { fromX: this.player.x, fromY: this.player.y, toX: nx, toY: ny, t: 0 };
    this.player.x = nx; this.player.y = ny;
    this.moves++;
    sfx.step();
    return true;
  }
  onArrive() {
    const { x, y } = this.player;
    this.reveal();
    const key = this.maze.keys.find(k => !k.got && k.x === x && k.y === y);
    if (key) {
      key.got = true; this.keysHeld++;
      sfx.key(); this.popup(x, y, "+ KEY 🗝", "#ffe066");
      this.showToast("🗝 Key found! Take it to a locked door.");
    }
    const oil = this.maze.oils.find(o => !o.got && o.x === x && o.y === y);
    if (oil) {
      oil.got = true; this.oil += OIL_PICKUP;
      sfx.oil(); this.popup(x, y, `+${OIL_PICKUP}s OIL`, "#ffb347");
      this.showToast(`🛢 Oil flask! +${OIL_PICKUP} seconds of light.`);
    }
    if (this.maze.spikes.some(s => s.x === x && s.y === y)) {
      this.oil -= SPIKE_PENALTY;
      sfx.spike(); this.popup(x, y, `THORNS −${SPIKE_PENALTY}s`, "#ff6b7a");
      this.showToast(`🌵 Thorns! −${SPIKE_PENALTY} seconds of oil.`);
    }
    if (x === this.maze.exit.x && y === this.maze.exit.y) this.winLevel();
  }
  winLevel() {
    const bonus = Math.round(this.oil) * 10 + this.exploredPct() * 2;
    this.score += 500 + bonus;
    this.screen = "won";
    sfx.win();
    this.say(`Beacon reached in ${fmtTime(this.elapsed)}, ${this.moves} moves. Score ${this.score}.`);
  }
  update(dt) {
    if (this.screen !== "playing") return;
    this.elapsed += dt;
    this.oil -= dt;
    if (this.oil <= 0) {
      this.oil = 0; this.screen = "lost"; sfx.lose();
      this.say("The lantern died. Press Enter to retry the level.");
      return;
    }
    if (this.moving) {
      this.moving.t += (dt * 1000) / MOVE_MS;
      const t = Math.min(1, this.moving.t);
      const ease = t * t * (3 - 2 * t);
      this.player.rx = this.moving.fromX + (this.moving.toX - this.moving.fromX) * ease;
      this.player.ry = this.moving.fromY + (this.moving.toY - this.moving.fromY) * ease;
      if (t >= 1) { this.moving = null; this.player.rx = this.player.x; this.player.ry = this.player.y; this.onArrive(); }
      return;
    }
    const next = this.moveQueue.shift() || (this.autoPath && this.autoPath.shift());
    if (next) {
      this.player.dir = next;
      if (!this.tryStep(next[0], next[1])) this.autoPath = [];
    }
    this.reveal();
  }
}

const game = new Game();
window.__game = game;
bindInput(canvas, game);
applyShot(game);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  draw(ctx, W, H, game, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
