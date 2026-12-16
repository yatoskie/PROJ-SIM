/**
 * Draws the atmosphere itself. The sky colour at each height is computed from
 * Rayleigh scattering by the air still above that height.
 */
namespace Sky {
  export interface Range {
    label: string;
    top: number; // m
    log: boolean;
  }

  export const ranges: Range[] = [
    { label: "15 km", top: 15_000, log: false },
    { label: "55 km", top: 55_000, log: false },
    { label: "120 km", top: 120_000, log: false },
    { label: "1,000 km", top: 1_000_000, log: true },
  ];

  const GROUND = 30; // px reserved for the ground strip
  const HEAD = 58; // px reserved for the range buttons
  const LOG_KNEE = 12_000;
  const FONT = 'Bahnschrift, "DIN Alternate", system-ui, sans-serif';

  export function fraction(altitude: number, r: Range): number {
    return r.log ? Math.log1p(altitude / LOG_KNEE) / Math.log1p(r.top / LOG_KNEE) : altitude / r.top;
  }

  export function altitudeFor(f: number, r: Range): number {
    return r.log ? LOG_KNEE * Math.expm1(f * Math.log1p(r.top / LOG_KNEE)) : f * r.top;
  }

  export function makeView(width: number, height: number, r: Range): View {
    const span = height - GROUND - HEAD;
    return { width, height, top: r.top, y: (a) => height - GROUND - fraction(a, r) * span };
  }

  export function altitudeAtY(y: number, height: number, r: Range): number {
    const f = (height - GROUND - y) / (height - GROUND - HEAD);
    return altitudeFor(Math.min(Math.max(f, 0), 1), r);
  }

  // Rayleigh optical depth of the whole atmosphere at 680, 550 and 440 nm.
  const TAU = [0.0411, 0.0973, 0.2428] as const;

  function skyColour(altitude: number): string {
    const column = Atmosphere.at(altitude).pressure / 101_325;
    const [r, g, b] = TAU.map((tau) => {
      const linear = Math.min(3.2 * (1 - Math.exp(-tau * column)), 1);
      const srgb = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
      return Math.round(srgb * 255);
    });
    return `rgb(${r}, ${g}, ${b})`;
  }

  const landmarks: [number, string][] = [
    [8_849, "Mt. Everest"],
    [10_700, "Airliners"],
    [30_000, "Weather balloons pop"],
    [38_969, "Baumgartner's jump"],
    [100_000, "Kármán line"],
    [415_000, "ISS"],
  ];

  const boundaries = [11_000, 50_000, 86_000, 600_000];

  function ticksFor(r: Range): number[] {
    if (r.log) return [0, 10, 25, 50, 100, 200, 400, 700, 1000].map((km) => km * 1000);
    const step = r.top <= 15_000 ? 2_500 : r.top <= 55_000 ? 10_000 : 20_000;
    const out: number[] = [];
    for (let a = 0; a <= r.top; a += step) out.push(a);
    return out;
  }

  export function draw(ctx: CanvasRenderingContext2D, view: View, r: Range, probe: number): void {
    const { width, height } = view;
    const narrow = width < 560;

    // Sky
    for (let y = 0; y < height; y += 2) {
      ctx.fillStyle = skyColour(altitudeAtY(y + 1, height, r));
      ctx.fillRect(0, y, width, 2);
    }

    ctx.save();
    ctx.textBaseline = "middle";

    // Ozone layer
    if (r.top > 15_000) {
      const y0 = view.y(35_000);
      const y1 = view.y(15_000);
      ctx.fillStyle = "rgba(150, 190, 255, 0.07)";
      ctx.fillRect(0, y0, width, y1 - y0);
      ctx.fillStyle = "rgba(210, 228, 255, 0.6)";
      ctx.font = `12px ${FONT}`;
      ctx.textAlign = "left";
      if (y1 - y0 > 26) ctx.fillText("Ozone layer", 58, y1 - 12);
    }

    // Layer boundaries and names
    const edges = [0, ...boundaries.filter((b) => b < r.top), r.top];
    for (let i = 0; i < edges.length - 1; i++) {
      const lo = edges[i]!;
      const hi = edges[i + 1]!;
      const yLo = view.y(lo);
      const yHi = view.y(hi);
      if (i > 0) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(0, yLo);
        ctx.lineTo(width, yLo);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (yLo - yHi > 34) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
        ctx.font = `600 ${narrow ? 14 : 17}px ${FONT}`;
        ctx.textAlign = "left";
        ctx.fillText(Atmosphere.layerAt(lo), 58, yHi + 20);
      }
    }

    // Altitude scale
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = "right";
    for (const a of ticksFor(r)) {
      const y = view.y(a);
      ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
      ctx.fillRect(42, y, 9, 1);
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
      const km = a / 1000;
      ctx.fillText(String(km), 38, a === 0 ? y - 7 : y);
    }
    ctx.fillText("km", 38, HEAD - 22);

    // Temperature curve
    const samples: [number, number][] = [];
    let tMin = Infinity;
    let tMax = -Infinity;
    for (let i = 0; i <= 240; i++) {
      const a = altitudeFor(i / 240, r);
      const T = Atmosphere.at(a).temperature;
      samples.push([a, T]);
      tMin = Math.min(tMin, T);
      tMax = Math.max(tMax, T);
    }
    const left = width * (narrow ? 0.6 : 0.66);
    const right = width - (narrow ? 14 : 28);
    const x = (T: number) => left + ((T - tMin) / (tMax - tMin || 1)) * (right - left);

    ctx.strokeStyle = "#ff7a45";
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    samples.forEach(([a, T], i) => (i ? ctx.lineTo(x(T), view.y(a)) : ctx.moveTo(x(T), view.y(a))));
    ctx.stroke();

    ctx.fillStyle = "#ff9a70";
    ctx.textAlign = "left";
    ctx.fillText(`${Math.round(tMin - 273.15)} °C`, left, height - GROUND - 12);
    ctx.textAlign = "right";
    ctx.fillText(`${Math.round(tMax - 273.15)} °C`, right, height - GROUND - 12);

    // Landmarks, skipping any that would overlap the previous label
    let lastY = Infinity;
    ctx.font = `12px ${FONT}`;
    for (const [a, name] of landmarks) {
      if (narrow || a > r.top) continue; // no room for these on a phone
      const y = view.y(a);
      if (lastY - y < 17) continue;
      lastY = y;
      const lx = width * 0.5;
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.beginPath();
      ctx.arc(lx, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = "left";
      ctx.fillText(name, lx + 9, y);
    }

    // Probe
    if (probe <= r.top) {
      const y = view.y(probe);
      ctx.strokeStyle = "rgba(255, 122, 69, 0.8)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(51, y);
      ctx.lineTo(width, y);
      ctx.stroke();
      ctx.fillStyle = "#ff7a45";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x(Atmosphere.at(probe).temperature), y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Ground
    ctx.fillStyle = "#2e3b32";
    ctx.fillRect(0, height - GROUND, width, GROUND);
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    ctx.textAlign = "left";
    ctx.fillText("Sea level", 58, height - GROUND / 2);
    if (!narrow) {
      ctx.fillStyle = "#ff9a70";
      ctx.textAlign = "center";
      ctx.fillText("Temperature", (left + right) / 2, height - GROUND / 2);
    }

    ctx.restore();
  }
}
