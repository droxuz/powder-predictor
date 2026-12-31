// Reference implementation for Powder Predictor. No dependencies, no I/O.
// Units: °C, km/h, mm water, cm snow. One call to stepHill() advances one hour.

export type Hour = {
  temp: number;          // air temperature, °C
  wind: number;          // km/h at 10 m
  gust: number;          // km/h
  snowfallCm: number;    // Open-Meteo `snowfall` (always 7 cm per 10 mm water)
  rainMm: number;        // rain + showers
  open: boolean;         // lifts running this hour
  groom: boolean;        // true for one overnight hour when the hill grooms
};

export type HillState = {
  natSwe: number;   // natural snowpack water, mm
  natDepth: number; // natural snowpack depth, cm
  freshSwe: number;   // untracked new snow, mm water
  freshDepth: number; // untracked new snow, cm
  freshRho: number;   // its density as it fell, kg/m3 (water-weighted mean)
  ice: number;      // 0 = soft surface, 1 = solid ice
  wet: number;      // liquid water in the surface, mm
};

export const newState = (): HillState =>
  ({ natSwe: 0, natDepth: 0, freshSwe: 0, freshDepth: 0, freshRho: 0, ice: 0, wet: 0 });

// Fitted to Ontario station records by fit.ts. Do not hand-tune.
export const SNOWPACK = { ddf: 7.32, t0: 2.01, settle: 0.013, rhoMax: 275, load: 1.09 };

// Published or physically motivated constants.
export const SCORE = {
  freshScaleCm: 6,     // A(D): 6 cm of fresh gives 0.63, 15 cm gives 0.92 (Ontario-sized storms)
  idealDensity: 80,    // kg/m3, about 8% water: best flotation
  densitySpread: 0.6,  // log-width of the density curve
  baseMin: 15, baseFull: 40, // cm, base gate; ~30 cm is the usual operating minimum
  trackHours: 8,       // e-folding time of untracked snow while lifts run
  driftKmh: 27.7,      // 7.7 m/s: mean dry-snow transport threshold
  driftHours: 12,
  iceWeight: 0.7,
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

/** Crocus new-snow density (Vionnet et al. 2012, eq. 1), kg/m3. */
export function newSnowDensity(temp: number, windKmh: number): number {
  return Math.max(50, 109 + 6 * Math.min(temp, 2) + 26 * Math.sqrt(Math.max(0, windKmh) / 3.6));
}

/** One hour of melt and settling. Mutates and returns the state. */
export function stepSnowpack(s: HillState, temp: number, snowSwe: number, snowDepth: number, p = SNOWPACK) {
  s.natSwe += snowSwe;
  s.natDepth += snowDepth;
  const melt = Math.min(s.natSwe, (p.ddf / 24) * Math.max(0, temp - p.t0));
  if (s.natSwe > 0) s.natDepth *= 1 - melt / s.natSwe;
  s.natSwe -= melt;
  // Deeper packs compress more under their own weight.
  const floor = (s.natSwe / Math.min(550, p.rhoMax + p.load * s.natSwe)) * 100;
  if (s.natDepth > floor) s.natDepth -= p.settle * (s.natDepth - floor);
  if (s.natSwe < 0.01) { s.natSwe = 0; s.natDepth = 0; }
  return s;
}

export function stepHill(prev: HillState, h: Hour): HillState {
  const s = { ...prev };
  const swe = Math.max(0, h.snowfallCm) / 0.7; // undo Open-Meteo's fixed 7:1 ratio
  const rho = newSnowDensity(h.temp, h.wind);
  const depth = (swe / rho) * 100;
  stepSnowpack(s, h.temp, swe, depth);

  if (swe > 0) s.freshRho = (s.freshSwe * s.freshRho + swe * rho) / (s.freshSwe + swe);
  s.freshSwe += swe;
  s.freshDepth += depth;

  // Water at the surface from rain and melt, later refreezing into ice.
  const melt = (SNOWPACK.ddf / 24) * Math.max(0, h.temp - SNOWPACK.t0);
  s.wet = Math.min(10, s.wet + Math.max(0, h.rainMm) + melt);
  if (h.temp < 0 && s.wet > 0) {
    const frozen = s.wet * (1 - Math.exp(h.temp / 6));
    s.wet -= frozen;
    s.ice += (1 - s.ice) * (1 - Math.exp(-frozen / 3));
  } else s.wet *= 0.95; // drainage

  // Fresh snow lost to skiers, wind, melt, rain and settling.
  let keep = 1;
  if (h.open) keep *= Math.exp(-1 / SCORE.trackHours);
  if (h.wind > SCORE.driftKmh) keep *= Math.exp(-(h.wind / SCORE.driftKmh - 1) * (3 / SCORE.driftHours));
  if (s.freshSwe > 0) keep *= Math.max(0, 1 - (melt + Math.max(0, h.rainMm)) / s.freshSwe);
  s.freshSwe *= keep;
  s.freshDepth *= keep;
  s.freshDepth -= SNOWPACK.settle * Math.max(0, s.freshDepth - (s.freshSwe / SNOWPACK.rhoMax) * 100);

  if (h.groom) { s.ice *= 0.6; s.freshSwe *= 0.7; s.freshDepth *= 0.7; }
  if (s.freshSwe < 0.01) { s.freshSwe = 0; s.freshDepth = 0; s.freshRho = 0; }
  return s;
}

export type ScoreParts = { score: number; base: number; lift: number; surface: number; powder: number; density: number };

/** Score = 100 · B · W · S · (0.5 + 0.5·P). Every factor is in [0, 1]. */
export function powderScore(s: HillState, h: Hour, baseCm: number): ScoreParts {
  const base = smooth((baseCm - SCORE.baseMin) / (SCORE.baseFull - SCORE.baseMin));
  // Lifts: no effect to 40 km/h gusts, likely closed by 90.
  const lift = 1 - 0.9 * smooth((h.gust - 40) / 50);

  const buriedIce = s.ice * Math.exp(-s.freshDepth / 8);
  const slush = Math.exp(-Math.max(0, h.temp) / 8);
  const rain = Math.exp(-Math.max(0, h.rainMm) / 1.5);
  const surface = (1 - SCORE.iceWeight * buriedIce) * slush * rain;

  const density = s.freshRho;
  const amount = 1 - Math.exp(-s.freshDepth / SCORE.freshScaleCm);
  const quality = density > 0 ? Math.exp(-0.5 * (Math.log(density / SCORE.idealDensity) / SCORE.densitySpread) ** 2) : 0;
  const powder = amount * quality;

  return { score: 100 * base * lift * surface * (0.5 + 0.5 * powder), base, lift, surface, powder, density };
}

/**
 * Snowmaking estimate, used only when a hill has no fresh base report.
 * Scott et al. (Climate Research 2010): guns run at or below -5 °C, up to 10 cm/day.
 * `made` is cm of machine-made base; stop once `target` is reached.
 */
export function stepMadeBase(made: number, temp: number, target = 60): number {
  const melt = ((SNOWPACK.ddf / 24) * Math.max(0, temp - SNOWPACK.t0)) / 4.5; // 450 kg/m3
  const gain = temp <= -5 && made < target ? 10 / 24 : 0;
  return Math.max(0, Math.min(target, made - melt + gain));
}

/** Prefer a recent hill report; decay toward the model as the report ages. */
export function blendBase(reportCm: number | null, reportAgeDays: number, modelCm: number): number {
  if (reportCm === null) return modelCm;
  const w = Math.exp(-Math.max(0, reportAgeDays) / 5);
  return w * reportCm + (1 - w) * modelCm;
}
