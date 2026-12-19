/**
 * Astrological Transits Calculator
 *
 * Computes planetary positions at a target transit moment (Tropical + optional
 * Sidereal via Lahiri ayanamsa) and finds all major transit-to-natal aspects
 * (conjunction, opposition, trine, square, sextile) with exact orb, exactness
 * (0–1), applying/separating state (sign of the orb's rate of change from the
 * body's signed speed, so retrograde motion is handled), and transit house
 * placement when natal houses are present.
 */

import { calculatePositionsAtUtc, localToUtcMs, getZodiacSign, formatDegree } from './astronomy.js';
import { getHouseForLongitude } from './astrology.js';
import {
  calculateLahiriAyanamsa,
  tropicalToSidereal,
  getRashi,
  getNakshatra,
  formatSiderealDegree
} from './vedic.js';
import { resolveFrame, toFrame, transitFrameOptions } from './ayanamsa.js';
import { validateUtcOffset } from './utils.js';

const HOUR_MS = 3600000;

export const TRANSIT_PLANETS = [
  'sun', 'moon', 'mercury', 'venus', 'mars',
  'jupiter', 'saturn', 'uranus', 'neptune', 'pluto',
  'northNode', 'southNode'
];

export const TRANSIT_ASPECTS = {
  conjunction: { angle: 0, orb: 3, symbol: '☌' },
  opposition: { angle: 180, orb: 3, symbol: '☍' },
  trine: { angle: 120, orb: 3, symbol: '△' },
  square: { angle: 90, orb: 3, symbol: '□' },
  sextile: { angle: 60, orb: 2, symbol: '⚹' }
};

function angularDifference(lon1, lon2) {
  let diff = Math.abs(lon1 - lon2) % 360;
  if (diff > 180) diff = 360 - diff;
  return diff;
}

function signedDelta(lonAfter, lonBefore) {
  let d = ((lonAfter - lonBefore) % 360 + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}

const DATE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?(Z|[+-]\d{2}:?\d{2})?)?$/;

function resolveTransitInstant(transitDate, timezone, transitHour) {
  if (transitDate == null) {
    const now = Date.now();
    return { utMs: now, dateStr: new Date(now).toISOString().slice(0, 10) };
  }
  if (transitDate instanceof Date) {
    const utMs = transitDate.getTime();
    if (!Number.isFinite(utMs)) throw new RangeError('Invalid transitDate Date instance');
    return { utMs, dateStr: transitDate.toISOString().slice(0, 10) };
  }
  if (typeof transitDate === 'string') {
    const m = DATE_RE.exec(transitDate.trim());
    if (!m) {
      throw new RangeError(`Invalid transitDate "${transitDate}": use YYYY-MM-DD (month/day may be unpadded) or YYYY-MM-DDTHH:MM[:SS][Z|±HH:MM]`);
    }
    const year = +m[1];
    const month = +m[2];
    const day = +m[3];
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth) {
      throw new RangeError(`Invalid transitDate "${transitDate}": no such calendar date`);
    }
    // transitDate reports the calendar date as written (local to the caller)
    const dateStr = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    if (m[4] != null && (+m[4] >= 24 || +m[5] >= 60 || +(m[6] ?? 0) >= 60)) {
      throw new RangeError(`Invalid transitDate "${transitDate}": time out of range`);
    }
    if (m[7]) {
      // Explicit offset or Z: the string names an exact instant
      if (m[7] !== 'Z' && (+m[7].slice(1, 3) > 14 || +m[7].slice(-2) >= 60)) {
        throw new RangeError(`Invalid transitDate "${transitDate}": UTC offset out of range`);
      }
      const off = m[7] === 'Z' ? 0
        : (m[7][0] === '-' ? -1 : 1) * (+m[7].slice(1, 3) + +m[7].slice(-2) / 60);
      if (off < -12 || off > 14) {
        throw new RangeError(`Invalid transitDate "${transitDate}": UTC offset must be between -12:00 and +14:00`);
      }
      const h = +m[4] + +m[5] / 60 + (m[6] ? +m[6] / 3600 : 0);
      return { utMs: localToUtcMs(year, month, day, h, off), dateStr };
    }
    // No offset: local wall time at `timezone`, never the host's zone
    const hour = m[4] != null ? +m[4] + +m[5] / 60 + (m[6] ? +m[6] / 3600 : 0) : (transitHour ?? 12);
    if (typeof hour !== 'number' || !Number.isFinite(hour) || hour < 0 || hour >= 24) {
      throw new RangeError(`Invalid transitHour ${JSON.stringify(hour)}: use a decimal hour from 0 to under 24`);
    }
    return { utMs: localToUtcMs(year, month, day, hour, timezone), dateStr };
  }
  throw new TypeError('transitDate must be a Date, YYYY-MM-DD / ISO string, or null/undefined');
}

function extractNatalPoints(natalChart) {
  const points = {};
  if (!natalChart || typeof natalChart !== 'object') return points;

  if (natalChart.sun?.longitude != null) points.sun = natalChart.sun.longitude;
  if (natalChart.moon?.longitude != null) points.moon = natalChart.moon.longitude;

  if (natalChart.planets && typeof natalChart.planets === 'object') {
    for (const name of ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto']) {
      if (natalChart.planets[name]?.longitude != null) {
        points[name] = natalChart.planets[name].longitude;
      }
    }
  }

  if (natalChart.nodes?.north?.longitude != null) points.northNode = natalChart.nodes.north.longitude;
  if (natalChart.nodes?.south?.longitude != null) points.southNode = natalChart.nodes.south.longitude;

  const ascLon = natalChart.houses?.ascendant?.longitude
    ?? (natalChart.rising?.accurate ? natalChart.rising.longitude : null);
  if (ascLon != null) points.ascendant = ascLon;

  const mcLon = natalChart.houses?.midheaven?.longitude ?? natalChart.midheaven?.longitude ?? null;
  if (mcLon != null) points.midheaven = mcLon;

  return points;
}

/**
 * Calculate astrological transits against a natal Western astrology chart.
 *
 * @param {object} natalAstrologyChart - Result from calculateAstrology()
 * @param {Date|string} [transitDate=new Date()] - Target transit: Date, YYYY-MM-DD (local noon or
 *   options.transitHour), YYYY-MM-DDTHH:MM[:SS] (local time at `timezone`), or with Z/±HH:MM (exact instant).
 *   Result `transitDate` is the date as written; for Date input, the UTC date.
 * @param {number} [timezone=0] - UTC offset in hours (null = 0), used for date strings without Z/±HH:MM
 * @param {object} [options={}]
 * @param {number} [options.transitHour=12] - Decimal local hour when transitDate is a date only (a time in the string wins)
 * @param {boolean} [options.includeSidereal=false] - Include Lahiri Sidereal longitude/Rashi/Nakshatra
 * @param {string[]} [options.transitPlanets] - Subset of transiting bodies to include
 * @param {string[]} [options.natalPoints] - Subset of natal points to check aspects against
 * @param {number|object} [options.orbs] - Custom orb (number for all aspects, or map by aspect name)
 * @returns {object} Structured transit positions, aspects, and summary
 */
export function calculateAstrologyTransits(
  natalAstrologyChart,
  transitDate = new Date(),
  timezone = 0,
  options = {}
) {
  const {
    transitHour,
    includeSidereal = false,
    transitPlanets = TRANSIT_PLANETS,
    natalPoints: requestedNatalPoints = null,
    orbs = null,
    frame,
    ayanamsa: ayanamsaOpt
  } = options || {};

  const tz = validateUtcOffset(timezone, 'timezone');
  const { utMs, dateStr } = resolveTransitInstant(transitDate, tz, transitHour);

  // Evaluate at t and t + 1 hour for each body's signed speed (retrograde, applying)
  const posNow = calculatePositionsAtUtc(utMs);
  const posNext = calculatePositionsAtUtc(utMs + HOUR_MS);

  // Resolve zodiac frame (explicit option overrides natal chart frame; default tropical)
  // Transits follow the natal chart's frame; an explicit different frame throws.
  const effectiveFrameOpt = transitFrameOptions(natalAstrologyChart?.meta?.frame, { frame, ayanamsa: ayanamsaOpt });
  const resolvedFrame = resolveFrame(effectiveFrameOpt, posNow.julianDay, { offsetAt: 'transit' });
  const frameOffset = resolvedFrame.offsetDeg;

  const ayanamsa = includeSidereal ? calculateLahiriAyanamsa(posNow.julianDay) : null;
  const natalCusps = natalAstrologyChart?.houses?.cusps?.length === 12
    ? natalAstrologyChart.houses.cusps
    : null;

  // Build transit planetary positions
  const positions = {};
  for (const planet of transitPlanets) {
    const nowP = posNow[planet];
    const nextP = posNext[planet];
    if (!nowP || nowP.longitude == null) continue;

    const delta = nextP ? signedDelta(nextP.longitude, nowP.longitude) : 0;
    const frameLon = toFrame(nowP.longitude, frameOffset);
    const entry = {
      longitude: frameLon,
      tropicalLongitude: nowP.longitude,
      sign: getZodiacSign(frameLon),
      degree: formatDegree(frameLon),
      retrograde: delta < 0
    };

    if (natalCusps) {
      entry.transitHouse = getHouseForLongitude(frameLon, natalCusps);
    }

    if (includeSidereal) {
      const sidLon = tropicalToSidereal(nowP.longitude, ayanamsa);
      const rashi = getRashi(sidLon);
      const nakshatra = getNakshatra(sidLon);
      entry.sidereal = {
        longitude: sidLon,
        rashi: rashi.name,
        westernSign: rashi.westernName,
        degree: formatSiderealDegree(sidLon),
        nakshatra: nakshatra.name,
        pada: nakshatra.pada
      };
    }

    positions[planet] = entry;
  }

  // Extract natal points
  const allNatalPoints = extractNatalPoints(natalAstrologyChart);
  const natalEntries = requestedNatalPoints
    ? Object.entries(allNatalPoints).filter(([name]) => requestedNatalPoints.includes(name))
    : Object.entries(allNatalPoints);

  // Resolve orb per aspect
  const getMaxOrb = (aspectName, defaultOrb) => {
    if (typeof orbs === 'number') return orbs;
    if (orbs && typeof orbs === 'object' && orbs[aspectName] != null) return orbs[aspectName];
    return defaultOrb;
  };

  // Compute all major transit-to-natal aspects
  const aspects = [];
  for (const [transitPlanet, tData] of Object.entries(positions)) {
    const tLonNow = tData.longitude;
    const tTropNow = tData.tropicalLongitude;
    const speed = signedDelta(posNext[transitPlanet]?.longitude ?? tTropNow, tTropNow); // °/h (frame-independent)

    for (const [natalPlanet, nLon] of natalEntries) {
      const diffNow = angularDifference(tLonNow, nLon);

      for (const [aspectName, def] of Object.entries(TRANSIT_ASPECTS)) {
        const maxOrb = getMaxOrb(aspectName, def.orb);
        const orbNow = Math.abs(diffNow - def.angle);
        if (orbNow > maxOrb) continue;

        // Applying when the orb is shrinking right now: d(orb)/dt from the
        // signed separation and the transiting body's speed. A finite +1 h
        // orb comparison mislabels fast bodies that pass exact within the hour.
        const sep = signedDelta(tLonNow, nLon); // transit − natal, (−180, 180]
        const dev = Math.abs(sep) - def.angle;   // signed orb
        const applying = dev !== 0 && Math.sign(dev) * Math.sign(sep || 1) * speed < 0;
        const exactness = maxOrb > 0
          ? Math.round(Math.max(0, Math.min(1, 1 - orbNow / maxOrb)) * 1000) / 1000
          : 1;

        const aspectEntry = {
          transitPlanet,
          natalPlanet,
          aspect: aspectName,
          symbol: def.symbol,
          angle: def.angle,
          orb: Math.round(orbNow * 1000) / 1000,
          exactness,
          applying
        };

        if (tData.transitHouse != null) {
          aspectEntry.transitHouse = tData.transitHouse;
        }

        aspects.push(aspectEntry);
      }
    }
  }

  // Tightest aspects first
  aspects.sort((a, b) => a.orb - b.orb);

  const result = {
    transitDate: dateStr,
    transitUtc: new Date(utMs).toISOString(),
    julianDay: posNow.julianDay,
    meta: {
      frame: resolvedFrame.meta
    },
    positions,
    aspects,
    summary: {
      totalAspects: aspects.length,
      applyingCount: aspects.filter(a => a.applying).length,
      separatingCount: aspects.filter(a => !a.applying).length,
      tightestAspect: aspects[0] || null
    }
  };

  if (includeSidereal) {
    result.ayanamsa = Math.round(ayanamsa * 10000) / 10000;
  }

  return result;
}

export default calculateAstrologyTransits;
