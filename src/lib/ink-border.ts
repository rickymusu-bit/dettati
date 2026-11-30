/** Distances are CSS pixels, independent of the card's dimensions. */
export const inkStyle = {
  outset: 3,
  deviation: 1.15,
  cornerDeviation: 0.32,
  stroke: 1.15,
  pressure: 0.16,
  retraceOffset: 0.7,
} as const;
export interface InkStroke {
  path: string;
  width: number;
}
function randomFor(id: string) {
  let state = 2166136261;
  for (const c of id) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  return () => {
    state += 0x6d2b79f5;
    let n = Math.imul(state ^ (state >>> 15), state | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
/** Four independent pen strokes meet at sharp corners; never a rounded rectangle. */
function rectangle(
  id: string,
  width: number,
  height: number,
  repeat: boolean,
): InkStroke[] {
  const random = randomFor(id);
  const jitter = (amplitude: number) => (random() * 2 - 1) * amplitude;
  const inset = inkStyle.outset + (repeat ? inkStyle.retraceOffset : 0);
  const corners = [
    [inset, inset],
    [width - inset, inset],
    [width - inset, height - inset],
    [inset, height - inset],
  ].map(([x, y]) => [
    x + jitter(inkStyle.cornerDeviation),
    y + jitter(inkStyle.cornerDeviation),
  ]);
  const number = (n: number) => n.toFixed(2);
  return corners.map(([x, y], edge) => {
    const [endX, endY] = corners[(edge + 1) % 4],
      dx = endX - x,
      dy = endY - y;
    const horizontal = edge % 2 === 0;
    let path = `M ${number(x)} ${number(y)}`,
      previousX = x,
      previousY = y;
    for (let part = 1; part <= 4; part++) {
      const offset = part === 4 ? 0 : jitter(inkStyle.deviation);
      const targetX =
        part === 4 ? endX : x + (dx * part) / 4 + (horizontal ? 0 : offset);
      const targetY =
        part === 4 ? endY : y + (dy * part) / 4 + (horizontal ? offset : 0);
      const bend1 = jitter(inkStyle.deviation * 0.35),
        bend2 = jitter(inkStyle.deviation * 0.35);
      const x1 =
        previousX + (targetX - previousX) / 3 + (horizontal ? 0 : bend1);
      const y1 =
        previousY + (targetY - previousY) / 3 + (horizontal ? bend1 : 0);
      const x2 =
        previousX + ((targetX - previousX) * 2) / 3 + (horizontal ? 0 : bend2);
      const y2 =
        previousY + ((targetY - previousY) * 2) / 3 + (horizontal ? bend2 : 0);
      path += ` C ${number(x1)} ${number(y1)}, ${number(x2)} ${number(y2)}, ${number(targetX)} ${number(targetY)}`;
      previousX = targetX;
      previousY = targetY;
    }
    return { path, width: inkStyle.stroke + jitter(inkStyle.pressure) };
  });
}
export function inkBorder(id: string, width: number, height: number) {
  if (
    !id ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 12 ||
    height < 12
  )
    return { primary: [], retrace: [] };
  return {
    primary: rectangle(id, width, height, false),
    retrace: rectangle(`${id}:retrace`, width, height, true),
  };
}
