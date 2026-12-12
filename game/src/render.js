// Canvas rendering: fog-of-war maze, lantern glow, exit beacon, HUD bar,
// minimap that fills as you explore, overlays (title / map / win / lose).
import { COLORS } from "./config.js";
import { WALL } from "./maze.js";

export function layout(w, h, maze) {
  const phone = w < 620;
  const hudH = phone ? 92 : 76;
  const sideW = phone ? 0 : 252;
  const availW = w - sideW - 24, availH = h - hudH - 24;
  const cell = Math.max(10, Math.floor(Math.min(availW / maze.cols, availH / maze.rows)));
  const mw = cell * maze.cols, mh = cell * maze.rows;
  return { phone, hudH, sideW, cell, ox: Math.floor((availW - mw) / 2) + 12, oy: hudH + Math.floor((availH - mh) / 2) + 8, mw, mh };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
export { fmtTime };

export function draw(ctx, w, h, g, now) {
  const L = layout(w, h, g.maze);
  g.layout = L;
  ctx.fillStyle = COLORS.bg; ctx.fillRect(0, 0, w, h);
  drawMaze(ctx, g, L, now);
  drawHud(ctx, w, g, L);
  if (!L.phone) drawSide(ctx, w, h, g, L, now);
  else drawPhoneBar(ctx, w, h, g, L);
  if (g.screen === "title") drawTitle(ctx, w, h, g);
  if (g.screen === "map") drawFullMap(ctx, w, h, g, now);
  if (g.screen === "won") drawEnd(ctx, w, h, g, true);
  if (g.screen === "lost") drawEnd(ctx, w, h, g, false);
  if (g.screen === "paused") overlay(ctx, w, h, "PAUSED", "P or Esc to resume · R restart level");
  if (g.toast && now < g.toast.until) drawToast(ctx, w, h, g.toast.text);
}

function drawMaze(ctx, g, L, now) {
  const { maze } = g, { cell, ox, oy } = L;
  const px = g.player.rx, py = g.player.ry;
  const fogR = g.fogRadius();
  // Panel behind maze
  ctx.fillStyle = "#0d1326"; rr(ctx, ox - 8, oy - 8, L.mw + 16, L.mh + 16, 14); ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const cx = ox + x * cell, cy = oy + y * cell;
    const d = Math.hypot(x - px, y - py);
    const seen = g.explored.has(x + "," + y);
    const lit = d <= fogR;
    if (!seen && !lit) { ctx.fillStyle = "#070b16"; ctx.fillRect(cx, cy, cell, cell); continue; }
    const dim = lit ? 1 : 0.62;
    ctx.globalAlpha = dim;
    if (maze.grid[y][x] === WALL) {
      const crack = maze.cracks.find(c => c.x === x && c.y === y && !c.broken);
      ctx.fillStyle = crack ? "#6b5636" : COLORS.wall;
      ctx.fillRect(cx, cy, cell, cell);
      ctx.fillStyle = crack ? "#8a7148" : COLORS.wallTop;
      ctx.fillRect(cx, cy, cell, Math.max(3, cell * 0.22));
      if (crack) {
        ctx.strokeStyle = "#2e2110"; ctx.lineWidth = Math.max(1.5, cell * 0.07);
        ctx.beginPath();
        ctx.moveTo(cx + cell * 0.25, cy + cell * 0.15); ctx.lineTo(cx + cell * 0.55, cy + cell * 0.5);
        ctx.lineTo(cx + cell * 0.35, cy + cell * 0.85);
        ctx.moveTo(cx + cell * 0.55, cy + cell * 0.5); ctx.lineTo(cx + cell * 0.8, cy + cell * 0.7);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = (x + y) % 2 ? COLORS.floor : COLORS.floorAlt;
      ctx.fillRect(cx, cy, cell, cell);
      if (seen && !lit) { ctx.fillStyle = "rgba(90,120,200,0.12)"; ctx.fillRect(cx, cy, cell, cell); }
    }
    ctx.globalAlpha = 1;
  }
  // Trail of visited cells
  ctx.fillStyle = "rgba(255,200,77,0.20)";
  for (const key of g.trail) {
    const [x, y] = key.split(",").map(Number);
    ctx.beginPath(); ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, cell * 0.13, 0, 7); ctx.fill();
  }
  // Items (only where explored or lit)
  const visible = (x, y) => g.explored.has(x + "," + y) || Math.hypot(x - px, y - py) <= fogR;
  for (const s of maze.spikes) if (visible(s.x, s.y)) drawSpikes(ctx, ox + s.x * cell, oy + s.y * cell, cell);
  for (const o of maze.oils) if (!o.got && visible(o.x, o.y)) drawFlask(ctx, ox + (o.x + 0.5) * cell, oy + (o.y + 0.5) * cell, cell, now);
  for (const k of maze.keys) if (!k.got && visible(k.x, k.y)) drawKey(ctx, ox + (k.x + 0.5) * cell, oy + (k.y + 0.5) * cell, cell, now);
  for (const d of maze.doors) if (visible(d.x, d.y)) drawDoor(ctx, ox + d.x * cell, oy + d.y * cell, cell, d.open);
  drawBeacon(ctx, g, L, now);
  // Lantern glow
  const gx = ox + (px + 0.5) * cell, gy = oy + (py + 0.5) * cell;
  const grad = ctx.createRadialGradient(gx, gy, cell * 0.4, gx, gy, fogR * cell);
  grad.addColorStop(0, "rgba(255,190,80,0.34)");
  grad.addColorStop(0.55, "rgba(255,160,60,0.13)");
  grad.addColorStop(1, "rgba(255,150,50,0)");
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(gx, gy, fogR * cell, 0, 7); ctx.fill();
  drawPlayer(ctx, gx, gy, cell, g, now);
  // Floating score popups
  ctx.font = `bold ${Math.max(13, cell * 0.62)}px system-ui,sans-serif`;
  ctx.textAlign = "center";
  for (const p of g.popups) {
    const t = (now - p.at) / 1100;
    if (t > 1) continue;
    ctx.globalAlpha = 1 - t;
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, ox + (p.x + 0.5) * cell, oy + (p.y + 0.2 - t * 0.7) * cell);
    ctx.globalAlpha = 1;
  }
}

function drawBeacon(ctx, g, L, now) {
  const { maze } = g, { cell, ox, oy } = L;
  const ex = ox + (maze.exit.x + 0.5) * cell, ey = oy + (maze.exit.y + 0.5) * cell;
  const pulse = 0.75 + 0.25 * Math.sin(now / 280);
  // Light pillar: the way out is findable through fog, by design.
  const grad = ctx.createLinearGradient(ex, ey - cell * 3.2, ex, ey);
  grad.addColorStop(0, "rgba(125,255,206,0)");
  grad.addColorStop(1, `rgba(125,255,206,${0.5 * pulse})`);
  ctx.fillStyle = grad;
  ctx.fillRect(ex - cell * 0.32, ey - cell * 3.2, cell * 0.64, cell * 3.2);
  const halo = ctx.createRadialGradient(ex, ey, 2, ex, ey, cell * 1.7 * pulse);
  halo.addColorStop(0, "rgba(125,255,206,0.85)");
  halo.addColorStop(1, "rgba(125,255,206,0)");
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(ex, ey, cell * 1.7 * pulse, 0, 7); ctx.fill();
  // Arch + star
  ctx.strokeStyle = COLORS.beacon; ctx.lineWidth = Math.max(2.5, cell * 0.13);
  ctx.beginPath();
  ctx.moveTo(ex - cell * 0.34, ey + cell * 0.42);
  ctx.lineTo(ex - cell * 0.34, ey - cell * 0.1);
  ctx.arc(ex, ey - cell * 0.1, cell * 0.34, Math.PI, 0);
  ctx.lineTo(ex + cell * 0.34, ey + cell * 0.42);
  ctx.stroke();
  ctx.fillStyle = "#eafff4";
  star(ctx, ex, ey - cell * 0.08, cell * 0.3 * pulse, cell * 0.13);
  ctx.font = `bold ${Math.max(11, cell * 0.5)}px system-ui,sans-serif`;
  ctx.textAlign = "center"; ctx.fillStyle = COLORS.beacon;
  ctx.fillText("EXIT", ex, ey + cell * 0.78);
}
function star(ctx, x, y, r, inner) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? inner : r, a = -Math.PI / 2 + i * Math.PI / 5;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}
function drawPlayer(ctx, x, y, cell, g, now) {
  const bob = Math.sin(now / 160) * cell * 0.04;
  // cloak
  ctx.fillStyle = "#ff8a5c";
  ctx.beginPath();
  ctx.moveTo(x, y - cell * 0.42 + bob);
  ctx.quadraticCurveTo(x + cell * 0.36, y + cell * 0.1, x + cell * 0.3, y + cell * 0.44);
  ctx.lineTo(x - cell * 0.3, y + cell * 0.44);
  ctx.quadraticCurveTo(x - cell * 0.36, y + cell * 0.1, x, y - cell * 0.42 + bob);
  ctx.fill();
  // hood + face
  ctx.fillStyle = "#ffd9b0";
  ctx.beginPath(); ctx.arc(x, y - cell * 0.18 + bob, cell * 0.2, 0, 7); ctx.fill();
  ctx.strokeStyle = "#c75b39"; ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.beginPath(); ctx.arc(x, y - cell * 0.18 + bob, cell * 0.24, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  // lantern in hand
  const lx = x + cell * 0.42, ly = y + cell * 0.12 + bob;
  ctx.fillStyle = "#ffe9a8";
  rr(ctx, lx - cell * 0.13, ly - cell * 0.17, cell * 0.26, cell * 0.34, 3); ctx.fill();
  ctx.strokeStyle = "#8a5a1d"; ctx.lineWidth = Math.max(1.5, cell * 0.06); ctx.stroke();
  ctx.fillStyle = "#ff9d2e";
  ctx.beginPath(); ctx.arc(lx, ly, cell * 0.08 * (1 + 0.2 * Math.sin(now / 90)), 0, 7); ctx.fill();
}
function drawKey(ctx, x, y, cell, now) {
  const bob = Math.sin(now / 300 + x) * cell * 0.06;
  ctx.save(); ctx.translate(x, y + bob); ctx.rotate(-0.6);
  ctx.strokeStyle = COLORS.key; ctx.lineWidth = Math.max(2.5, cell * 0.13);
  ctx.beginPath(); ctx.arc(-cell * 0.18, 0, cell * 0.17, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-cell * 0.02, 0); ctx.lineTo(cell * 0.34, 0);
  ctx.moveTo(cell * 0.2, 0); ctx.lineTo(cell * 0.2, cell * 0.16);
  ctx.moveTo(cell * 0.34, 0); ctx.lineTo(cell * 0.34, cell * 0.2); ctx.stroke();
  ctx.restore();
}
function drawFlask(ctx, x, y, cell, now) {
  const bob = Math.sin(now / 340 + y) * cell * 0.05;
  ctx.fillStyle = COLORS.oil;
  rr(ctx, x - cell * 0.16, y - cell * 0.05 + bob, cell * 0.32, cell * 0.38, cell * 0.1); ctx.fill();
  ctx.fillStyle = "#c96a12";
  ctx.fillRect(x - cell * 0.08, y - cell * 0.24 + bob, cell * 0.16, cell * 0.2);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillRect(x - cell * 0.09, y + cell * 0.02 + bob, cell * 0.07, cell * 0.22);
}
function drawDoor(ctx, x, y, cell, open) {
  ctx.fillStyle = open ? "rgba(122,74,33,0.35)" : "#7a4a21";
  ctx.fillRect(x + cell * 0.08, y + cell * 0.04, cell * 0.84, cell * 0.92);
  ctx.strokeStyle = "#4c2c10"; ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.strokeRect(x + cell * 0.08, y + cell * 0.04, cell * 0.84, cell * 0.92);
  ctx.beginPath();
  ctx.moveTo(x + cell * 0.36, y + cell * 0.04); ctx.lineTo(x + cell * 0.36, y + cell * 0.96);
  ctx.moveTo(x + cell * 0.64, y + cell * 0.04); ctx.lineTo(x + cell * 0.64, y + cell * 0.96);
  ctx.stroke();
  if (!open) {
    ctx.fillStyle = COLORS.key;
    ctx.beginPath(); ctx.arc(x + cell * 0.5, y + cell * 0.46, cell * 0.13, 0, 7); ctx.fill();
    ctx.fillRect(x + cell * 0.45, y + cell * 0.5, cell * 0.1, cell * 0.18);
  }
}
function drawSpikes(ctx, x, y, cell) {
  ctx.fillStyle = "#c7d2ee";
  for (let i = 0; i < 3; i++) {
    const bx = x + cell * (0.18 + i * 0.28);
    ctx.beginPath();
    ctx.moveTo(bx, y + cell * 0.85); ctx.lineTo(bx + cell * 0.11, y + cell * 0.3); ctx.lineTo(bx + cell * 0.22, y + cell * 0.85);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = COLORS.danger;
  ctx.fillRect(x + cell * 0.1, y + cell * 0.85, cell * 0.8, cell * 0.08);
}

function drawHud(ctx, w, g, L) {
  ctx.fillStyle = COLORS.panel; ctx.fillRect(0, 0, w, L.hudH);
  ctx.fillStyle = COLORS.panelEdge; ctx.fillRect(0, L.hudH - 2, w, 2);
  ctx.textAlign = "left";
  ctx.fillStyle = COLORS.gold;
  ctx.font = `bold ${L.phone ? 19 : 24}px system-ui,sans-serif`;
  ctx.fillText("🏮 FOG LANTERN MAZE", 16, L.phone ? 28 : 34);
  ctx.fillStyle = COLORS.dim;
  ctx.font = `${L.phone ? 12 : 14}px system-ui,sans-serif`;
  ctx.fillText(`Level ${g.levelIndex + 1} · ${g.level.name}`, 16, L.phone ? 48 : 56);
  const stats = [
    ["⏱ TIME", fmtTime(g.elapsed)],
    ["👣 MOVES", String(g.moves)],
    ["🗝 KEYS", `${g.keysHeld}/${g.maze.keys.length}`],
    ["🧱 BREAK", String(g.crackCharges)],
    ["🗺 MAP", g.exploredPct() + "%"],
  ];
  const startX = L.phone ? 16 : 330;
  const colW = L.phone ? (w - 32) / 5 : 118;
  const y1 = L.phone ? 72 : 30, y2 = L.phone ? 88 : 58;
  stats.forEach(([label, value], i) => {
    const x = startX + i * colW;
    ctx.fillStyle = COLORS.dim; ctx.font = `bold ${L.phone ? 10 : 12}px system-ui,sans-serif`;
    ctx.fillText(label, x, y1 - 8);
    ctx.fillStyle = COLORS.ink; ctx.font = `bold ${L.phone ? 17 : 26}px system-ui,sans-serif`;
    ctx.fillText(value, x, y2);
  });
  // Oil bar (the run's clock-with-teeth)
  const bx = L.phone ? w - 118 : w - 268, bw = L.phone ? 102 : 240;
  if (!L.phone) {
    ctx.fillStyle = COLORS.dim; ctx.font = "bold 12px system-ui,sans-serif";
    ctx.fillText("🛢 LANTERN OIL", bx, 22);
    ctx.fillStyle = "#0d1326"; rr(ctx, bx, 28, bw, 20, 9); ctx.fill();
    const frac = Math.max(0, Math.min(1, g.oil / g.level.oil));
    ctx.fillStyle = frac < 0.25 ? COLORS.danger : COLORS.oil;
    if (frac > 0) { rr(ctx, bx + 2, 30, (bw - 4) * frac, 16, 7); ctx.fill(); }
    ctx.fillStyle = COLORS.ink; ctx.font = "bold 15px system-ui,sans-serif"; ctx.textAlign = "center";
    ctx.fillText(fmtTime(g.oil) + " of light left", bx + bw / 2, 68);
    ctx.textAlign = "left";
  }
}

function drawMinimap(ctx, g, x, y, mw, mh, now) {
  const { maze } = g;
  const cw = mw / maze.cols, ch = mh / maze.rows;
  ctx.fillStyle = "#0d1326"; rr(ctx, x - 6, y - 6, mw + 12, mh + 12, 10); ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  for (let cy = 0; cy < maze.rows; cy++) for (let cx = 0; cx < maze.cols; cx++) {
    if (!g.explored.has(cx + "," + cy)) continue;
    ctx.fillStyle = maze.grid[cy][cx] === WALL ? "#46598c" : COLORS.explored;
    ctx.fillRect(x + cx * cw, y + cy * ch, Math.ceil(cw), Math.ceil(ch));
  }
  // Exit always marked on the map: worth finding, never hidden.
  ctx.fillStyle = COLORS.beacon;
  star(ctx, x + (maze.exit.x + 0.5) * cw, y + (maze.exit.y + 0.5) * ch, Math.max(6, cw * 0.85), Math.max(2.5, cw * 0.36));
  for (const k of maze.keys) if (!k.got && g.explored.has(k.x + "," + k.y)) {
    ctx.fillStyle = COLORS.key;
    ctx.beginPath(); ctx.arc(x + (k.x + 0.5) * cw, y + (k.y + 0.5) * ch, Math.max(3, cw * 0.32), 0, 7); ctx.fill();
  }
  for (const d of maze.doors) if (!d.open && g.explored.has(d.x + "," + d.y)) {
    ctx.fillStyle = "#c98a4b";
    ctx.fillRect(x + d.x * cw, y + d.y * ch, cw, ch);
  }
  const pulse = 1 + 0.25 * Math.sin(now / 200);
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath(); ctx.arc(x + (g.player.x + 0.5) * cw, y + (g.player.y + 0.5) * ch, Math.max(4, cw * 0.42) * pulse, 0, 7); ctx.fill();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
}

function drawSide(ctx, w, h, g, L, now) {
  const x = w - L.sideW + 14, sw = L.sideW - 28;
  ctx.fillStyle = COLORS.ink; ctx.font = "bold 15px system-ui,sans-serif"; ctx.textAlign = "left";
  ctx.fillText("🗺 MAP — fills as you explore", x, L.hudH + 26);
  const mh = sw * g.maze.rows / g.maze.cols;
  drawMinimap(ctx, g, x, L.hudH + 38, sw, mh, now);
  let y = L.hudH + 58 + mh;
  ctx.fillStyle = COLORS.dim; ctx.font = "13px system-ui,sans-serif";
  const lines = [
    `Explored ${g.exploredPct()}% of the maze`,
    `★ green star = exit beacon`,
    `● gold dot = you · ● yellow = key`,
    "",
    "WASD / arrows — move",
    "Click a corridor — walk there",
    "SPACE — break a cracked wall",
    "M — full map · R — restart",
    "",
    "Oil burns as you walk. Grab",
    "flasks (+28s), dodge thorns",
    "(−6s), find keys for locked",
    "doors. Reach the beacon",
    "before the lantern dies!",
  ];
  for (const line of lines) { ctx.fillText(line, x, y); y += 19; }
}
function drawPhoneBar(ctx, w, h, g, L) {
  ctx.fillStyle = COLORS.panel; ctx.fillRect(0, h - 54, w, 54);
  ctx.fillStyle = COLORS.ink; ctx.font = "bold 14px system-ui,sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`🛢 Oil ${fmtTime(g.oil)}   ·   swipe / tap to move   ·   ★ = exit`, w / 2, h - 32);
  ctx.fillStyle = COLORS.dim; ctx.font = "12px system-ui,sans-serif";
  ctx.fillText("Map fills as you explore — press M for the full map", w / 2, h - 14);
  ctx.textAlign = "left";
  // Mini minimap pinned top-right under HUD on phone
  const mw = 118, mh = mw * g.maze.rows / g.maze.cols;
  drawMinimap(ctx, g, w - mw - 14, L.hudH + 12, mw, mh, performance.now());
}

function overlay(ctx, w, h, title, sub) {
  ctx.fillStyle = "rgba(5,8,18,0.72)"; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = COLORS.ink; ctx.font = "bold 44px system-ui,sans-serif";
  ctx.fillText(title, w / 2, h / 2 - 10);
  ctx.fillStyle = COLORS.dim; ctx.font = "17px system-ui,sans-serif";
  ctx.fillText(sub, w / 2, h / 2 + 28);
  ctx.textAlign = "left";
}
function drawTitle(ctx, w, h, g) {
  ctx.fillStyle = "rgba(5,8,18,0.62)"; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.font = "64px system-ui,sans-serif";
  ctx.fillText("🏮", w / 2, h / 2 - 120);
  ctx.fillStyle = COLORS.gold; ctx.font = "bold 52px system-ui,sans-serif";
  ctx.fillText("FOG LANTERN MAZE", w / 2, h / 2 - 52);
  ctx.fillStyle = COLORS.ink; ctx.font = "19px system-ui,sans-serif";
  ctx.fillText("Carry the lantern through the fog. Find keys, grab oil,", w / 2, h / 2 - 8);
  ctx.fillText("and reach the green exit beacon before the light dies.", w / 2, h / 2 + 20);
  ctx.fillStyle = COLORS.beacon; ctx.font = "bold 22px system-ui,sans-serif";
  ctx.fillText("▶  Press ENTER or click to start Level 1", w / 2, h / 2 + 72);
  ctx.fillStyle = COLORS.dim; ctx.font = "15px system-ui,sans-serif";
  ctx.fillText("WASD / arrows move · click to walk · SPACE breaks cracked walls · M full map", w / 2, h / 2 + 106);
  ctx.textAlign = "left";
}
function drawFullMap(ctx, w, h, g, now) {
  ctx.fillStyle = "rgba(5,8,18,0.88)"; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = COLORS.ink; ctx.font = "bold 30px system-ui,sans-serif";
  ctx.fillText(`🗺 Explored map — ${g.exploredPct()}% filled`, w / 2, 58);
  ctx.fillStyle = COLORS.dim; ctx.font = "15px system-ui,sans-serif";
  ctx.fillText("Bright = explored · dark = still fog · ★ exit beacon · ● you — M or click to close", w / 2, 84);
  const mw = Math.min(w - 80, (h - 160) * g.maze.cols / g.maze.rows);
  const mh = mw * g.maze.rows / g.maze.cols;
  drawMinimap(ctx, g, (w - mw) / 2, 104, mw, mh, now);
  ctx.textAlign = "left";
}
function drawEnd(ctx, w, h, g, won) {
  ctx.fillStyle = "rgba(5,8,18,0.74)"; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.font = "58px system-ui,sans-serif";
  ctx.fillText(won ? "★" : "🏮", w / 2, h / 2 - 96);
  ctx.fillStyle = won ? COLORS.beacon : COLORS.danger;
  ctx.font = "bold 44px system-ui,sans-serif";
  ctx.fillText(won ? (g.levelIndex >= 4 ? "ALL BEACONS LIT!" : "BEACON REACHED!") : "THE LANTERN DIED", w / 2, h / 2 - 36);
  ctx.fillStyle = COLORS.ink; ctx.font = "20px system-ui,sans-serif";
  ctx.fillText(`Time ${fmtTime(g.elapsed)} · Moves ${g.moves} · Map explored ${g.exploredPct()}% · Oil left ${fmtTime(g.oil)}`, w / 2, h / 2 + 6);
  ctx.fillStyle = COLORS.gold; ctx.font = "bold 24px system-ui,sans-serif";
  ctx.fillText(`Score ${g.score}`, w / 2, h / 2 + 46);
  ctx.fillStyle = COLORS.dim; ctx.font = "17px system-ui,sans-serif";
  ctx.fillText(won && g.levelIndex < 4 ? "ENTER — next maze, bigger and darker" : "ENTER — play again", w / 2, h / 2 + 88);
  ctx.textAlign = "left";
}
function drawToast(ctx, w, h, text) {
  ctx.font = "bold 17px system-ui,sans-serif";
  const tw = ctx.measureText(text).width + 36;
  ctx.fillStyle = "rgba(19,26,46,0.94)";
  rr(ctx, (w - tw) / 2, h - 92, tw, 40, 12); ctx.fill();
  ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = COLORS.ink; ctx.textAlign = "center";
  ctx.fillText(text, w / 2, h - 66);
  ctx.textAlign = "left";
}
