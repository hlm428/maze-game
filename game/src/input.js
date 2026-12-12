// Keyboard (WASD / arrows), mouse click-to-walk target, touch swipes and
// on-screen buttons are all translated into the same intent queue.
export function bindInput(canvas, game) {
  const KEYMAP = {
    ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
    ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  };
  window.addEventListener("keydown", (e) => {
    if (KEYMAP[e.code]) { e.preventDefault(); game.intentMove(...KEYMAP[e.code]); }
    else if (e.code === "Space" || e.code === "KeyF") { e.preventDefault(); game.intentBreak(); }
    else if (e.code === "KeyM") game.toggleMap();
    else if (e.code === "KeyR") game.restartLevel();
    else if (e.code === "Enter") game.confirm();
    else if (e.code === "KeyP" || e.code === "Escape") game.togglePause();
  });
  let downAt = null;
  canvas.addEventListener("pointerdown", (e) => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener("pointerup", (e) => {
    if (!downAt) return;
    const dx = e.clientX - downAt.x, dy = e.clientY - downAt.y;
    downAt = null;
    if (Math.hypot(dx, dy) > 28) {
      if (Math.abs(dx) > Math.abs(dy)) game.intentMove(Math.sign(dx), 0);
      else game.intentMove(0, Math.sign(dy));
    } else {
      game.clickAt(e.clientX, e.clientY);
    }
  });
}
