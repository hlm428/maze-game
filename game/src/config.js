// Fog Lantern Maze — tuning constants. One place for every number the game balances on.
export const LEVELS = [
  { name: "Lantern Yard", cols: 17, rows: 13, oil: 95, keys: 1, cracks: 2, spikes: 4, loops: 5, fog: 4.6 },
  { name: "Mistwood Rows", cols: 21, rows: 15, oil: 110, keys: 1, cracks: 3, spikes: 7, loops: 7, fog: 4.2 },
  { name: "The Sunken Court", cols: 25, rows: 17, oil: 125, keys: 2, cracks: 3, spikes: 10, loops: 9, fog: 3.9 },
  { name: "Bell Tower Dark", cols: 29, rows: 19, oil: 140, keys: 2, cracks: 4, spikes: 14, loops: 11, fog: 3.6 },
  { name: "The Last Beacon", cols: 33, rows: 21, oil: 160, keys: 3, cracks: 5, spikes: 18, loops: 13, fog: 3.4 },
];
export const COLORS = {
  bg: "#0a0e1a", panel: "#131a2e", panelEdge: "#2b3a5f",
  wall: "#546da6", wallTop: "#8aa5dd", floor: "#141c33", floorAlt: "#18223e",
  explored: "#33477c", ink: "#eef2ff", dim: "#9fb0d8", gold: "#ffc84d",
  beacon: "#7dffce", danger: "#ff6b7a", oil: "#ffb347", key: "#ffe066",
};
export const MOVE_MS = 130;          // one cell step
export const OIL_PER_SEC = 1;        // lantern burn
export const OIL_PICKUP = 28;        // seconds of light per flask
export const SPIKE_PENALTY = 6;      // seconds lost on thorns
export const CRACK_CHARGES = 3;      // breakable-wall charges per level
