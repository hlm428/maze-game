// Maze generation: recursive backtracker + loop knockouts, then placement of
// the exit (farthest cell), locked doors on the solution path, keys in dead
// ends, oil flasks, thorn traps and cracked (breakable) walls.
import { mulberry32, shuffle } from "./random.js";

export const WALL = 1, FLOOR = 0;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function generateMaze(level, seed) {
  const { cols, rows } = level;
  const rng = mulberry32(seed);
  const grid = Array.from({ length: rows }, () => Array(cols).fill(WALL));
  // Carve with a recursive backtracker over odd cells.
  const stack = [[1, 1]];
  grid[1][1] = FLOOR;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = DIRS.map(([dx, dy]) => [x + dx * 2, y + dy * 2, x + dx, y + dy])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === WALL);
    if (!opts.length) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = opts[Math.floor(rng() * opts.length)];
    grid[wy][wx] = FLOOR; grid[ny][nx] = FLOOR;
    stack.push([nx, ny]);
  }
  // Knock out a few walls to make loops: wrong turns cost oil, not the run.
  let loops = level.loops;
  while (loops > 0) {
    const x = 1 + Math.floor(rng() * (cols - 2)), y = 1 + Math.floor(rng() * (rows - 2));
    if (grid[y][x] !== WALL) continue;
    const horiz = grid[y][x - 1] === FLOOR && grid[y][x + 1] === FLOOR;
    const vert = grid[y - 1][x] === FLOOR && grid[y + 1][x] === FLOOR;
    if (horiz !== vert) { grid[y][x] = FLOOR; loops--; }
  }
  const start = { x: 1, y: 1 };
  const dist = bfs(grid, cols, rows, start);
  // Exit: the reachable floor cell farthest from the start.
  let exit = start, best = -1;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
    if (grid[y][x] === FLOOR && dist[y][x] > best) { best = dist[y][x]; exit = { x, y }; }
  const solution = pathTo(dist, exit);
  const onSolution = new Set(solution.map(p => p.x + "," + p.y));
  const deadEnds = [], floors = [];
  for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) {
    if (grid[y][x] !== FLOOR) continue;
    floors.push({ x, y });
    const n = DIRS.filter(([dx, dy]) => grid[y + dy][x + dx] === FLOOR).length;
    if (n === 1 && !(x === start.x && y === start.y) && !(x === exit.x && y === exit.y)) deadEnds.push({ x, y });
  }
  shuffle(rng, deadEnds); shuffle(rng, floors);
  const taken = new Set([start.x + "," + start.y, exit.x + "," + exit.y]);
  const claim = (p) => { taken.add(p.x + "," + p.y); return p; };
  // Locked doors sit ON the solution path, so a key is never optional.
  const doors = [];
  for (let i = 0; i < level.keys; i++) {
    const at = solution[Math.floor(solution.length * (0.45 + 0.4 * (i / Math.max(1, level.keys))))];
    if (at && !taken.has(at.x + "," + at.y)) doors.push(claim({ ...at, open: false }));
  }
  // Keys hide in dead ends off the solution path: detours are the price.
  const keys = [];
  for (const p of deadEnds) {
    if (keys.length >= level.keys) break;
    if (!onSolution.has(p.x + "," + p.y) && !taken.has(p.x + "," + p.y)) keys.push(claim({ ...p, got: false }));
  }
  for (const p of floors) { if (keys.length >= level.keys) break; if (!taken.has(p.x + "," + p.y)) keys.push(claim({ ...p, got: false })); }
  const oils = [];
  for (const p of [...deadEnds, ...floors]) {
    if (oils.length >= 4) break;
    if (!taken.has(p.x + "," + p.y) && dist[p.y][p.x] > 6) oils.push(claim({ ...p, got: false }));
  }
  const spikes = [];
  for (const p of floors) {
    if (spikes.length >= level.spikes) break;
    if (!taken.has(p.x + "," + p.y) && !onSolution.has(p.x + "," + p.y) && dist[p.y][p.x] > 5)
      spikes.push(claim({ ...p }));
  }
  // Cracked walls: interior walls between two floors, breakable with charges.
  const cracks = [];
  const wallCells = [];
  for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) {
    if (grid[y][x] !== WALL) continue;
    const horiz = grid[y][x - 1] === FLOOR && grid[y][x + 1] === FLOOR;
    const vert = grid[y - 1][x] === FLOOR && grid[y + 1][x] === FLOOR;
    if (horiz || vert) wallCells.push({ x, y });
  }
  shuffle(rng, wallCells);
  for (const p of wallCells) { if (cracks.length >= level.cracks) break; cracks.push({ ...p, broken: false }); }
  return { grid, cols, rows, start, exit, solution, doors, keys, oils, spikes, cracks, seed };
}

export function bfs(grid, cols, rows, from) {
  const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const q = [[from.x, from.y]]; dist[from.y][from.x] = 0;
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (grid[ny][nx] === WALL || dist[ny][nx] !== -1) continue;
      dist[ny][nx] = dist[y][x] + 1; q.push([nx, ny]);
    }
  }
  return dist;
}
function pathTo(dist, target) {
  const path = [{ ...target }];
  let { x, y } = target;
  while (dist[y][x] > 0) {
    const step = DIRS.map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
      .find(p => dist[p.y] && dist[p.y][p.x] === dist[y][x] - 1);
    if (!step) break;
    path.push(step); x = step.x; y = step.y;
  }
  return path.reverse();
}
export function isWalkable(maze, x, y, doorsOpen) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return false;
  if (maze.grid[y][x] === WALL) {
    const crack = maze.cracks.find(c => c.x === x && c.y === y);
    return !!(crack && crack.broken);
  }
  const door = maze.doors.find(d => d.x === x && d.y === y);
  if (door && !door.open && !doorsOpen) return false;
  return true;
}
