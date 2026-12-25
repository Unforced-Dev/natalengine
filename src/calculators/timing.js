/**
 * Timing Cycles Engine (`calculateTimingWindows`)
 *
 * Computes real astronomical multi-day / multi-month timing arcs across three
 * wisdom systems for a target date and surrounding window:
 *
 * 1. Transit Arcs (`transitArcs`): continuous orb windows for major aspects
 *    (conjunction, opposition, square, trine, sextile) from slow transiting
 *    bodies to natal points — with sub-hour refined entry (`startDate`),
 *    exact peak(s) (`exactDates`, handling 1-hit and 3-hit retrograde passes),
 *    closest peak (`peakDate`), exit (`endDate`), `phase`, `activeOnTarget`,
 *    `currentOrbDeg`, `durationDays`, and `significance`. The scan stops 365
 *    days outside the window; an arc still in orb there is open-ended:
 *    `startDate` / `endDate` is null with `startOpen` / `endOpen` true, and
 *    `durationDays` is null. `exactDates` and `orbDeg` then cover only the
 *    scanned part. If no exact hit was found in it, `peakDate` is null, `phase`
 *    is never 'peak', and `transitHouse` is the house on targetDate (null if
 *    the arc is not active then).
 * 2. Active Vimshottari Dasha (`dasha`): current Mahadasha, Antardasha, and
 *    Pratyantardasha on `targetDate` plus any transitions inside the window.
 * 3. Human Design Sky & Electromagnetic Transits (`hdTransits`): current sky
 *    gate/line activations, temporary electromagnetic channels bridging natal
 *    hanging gates, and temporarily defined centers on `targetDate`.
 * 4. Convergence Summary (`convergence`): structured cross-system overlap
 *    where the same planet, natal house, or HD center is activated across
 *    multiple lenses simultaneously (zero horoscope prose).
 */

import calculateAstrology, { getHouseForLongitude } from './astrology.js';
import calculateHumanDesign from './humandesign.js';
import { calculateHDTransits } from './hd-transits.js';
import calculateVedic, { calculateVimshottariSubPeriods } from './vedic.js';
import { bodyLongitudeAtUtc, localToUtcMs } from './astronomy.js';
import { ayanamsaOffset, resolveFrame, toFrame } from './ayanamsa.js';
import { parseDateComponents, validateUtcOffset } from './utils.js';

const DAY_MS = 86400000;
const HOUR_MS = 3600000;
const HALF_HOUR_MS = 1800000;
const TEN_MIN_MS = 600000;

export const DEFAULT_TIMING_PLANETS = [
  'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'northNode'
];

export const DEFAULT_TIMING_NATAL_POINTS = [
  'sun', 'moon', 'mercury', 'venus', 'mars',
  'jupiter', 'saturn', 'ascendant', 'midheaven', 'northNode'
];

const MAJOR_ASPECTS = [
  { name: 'conjunction', angle: 0, symbol: '☌', hard: true },
  { name: 'opposition', angle: 180, symbol: '☍', hard: true },
  { name: 'square', angle: 90, symbol: '□', hard: true },
  { name: 'trine', angle: 120, symbol: '△', hard: false },
  { name: 'sextile', angle: 60, symbol: '⚹', hard: false }
];

const PLANET_WEIGHT = {
  pluto: 3,
  neptune: 3,
  uranus: 3,
  saturn: 3,
  jupiter: 2,
  northNode: 2,
  southNode: 2,
  mars: 1.5,
  sun: 1,
  venus: 1,
  mercury: 1,
  moon: 0.5
};

const NATAL_POINT_WEIGHT = {
  sun: 3,
  moon: 3,
  ascendant: 3,
  midheaven: 3,
  mercury: 2,
  venus: 2,
  mars: 2,
  northNode: 2,
  southNode: 1.5,
  jupiter: 1.5,
  saturn: 1.5,
  uranus: 1,
  neptune: 1,
  pluto: 1
};

const DASHA_LORD_TO_PLANET = {
  Sun: 'sun',
  Moon: 'moon',
  Mars: 'mars',
  Mercury: 'mercury',
  Jupiter: 'jupiter',
  Venus: 'venus',
  Saturn: 'saturn',
  Rahu: 'northNode',
  Ketu: 'southNode'
};

function norm360(a) {
  const r = ((a % 360) + 360) % 360;
  return r >= 360 ? 0 : r;
}

function signedDiff(a, b) {
  let d = norm360(a - b);
  if (d > 180) d -= 360;
  return d;
}

const TARGET_DATE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?(Z|[+-]\d{2}:?\d{2})?)?$/;

function resolveTargetDate(targetDate) {
  if (targetDate == null) {
    const now = Date.now();
    return { utMs: now, dateStr: new Date(now).toISOString().slice(0, 10) };
  }
  if (targetDate instanceof Date) {
    const utMs = targetDate.getTime();
    if (!Number.isFinite(utMs)) throw new RangeError('Invalid targetDate Date instance');
    return { utMs, dateStr: targetDate.toISOString().slice(0, 10) };
  }
  if (typeof targetDate === 'string') {
    const m = TARGET_DATE_RE.exec(targetDate.trim());
    if (!m) {
      throw new RangeError(`Invalid targetDate "${targetDate}": use YYYY-MM-DD or ISO-8601 datetime`);
    }
    const year = +m[1];
    const month = +m[2];
    const day = +m[3];
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth) {
      throw new RangeError(`Invalid targetDate "${targetDate}": invalid calendar date`);
    }
    const dateStr = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    if (m[4] != null && (+m[4] >= 24 || +m[5] >= 60 || +(m[6] ?? 0) >= 60)) {
      throw new RangeError(`Invalid targetDate "${targetDate}": time out of range`);
    }
    if (m[7]) {
      const off = m[7] === 'Z' ? 0
        : (m[7][0] === '-' ? -1 : 1) * (+m[7].slice(1, 3) + +m[7].slice(-2) / 60);
      validateUtcOffset(off, 'targetDate UTC offset');
      const h = +m[4] + +m[5] / 60 + (m[6] ? +m[6] / 3600 : 0);
      return { utMs: localToUtcMs(year, month, day, h, off), dateStr };
    }
    const h = m[4] != null ? +m[4] + +m[5] / 60 + (m[6] ? +m[6] / 3600 : 0) : 12;
    return { utMs: localToUtcMs(year, month, day, h, 0), dateStr };
  }
  throw new TypeError('targetDate must be a Date, YYYY-MM-DD / ISO string, or null/undefined');
}

function extractNatalPointLongitudes(natalChart, requestedPoints) {
  const all = {};
  if (natalChart.sun?.longitude != null) all.sun = natalChart.sun.longitude;
  if (natalChart.moon?.longitude != null) all.moon = natalChart.moon.longitude;
  if (natalChart.planets) {
    for (const p of ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto']) {
      if (natalChart.planets[p]?.longitude != null) all[p] = natalChart.planets[p].longitude;
    }
  }
  if (natalChart.nodes?.north?.longitude != null) all.northNode = natalChart.nodes.north.longitude;
  if (natalChart.nodes?.south?.longitude != null) all.southNode = natalChart.nodes.south.longitude;
  const ascLon = natalChart.houses?.ascendant?.longitude
    ?? (natalChart.rising?.accurate ? natalChart.rising.longitude : null);
  if (ascLon != null) all.ascendant = ascLon;
  const mcLon = natalChart.houses?.midheaven?.longitude ?? natalChart.midheaven?.longitude ?? null;
  if (mcLon != null) all.midheaven = mcLon;

  const out = [];
  for (const name of requestedPoints) {
    if (all[name] != null) out.push({ name, longitude: all[name] });
  }
  return out;
}

/**
 * Refine a root of `fn(t) = 0` inside `[lo, hi]` where `fn(lo)` and `fn(hi)`
 * have opposite signs, using bracketed secant/bisection to within `tolMs`.
 */
function refineRoot(fn, lo, hi, fLo, fHi, tolMs = TEN_MIN_MS) {
  let a = lo, b = hi, fa = fLo, fb = fHi;
  if (Math.abs(fa) < 1e-6) return a;
  if (Math.abs(fb) < 1e-6) return b;

  for (let i = 0; i < 32 && (b - a) > tolMs; i++) {
    let mid;
    if (fb !== fa) {
      const sec = a - fa * (b - a) / (fb - fa);
      mid = (sec > a + 0.1 * (b - a) && sec < b - 0.1 * (b - a)) ? sec : (a + b) / 2;
    } else {
      mid = (a + b) / 2;
    }
    const fm = fn(mid);
    if (Math.abs(fm) < 1e-5) return mid;
    if ((fa > 0 && fm > 0) || (fa < 0 && fm < 0)) {
      a = mid;
      fa = fm;
    } else {
      b = mid;
      fb = fm;
    }
  }
  return (a + b) / 2;
}

/**
 * Refine minimum of `absFn(t)` on `[a, b]` using golden-section search.
 */
function refineMinimum(absFn, a, b, tolMs = HALF_HOUR_MS) {
  const phi = (Math.sqrt(5) - 1) / 2;
  let lo = a;
  let hi = b;
  let c = hi - phi * (hi - lo);
  let d = lo + phi * (hi - lo);
  let fc = absFn(c);
  let fd = absFn(d);

  for (let i = 0; i < 28 && (hi - lo) > tolMs; i++) {
    if (fc < fd) {
      hi = d;
      d = c;
      fd = fc;
      c = hi - phi * (hi - lo);
      fc = absFn(c);
    } else {
      lo = c;
      c = d;
      fc = fd;
      d = lo + phi * (hi - lo);
      fd = absFn(d);
    }
  }
  const bestT = (lo + hi) / 2;
  return { t: bestT, val: absFn(bestT) };
}

function classifySignificance(transitPlanet, aspectDef, natalPoint) {
  const pw = PLANET_WEIGHT[transitPlanet] ?? 1;
  const nw = NATAL_POINT_WEIGHT[natalPoint] ?? 1;

  if (pw >= 3 && nw >= 3 && aspectDef.hard) return 'major';
  if (pw >= 3 && nw >= 2 && aspectDef.name === 'conjunction') return 'major';
  if (pw >= 2 && nw >= 3 && (aspectDef.name === 'conjunction' || aspectDef.name === 'opposition')) return 'major';
  if (pw >= 3 && nw >= 2) return 'notable';
  if (pw >= 2 && nw >= 2) return 'notable';
  if (pw >= 3 && aspectDef.hard) return 'notable';
  return 'background';
}

const SIGNIFICANCE_RANK = { major: 3, notable: 2, background: 1 };

/** Largest scan window each way, in days. The scan is synchronous; a cap keeps one call from hanging the MCP server. */
export const MAX_WINDOW_DAYS = 730;

/**
 * Calculate Timing Windows across Western/Sidereal Transit Arcs, Vedic
 * Vimshottari Dasha (Maha/Antar/Pratyantar), Human Design sky & electromagnetic
 * transits, and cross-system convergence.
 *
 * @param {string} birthDate - YYYY-MM-DD (local)
 * @param {number} [birthHour=12] - Decimal local hour
 * @param {number} [timezone=0] - UTC offset in hours at birth (-12 to +14)
 * @param {number|null} [lat=null] - Birth latitude
 * @param {number|null} [lon=null] - Birth longitude
 * @param {object} [options={}]
 * @returns {object} Timing windows report
 */
export function calculateTimingWindows(
  birthDate,
  birthHour = 12,
  timezone = 0,
  lat = null,
  lon = null,
  options = {}
) {
  validateUtcOffset(timezone, 'timezone');

  const {
    targetDate = new Date(),
    windowDaysBefore = 45,
    windowDaysAfter = 90,
    orb = 2.0,
    planets = DEFAULT_TIMING_PLANETS,
    natalPoints: requestedNatalPoints = DEFAULT_TIMING_NATAL_POINTS,
    houseSystem = 'whole-sign',
    frame = 'tropical',
    ayanamsa
  } = options || {};

  if (!Number.isFinite(windowDaysBefore) || windowDaysBefore < 0 || windowDaysBefore > MAX_WINDOW_DAYS) {
    throw new RangeError(`Invalid windowDaysBefore: ${windowDaysBefore} (must be 0 to ${MAX_WINDOW_DAYS} days)`);
  }
  if (!Number.isFinite(windowDaysAfter) || windowDaysAfter < 0 || windowDaysAfter > MAX_WINDOW_DAYS) {
    throw new RangeError(`Invalid windowDaysAfter: ${windowDaysAfter} (must be 0 to ${MAX_WINDOW_DAYS} days)`);
  }
  if (!Number.isFinite(orb) || orb <= 0 || orb > 15) {
    throw new RangeError(`Invalid orb: ${orb} (must be > 0 and <= 15)`);
  }

  const { year, month, day } = parseDateComponents(birthDate);
  const birthUtMs = Math.round(localToUtcMs(year, month, day, birthHour, timezone)); // as calculateVedic does
  const { utMs: targetUtMs, dateStr: targetDateStr } = resolveTargetDate(targetDate);

  const windowStartMs = targetUtMs - windowDaysBefore * DAY_MS;
  const windowEndMs = targetUtMs + windowDaysAfter * DAY_MS;

  const frameOptions = { frame, ...(ayanamsa !== undefined ? { ayanamsa } : {}) };

  // 1. Natal charts (Astrology, Human Design, Vedic)
  const natalAstro = calculateAstrology(birthDate, birthHour, timezone, lat, lon, {
    houseSystem,
    ...frameOptions
  });
  const natalHD = calculateHumanDesign(birthDate, birthHour, timezone, frameOptions);
  const natalVedic = calculateVedic(birthDate, birthHour, timezone, lat, lon);

  const resolvedFrame = natalAstro.meta.frame;
  const isSidereal = frame === 'sidereal';

  // Helper: frame-adjusted longitude of a body at any UT instant
  const bodyCache = new Map();
  const getFrameLonAt = (body, utMs) => {
    const key = `${body}:${utMs}`;
    let val = bodyCache.get(key);
    if (val !== undefined) return val;
    const rawLon = bodyLongitudeAtUtc(body, utMs, 'true');
    if (isSidereal) {
      const jd = utMs / DAY_MS + 2440587.5;
      const off = ayanamsaOffset(ayanamsa, jd);
      val = toFrame(rawLon, off);
    } else {
      val = rawLon;
    }
    bodyCache.set(key, val);
    return val;
  };

  // 2. Build daily sample grid across [windowStartMs, windowEndMs]
  // Use 0.5-day step if Moon is requested, else 1-day step (plenty fine for planets/nodes)
  const stepDays = planets.includes('moon') ? 0.5 : 1;
  const stepMs = stepDays * DAY_MS;
  const gridTimes = [];
  for (let t = windowStartMs; t < windowEndMs; t += stepMs) {
    gridTimes.push(t);
  }
  gridTimes.push(windowEndMs);

  // Precompute longitudes for every requested transiting planet on the grid
  const seriesByPlanet = new Map();
  for (const body of planets) {
    const arr = new Float64Array(gridTimes.length);
    for (let i = 0; i < gridTimes.length; i++) {
      arr[i] = getFrameLonAt(body, gridTimes[i]);
    }
    seriesByPlanet.set(body, arr);
  }

  const natalPts = extractNatalPointLongitudes(natalAstro, requestedNatalPoints);
  const natalCusps = natalAstro.houses?.cusps?.length === 12 ? natalAstro.houses.cusps : null;

  // Max outward extension when an arc is already open at window boundary (captures full multi-month/retrograde arc)
  const MAX_EXTEND_DAYS = 365;
  const transitArcs = [];

  for (const transitPlanet of planets) {
    const series = seriesByPlanet.get(transitPlanet);
    const targetLonNow = getFrameLonAt(transitPlanet, targetUtMs);
    const isOuter = (PLANET_WEIGHT[transitPlanet] ?? 1) >= 2;
    const extendStepMs = (isOuter ? 4 : 1) * DAY_MS;

    for (const natalPt of natalPts) {
      for (const aspectDef of MAJOR_ASPECTS) {
        // Distinct ecliptic targets for this aspect (1 for 0°/180°, 2 for 60°/90°/120°)
        const targets = aspectDef.angle === 0 || aspectDef.angle === 180
          ? [norm360(natalPt.longitude + aspectDef.angle)]
          : [norm360(natalPt.longitude + aspectDef.angle), norm360(natalPt.longitude - aspectDef.angle)];

        for (const targetEclLon of targets) {
          // Scan grid for continuous in-orb segments (|residual| <= orb)
          const residualAtIdx = (idx) => signedDiff(series[idx], targetEclLon);
          const residualAtMs = (ms) => signedDiff(getFrameLonAt(transitPlanet, ms), targetEclLon);
          const absResidualAtMs = (ms) => Math.abs(residualAtMs(ms));

          const segments = [];
          let inSeg = false;
          let segStartIdx = -1;

          for (let i = 0; i < gridTimes.length; i++) {
            const absR = Math.abs(residualAtIdx(i));
            if (absR <= orb) {
              if (!inSeg) {
                inSeg = true;
                segStartIdx = i;
              }
            } else if (inSeg) {
              segments.push([segStartIdx, i - 1]);
              inSeg = false;
            }
          }
          if (inSeg) {
            segments.push([segStartIdx, gridTimes.length - 1]);
          }

          // Fast bodies (Moon, inner planets) can jump across the whole orb between two
          // samples: both samples out of orb, residual changes sign. Find the exact time,
          // then entry and exit on each side of it.
          const jumpArcs = [];
          for (let i = 0; i < gridTimes.length - 1; i++) {
            const r1 = residualAtIdx(i);
            const r2 = residualAtIdx(i + 1);
            if (Math.abs(r1) <= orb || Math.abs(r2) <= orb) continue;
            if (Math.abs(r1) >= 30 || Math.abs(r2) >= 30) continue;
            if (!((r1 > 0 && r2 < 0) || (r1 < 0 && r2 > 0))) continue;
            const t1 = gridTimes[i];
            const t2 = gridTimes[i + 1];
            const exactMs = refineRoot(residualAtMs, t1, t2, r1, r2, TEN_MIN_MS);
            const edge = (ms) => absResidualAtMs(ms) - orb;
            const fExact = edge(exactMs);
            if (fExact >= 0) continue; // orb narrower than the exact-time tolerance
            const startMs = refineRoot(edge, t1, exactMs, Math.abs(r1) - orb, fExact, TEN_MIN_MS);
            const endMs = refineRoot(edge, exactMs, t2, fExact, Math.abs(r2) - orb, TEN_MIN_MS);
            jumpArcs.push({
              startMs, endMs, startOpen: false, endOpen: false,
              exactTimestamps: [exactMs], peakMs: exactMs, peakFound: true, minOrbDeg: 0
            });
          }

          const arcParams = [...jumpArcs];
          for (const [sIdx, eIdx] of segments) {
            // Collect full sample sequence for this arc, extending past window boundaries if open
            const arcTimes = [];
            const arcRes = [];

            // Refine start time (entry into orb). startMs/endMs hold the scan limit when open.
            let startMs;
            let startOpen = false;
            if (sIdx > 0 && Math.abs(residualAtIdx(sIdx - 1)) > orb) {
              const tOut = gridTimes[sIdx - 1];
              const tIn = gridTimes[sIdx];
              const fOut = Math.abs(residualAtIdx(sIdx - 1)) - orb;
              const fIn = Math.abs(residualAtIdx(sIdx)) - orb;
              startMs = refineRoot((ms) => absResidualAtMs(ms) - orb, tOut, tIn, fOut, fIn, HALF_HOUR_MS);
            } else {
              // Walk backward outside window until exiting orb (up to MAX_EXTEND_DAYS)
              let tCurr = gridTimes[sIdx];
              let rCurr = residualAtIdx(sIdx);
              const minLimit = windowStartMs - MAX_EXTEND_DAYS * DAY_MS;
              const backSamples = [];
              let foundBoundary = false;

              while (tCurr > minLimit) {
                const tPrev = Math.max(minLimit, tCurr - extendStepMs);
                const rPrev = residualAtMs(tPrev);
                if (Math.abs(rPrev) > orb) {
                  startMs = refineRoot(
                    (ms) => absResidualAtMs(ms) - orb,
                    tPrev,
                    tCurr,
                    Math.abs(rPrev) - orb,
                    Math.abs(rCurr) - orb,
                    HALF_HOUR_MS
                  );
                  foundBoundary = true;
                  break;
                }
                backSamples.push({ t: tPrev, r: rPrev });
                tCurr = tPrev;
                rCurr = rPrev;
              }
              if (!foundBoundary) {
                startMs = tCurr;
                startOpen = true;
              }
              backSamples.reverse();
              for (const s of backSamples) {
                arcTimes.push(s.t);
                arcRes.push(s.r);
              }
            }

            // Add interior window grid points
            for (let k = sIdx; k <= eIdx; k++) {
              arcTimes.push(gridTimes[k]);
              arcRes.push(residualAtIdx(k));
            }

            // Refine end time (exit from orb)
            let endMs;
            let endOpen = false;
            if (eIdx < gridTimes.length - 1 && Math.abs(residualAtIdx(eIdx + 1)) > orb) {
              const tIn = gridTimes[eIdx];
              const tOut = gridTimes[eIdx + 1];
              const fIn = Math.abs(residualAtIdx(eIdx)) - orb;
              const fOut = Math.abs(residualAtIdx(eIdx + 1)) - orb;
              endMs = refineRoot((ms) => absResidualAtMs(ms) - orb, tIn, tOut, fIn, fOut, HALF_HOUR_MS);
            } else {
              // Walk forward outside window until exiting orb (up to MAX_EXTEND_DAYS)
              let tCurr = gridTimes[eIdx];
              let rCurr = residualAtIdx(eIdx);
              const maxLimit = windowEndMs + MAX_EXTEND_DAYS * DAY_MS;
              let foundBoundary = false;

              while (tCurr < maxLimit) {
                const tNext = Math.min(maxLimit, tCurr + extendStepMs);
                const rNext = residualAtMs(tNext);
                if (Math.abs(rNext) > orb) {
                  endMs = refineRoot(
                    (ms) => absResidualAtMs(ms) - orb,
                    tCurr,
                    tNext,
                    Math.abs(rCurr) - orb,
                    Math.abs(rNext) - orb,
                    HALF_HOUR_MS
                  );
                  foundBoundary = true;
                  break;
                }
                arcTimes.push(tNext);
                arcRes.push(rNext);
                tCurr = tNext;
                rCurr = rNext;
              }
              if (!foundBoundary) {
                endMs = tCurr;
                endOpen = true;
              }
            }

            // Prepend exact start and append exact end to sample list for root detection
            const fullTimes = [startMs, ...arcTimes, endMs];
            const fullRes = [residualAtMs(startMs), ...arcRes, residualAtMs(endMs)];

            // Find ALL exact hits (zero crossings of signed residual) inside this arc
            const exactTimestamps = [];
            for (let k = 0; k < fullTimes.length - 1; k++) {
              const r1 = fullRes[k];
              const r2 = fullRes[k + 1];
              if (Math.abs(r1) >= 30 || Math.abs(r2) >= 30) continue;
              if (r1 === 0) {
                exactTimestamps.push(fullTimes[k]);
              } else if ((r1 > 0 && r2 < 0) || (r1 < 0 && r2 > 0)) {
                const exactMs = refineRoot(residualAtMs, fullTimes[k], fullTimes[k + 1], r1, r2, TEN_MIN_MS);
                // Deduplicate hits within 1 hour
                if (!exactTimestamps.some(prev => Math.abs(prev - exactMs) < HOUR_MS)) {
                  exactTimestamps.push(exactMs);
                }
              }
            }
            exactTimestamps.sort((a, b) => a - b);

            // Determine peakDate and tightest orb reached in the arc
            let peakMs;
            let minOrbDeg;
            let peakFound = true;
            if (exactTimestamps.length > 0) {
              minOrbDeg = 0;
              // Closest exact date to targetDate
              peakMs = exactTimestamps.reduce((best, t) =>
                Math.abs(t - targetUtMs) < Math.abs(best - targetUtMs) ? t : best
              , exactTimestamps[0]);
            } else {
              // Grazing arc (enters orb without crossing exact 0°): refine minimum orb
              let bestIdx = 0;
              let bestAbs = Math.abs(fullRes[0]);
              for (let k = 1; k < fullRes.length; k++) {
                const a = Math.abs(fullRes[k]);
                if (a < bestAbs) {
                  bestAbs = a;
                  bestIdx = k;
                }
              }
              const lo = fullTimes[Math.max(0, bestIdx - 1)];
              const hi = fullTimes[Math.min(fullTimes.length - 1, bestIdx + 1)];
              const minRes = hi > lo ? refineMinimum(absResidualAtMs, lo, hi, HALF_HOUR_MS) : { t: fullTimes[bestIdx], val: bestAbs };
              peakMs = minRes.t;
              minOrbDeg = Math.round(minRes.val * 1000) / 1000;
              // An open arc may tighten further beyond the scan, so its peak is unknown
              peakFound = !startOpen && !endOpen;
            }

            arcParams.push({ startMs, endMs, startOpen, endOpen, exactTimestamps, peakMs, peakFound, minOrbDeg });
          }

          for (const { startMs, endMs, startOpen, endOpen, exactTimestamps, peakMs, peakFound, minOrbDeg } of arcParams) {
            const currentOrbRaw = Math.abs(signedDiff(targetLonNow, targetEclLon));
            const currentOrbDeg = Math.round(currentOrbRaw * 1000) / 1000;
            const activeOnTarget = targetUtMs >= startMs && targetUtMs <= endMs && currentOrbRaw <= orb + 1e-4;

            // Phase relative to targetDate
            let phase;
            if (!activeOnTarget) {
              phase = startMs > targetUtMs ? 'upcoming' : 'recent';
            } else if (peakFound && currentOrbRaw <= Math.min(0.25, orb * 0.2)) {
              phase = 'peak';
            } else {
              // Check if orb is shrinking on targetDate toward peak
              const orbSoon = absResidualAtMs(targetUtMs + HOUR_MS);
              phase = orbSoon < currentOrbRaw ? 'approaching' : 'separating';
            }

            const startDateIso = startOpen ? null : new Date(startMs).toISOString();
            const endDateIso = endOpen ? null : new Date(endMs).toISOString();
            const exactDatesIso = exactTimestamps.map(t => new Date(t).toISOString());
            const peakDateIso = peakFound ? new Date(peakMs).toISOString() : null;
            const durationDays = startOpen || endOpen
              ? null
              : Math.round(((endMs - startMs) / DAY_MS) * 10) / 10;
            const significance = classifySignificance(transitPlanet, aspectDef, natalPt.name);

            const arc = {
              id: `${transitPlanet}-${aspectDef.name}-${natalPt.name}-${startOpen ? 'open' : startDateIso.slice(0, 10)}`,
              transitPlanet,
              aspect: aspectDef.name,
              aspectSymbol: aspectDef.symbol,
              natalPoint: natalPt.name,
              orbDeg: minOrbDeg,
              startDate: startDateIso,
              endDate: endDateIso,
              startOpen,
              endOpen,
              exactDates: exactDatesIso,
              peakDate: peakDateIso,
              phase,
              activeOnTarget,
              currentOrbDeg,
              durationDays,
              significance
            };

            if (natalCusps) {
              // House of the transiting body at the arc's peak (targetDate may be months away).
              // Peak unknown: the house on targetDate if the arc is active then, else null.
              arc.transitHouse = peakFound
                ? getHouseForLongitude(getFrameLonAt(transitPlanet, peakMs), natalCusps)
                : activeOnTarget ? getHouseForLongitude(targetLonNow, natalCusps) : null;
            }

            transitArcs.push(arc);
          }
        }
      }
    }
  }

  // Sort arcs: active on target first, then significance descending, then currentOrbDeg ascending
  transitArcs.sort((a, b) => {
    if (a.activeOnTarget !== b.activeOnTarget) return a.activeOnTarget ? -1 : 1;
    const sigDiff = SIGNIFICANCE_RANK[b.significance] - SIGNIFICANCE_RANK[a.significance];
    if (sigDiff !== 0) return sigDiff;
    return a.currentOrbDeg - b.currentOrbDeg;
  });

  // 3. Active Vimshottari Dasha (Mahadasha / Antardasha / Pratyantardasha + window transitions)
  const dasha = calculateVimshottariSubPeriods(
    natalVedic.positions.moon.nakshatra,
    birthUtMs,
    targetUtMs,
    windowStartMs,
    windowEndMs
  );

  // 4. Human Design Sky & Electromagnetic Transits on targetDate (in requested frame)
  const hdTransitOverlay = calculateHDTransits(natalHD, new Date(targetUtMs), 0, frameOptions);
  const electromagneticChannels = hdTransitOverlay.channelCompletions.filter(
    c => c.type === 'hanging_gate_completion'
  );
  const pureTransitChannels = hdTransitOverlay.channelCompletions.filter(
    c => c.type === 'pure_transit'
  );

  const hdTransits = {
    date: hdTransitOverlay.transitDate,
    skyGates: hdTransitOverlay.transitGates,
    electromagneticChannels,
    pureTransitChannels,
    temporarilyDefinedCenters: hdTransitOverlay.temporarilyDefinedCenters,
    reinforcedGates: hdTransitOverlay.reinforcedGates,
    highlights: hdTransitOverlay.highlights
  };

  // 5. Cross-System Convergence Summary (100% structured astronomical facts)
  const convergence = buildConvergenceSummary(transitArcs, dasha, hdTransits);

  return {
    meta: {
      birthDate,
      birthHour,
      timezone,
      latitude: lat,
      longitude: lon,
      targetDate: targetDateStr,
      targetUtc: new Date(targetUtMs).toISOString(),
      windowStart: new Date(windowStartMs).toISOString(),
      windowEnd: new Date(windowEndMs).toISOString(),
      windowDaysBefore,
      windowDaysAfter,
      orb,
      houseSystem: natalAstro.houses?.system ?? (lat != null && lon != null ? houseSystem : null),
      frame: resolvedFrame
    },
    transitArcs,
    dasha,
    hdTransits,
    convergence,
    summary: {
      activeArcCount: transitArcs.filter(a => a.activeOnTarget).length,
      totalArcCount: transitArcs.length,
      majorArcCount: transitArcs.filter(a => a.significance === 'major').length,
      currentDashaPath: [
        dasha.mahadasha?.lord,
        dasha.antardasha?.lord,
        dasha.pratyantardasha?.lord
      ].filter(Boolean).join(' / '),
      electromagneticChannelCount: electromagneticChannels.length,
      temporarilyDefinedCenterCount: hdTransits.temporarilyDefinedCenters.length,
      convergenceCount: convergence.length
    }
  };
}

/**
 * Detect structured multi-system convergence across active transit arcs,
 * active Vimshottari Dasha lords, and HD electromagnetic/reinforced transits.
 */
function buildConvergenceSummary(transitArcs, dasha, hdTransits) {
  const byPlanet = new Map();

  const addPlanetSignal = (planet, system, detail) => {
    if (!planet) return;
    let entry = byPlanet.get(planet);
    if (!entry) {
      entry = { id: `planet:${planet}`, kind: 'planet', subject: planet, systems: new Set(), signals: [] };
      byPlanet.set(planet, entry);
    }
    entry.systems.add(system);
    entry.signals.push({ system, detail });
  };

  // Active transit arcs on targetDate
  const activeArcs = transitArcs.filter(a => a.activeOnTarget);
  const arcsByHouse = new Map();

  for (const arc of activeArcs) {
    const desc = `${arc.transitPlanet} ${arc.aspect} natal ${arc.natalPoint} (${arc.currentOrbDeg}° orb, ${arc.phase})`;
    addPlanetSignal(arc.transitPlanet, 'astrology_transits', desc);
    if (arc.natalPoint !== arc.transitPlanet) {
      addPlanetSignal(arc.natalPoint, 'astrology_transits', desc);
    }
    if (arc.transitHouse != null) {
      if (!arcsByHouse.has(arc.transitHouse)) arcsByHouse.set(arc.transitHouse, []);
      arcsByHouse.get(arc.transitHouse).push(arc);
    }
  }

  // Active Dasha lords
  const dashaLevels = [
    ['Mahadasha', dasha.mahadasha],
    ['Antardasha', dasha.antardasha],
    ['Pratyantardasha', dasha.pratyantardasha]
  ];
  for (const [level, period] of dashaLevels) {
    if (!period?.lord) continue;
    const planet = DASHA_LORD_TO_PLANET[period.lord];
    if (planet) {
      addPlanetSignal(
        planet,
        'vedic_dasha',
        `Active ${level} lord (${period.lord}, ${period.remainingDays}d remaining)`
      );
    }
  }

  // Human Design sky activations (electromagnetic channel completions & reinforced gates)
  for (const ch of hdTransits.electromagneticChannels) {
    if (ch.transitPlanet) {
      addPlanetSignal(
        ch.transitPlanet,
        'hd_transits',
        `Transit ${ch.transitPlanet} (Gate ${ch.transitGate}) bridges natal Gate ${ch.natalGate} → Channel ${ch.gates.join('-')} (${ch.channel})`
      );
    }
  }
  for (const rg of hdTransits.reinforcedGates) {
    if (rg.transitPlanet) {
      addPlanetSignal(
        rg.transitPlanet,
        'hd_transits',
        `Transit ${rg.transitPlanet} reinforces natal Gate ${rg.gate} (${rg.gateName})`
      );
    }
  }

  const results = [];

  for (const entry of byPlanet.values()) {
    if (entry.systems.size >= 2) {
      results.push({
        id: entry.id,
        kind: entry.kind,
        subject: entry.subject,
        systems: Array.from(entry.systems),
        systemCount: entry.systems.size,
        signals: entry.signals
      });
    }
  }

  // House convergence (2+ active slow transit arcs in the same natal house)
  for (const [house, arcs] of arcsByHouse.entries()) {
    if (arcs.length >= 2) {
      results.push({
        id: `house:${house}`,
        kind: 'house',
        subject: `house_${house}`,
        systems: ['astrology_transits'],
        systemCount: 1,
        signals: arcs.map(a => ({
          system: 'astrology_transits',
          detail: `${a.transitPlanet} ${a.aspect} natal ${a.natalPoint} in House ${house} (${a.currentOrbDeg}° orb)`
        }))
      });
    }
  }

  // Temporarily defined HD center convergence
  if (hdTransits.temporarilyDefinedCenters.length > 0) {
    for (const c of hdTransits.temporarilyDefinedCenters) {
      const bridging = hdTransits.electromagneticChannels.filter(ch => ch.centers.includes(c.center));
      if (bridging.length > 0) {
        results.push({
          id: `center:${c.center}`,
          kind: 'center',
          subject: c.center,
          systems: ['hd_transits'],
          systemCount: 1,
          signals: bridging.map(ch => ({
            system: 'hd_transits',
            detail: `${c.centerName} temporarily defined via Channel ${ch.gates.join('-')} (${ch.channel}, transit ${ch.transitPlanet})`
          }))
        });
      }
    }
  }

  results.sort((a, b) => b.systemCount - a.systemCount || b.signals.length - a.signals.length);
  return results;
}

export default calculateTimingWindows;
