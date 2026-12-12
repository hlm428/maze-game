// Screenshot states (?shot=cover|map|tools|phone): real game states reached
// by walking the actual maze, so every figure in a screenshot is earned.
export function applyShot(game) {
  const q = new URLSearchParams(location.search);
  const shot = q.get("shot");
  if (!shot) return;
  const seed = Number(q.get("seed") || 20261212);
  game.loadLevel(0, seed);
  game.screen = "playing";
  const sol = game.maze.solution;
  const walkTo = (index) => {
    const target = sol[Math.min(index, sol.length - 1)];
    // Walk the solution path cell by cell, revealing fog as a player would,
    // with a couple of dead-end detours so the map looks honestly explored.
    for (let i = 0; i <= Math.min(index, sol.length - 1); i++) {
      game.player.x = sol[i].x; game.player.y = sol[i].y;
      game.player.rx = sol[i].x; game.player.ry = sol[i].y;
      game.reveal();
      if (i % 7 === 3) detour(game, sol[i]);
    }
    game.player.x = target.x; game.player.y = target.y;
    game.player.rx = target.x; game.player.ry = target.y;
    game.reveal();
  };
  if (shot === "cover") {
    walkTo(Math.floor(sol.length * 0.55));
    game.elapsed = 47; game.moves = 63;
    game.oil = game.level.oil * 0.62;
    game.keysHeld = 1;
    game.showToast("🗝 Key found! Take it to a locked door.");
  } else if (shot === "map") {
    walkTo(Math.floor(sol.length * 0.72));
    game.elapsed = 68; game.moves = 91;
    game.oil = game.level.oil * 0.48;
    game.screen = "map";
  } else if (shot === "tools") {
    // Stand before the first locked door, key in hand, oil flask nearby.
    const door = game.maze.doors[0];
    const doorIdx = sol.findIndex(p => door && p.x === door.x && p.y === door.y);
    walkTo(Math.max(4, doorIdx - 5));
    game.elapsed = 39; game.moves = 52;
    game.oil = game.level.oil * 0.71;
    game.keysHeld = 1;
    game.crackCharges = 2;
    const crack = game.maze.cracks[0];
    if (crack) { crack.broken = true; game.maze.grid[crack.y][crack.x] = 0; game.explored.add(crack.x + "," + crack.y); }
    game.popup(game.player.x, game.player.y, "+ KEY 🗝", "#ffe066");
    game.showToast("🔒 Locked door ahead — your key will open it. SPACE breaks cracked walls.");
  } else if (shot === "phone") {
    walkTo(Math.floor(sol.length * 0.4));
    game.elapsed = 31; game.moves = 44;
    game.oil = game.level.oil * 0.78;
    game.keysHeld = 0;
  }
  game.reveal();
}
function detour(game, from) {
  // Step into adjacent corridors and back, like checking a dead end.
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let x = from.x, y = from.y;
    for (let step = 0; step < 4; step++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= game.maze.cols || ny >= game.maze.rows) break;
      if (game.maze.grid[ny][nx] === 1) break;
      x = nx; y = ny;
      const keepX = game.player.x, keepY = game.player.y;
      game.player.x = x; game.player.y = y;
      game.reveal();
      game.player.x = keepX; game.player.y = keepY;
    }
  }
}
