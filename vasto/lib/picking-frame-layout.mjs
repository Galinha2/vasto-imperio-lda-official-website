// Elevations are measured from the floor. The two values of each horizontal
// member mark its ends on the front and rear uprights, as shown in the manual.
const frameRows = [
  {
    height: 2000,
    horizontals: [[1925, 1875], [175, 225]],
    diagonals: [['left', 1025, 'right', 1875], ['left', 1075, 'right', 225]],
  },
  {
    height: 2500,
    horizontals: [[2425, 2375], [1925, 1875], [175, 225]],
    diagonals: [['left', 1025, 'right', 1875], ['left', 1075, 'right', 225]],
  },
  {
    height: 3000,
    horizontals: [[2775, 2725], [1925, 1875], [175, 225]],
    diagonals: [['left', 2775, 'right', 1925], ['right', 1875, 'left', 1025], ['left', 1075, 'right', 225]],
  },
  {
    height: 3500,
    horizontals: [[3375, 3325], [2775, 2725], [175, 225]],
    diagonals: [['left', 2775, 'right', 1925], ['right', 1875, 'left', 1025], ['left', 1075, 'right', 225]],
  },
  {
    height: 4000,
    horizontals: [[3625, 3575], [2775, 2725], [175, 225]],
    diagonals: [['right', 3575, 'left', 2725], ['left', 2775, 'right', 1925], ['right', 1875, 'left', 1025], ['left', 1075, 'right', 225]],
  },
  {
    height: 4500,
    horizontals: [[4425, 4475], [175, 225]],
    diagonals: [['left', 4425, 'right', 3575], ['right', 3625, 'left', 2775], ['left', 2725, 'right', 1875], ['right', 1925, 'left', 1075], ['left', 1025, 'right', 175]],
  },
  {
    height: 5000,
    horizontals: [[4425, 4475], [2775, 2725], [175, 225]],
    diagonals: [['left', 4425, 'right', 3575], ['right', 3625, 'left', 2775], ['left', 2725, 'right', 1875], ['right', 1925, 'left', 1075], ['left', 1025, 'right', 175]],
  },
];

const depthRows = [
  { depth: 400, horizontal: 360, diagonal: 905 },
  { depth: 500, horizontal: 460, diagonal: 946 },
  { depth: 600, horizontal: 560, diagonal: 996 },
  { depth: 800, horizontal: 760, diagonal: 1118 },
  { depth: 1000, horizontal: 960, diagonal: 1260 },
  { depth: 1200, horizontal: 1160, diagonal: 1417 },
];

function interpolate(rows, value, key, field) {
  if (value <= rows[0][key]) return rows[0][field];
  if (value >= rows.at(-1)[key]) return rows.at(-1)[field];
  const upperIndex = rows.findIndex(row => row[key] >= value);
  const lower = rows[upperIndex - 1], upper = rows[upperIndex];
  const ratio = (value - lower[key]) / (upper[key] - lower[key]);
  return lower[field] + (upper[field] - lower[field]) * ratio;
}

export function pickingFrameLayout(height, depth) {
  const heightMm = Number(height) * 1000;
  const depthMm = Number(depth) * 1000;
  const row = frameRows.reduce((closest, candidate) =>
    Math.abs(candidate.height - heightMm) < Math.abs(closest.height - heightMm) ? candidate : closest,
  frameRows[0]);
  const horizontalLength = interpolate(depthRows, depthMm, 'depth', 'horizontal') / 1000;
  const diagonalDepth = horizontalLength;

  return {
    horizontalLength,
    diagonalDepth,
    horizontals: row.horizontals.map(([left, right]) => [left / 1000, right / 1000]),
    diagonals: row.diagonals.map(([fromSide, fromY, toSide, toY]) => ({
      fromSide,
      fromY: fromY / 1000,
      toSide,
      toY: toY / 1000,
    })),
  };
}
