/**
 * Where the cells of «Spin it» sit: two rings of round buttons around a centre, wedge 0 at the top and the wedges running
 * clockwise. Pure, so a test can pin that every cell is a 44-pt target and that none overlap at a phone's narrowest width.
 */
export type WheelCell = { wedge: number; ring: 0 | 1; x: number; y: number };
export type WheelGeometry = { size: number; diameter: number; centres: WheelCell[] };

const MAX = 340;
const INNER_RATIO = 0.55;

export function wheelLayout(wedges: number, available: number): WheelGeometry {
  const diameter = available >= 264 ? 48 : 44;
  const size = Math.max(Math.min(available, MAX), 5 * diameter);
  const outer = (size - diameter) / 2;
  const inner = outer * INNER_RATIO;
  const c = size / 2;
  const centres: WheelCell[] = [];
  for (let wedge = 0; wedge < wedges; wedge++) {
    const theta = -Math.PI / 2 + (2 * Math.PI * wedge) / wedges;
    for (const ring of [0, 1] as const) {
      const r = ring === 0 ? inner : outer;
      centres.push({ wedge, ring, x: c + r * Math.cos(theta), y: c + r * Math.sin(theta) });
    }
  }
  return { size, diameter, centres };
}
