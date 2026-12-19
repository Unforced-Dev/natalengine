/**
 * Astro Cartography Calculator
 *
 * Calculates planetary lines across the globe showing locations where
 * each planet is angular (conjunct ASC, DSC, MC, or IC).
 *
 * For a given birth moment, this finds all locations on Earth where:
 * - MC lines: Planet's ecliptic longitude = local Midheaven
 * - IC lines: Planet's ecliptic longitude = local IC (MC + 180°)
 * - ASC lines: Planet's ecliptic longitude = local Ascendant
 * - DSC lines: Planet's ecliptic longitude = local Descendant (ASC + 180°)
 *
 * Zodiac Invariance:
 * Astrocartography lines (MC, IC, ASC, DSC) are physical horizon and meridian
 * curves on Earth determined by each planet's celestial position relative to
 * Greenwich Sidereal Time. They are strictly invariant to Tropical vs Sidereal
 * zodiac labels (subtracting an ayanamsa shifts both planet and angle equally),
 * so one calculation serves both Western Tropical and Vedic/Sidereal profiles.
 *
 * Reference: https://www.astro.com/astrowiki/en/Astrocartography
 */

import {
  calculateBirthPositions,
  calculateAscendant,
  calculateMidheaven,
  calculateGMST,
  calculateLST,
  obliquityOfDate,
  dateToJulianDay
} from './astronomy.js';
import { parseDateComponents } from './utils.js';

// Constants
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

// Planet display info for lines
const PLANET_INFO = {
  sun: { name: 'Sun', symbol: '☉', color: '#f59e0b' },
  moon: { name: 'Moon', symbol: '☽', color: '#64748b' },
  mercury: { name: 'Mercury', symbol: '☿', color: '#8b5cf6' },
  venus: { name: 'Venus', symbol: '♀', color: '#ec4899' },
  mars: { name: 'Mars', symbol: '♂', color: '#ef4444' },
  jupiter: { name: 'Jupiter', symbol: '♃', color: '#3b82f6' },
  saturn: { name: 'Saturn', symbol: '♄', color: '#6b7280' },
  uranus: { name: 'Uranus', symbol: '♅', color: '#06b6d4' },
  neptune: { name: 'Neptune', symbol: '♆', color: '#8b5cf6' },
  pluto: { name: 'Pluto', symbol: '♇', color: '#78716c' }
};

// Angle types with meanings
const ANGLE_INFO = {
  MC: {
    name: 'Midheaven',
    abbreviation: 'MC',
    meaning: 'Career visibility, public recognition, authority'
  },
  IC: {
    name: 'Imum Coeli',
    abbreviation: 'IC',
    meaning: 'Home, roots, private life, emotional foundations'
  },
  ASC: {
    name: 'Ascendant',
    abbreviation: 'ASC',
    meaning: 'Personal presence, identity expression, new beginnings'
  },
  DSC: {
    name: 'Descendant',
    abbreviation: 'DSC',
    meaning: 'Relationships, partnerships, others\' perception'
  }
};

/**
 * Normalize angle to 0-360 degrees
 */
function normalizeAngle(angle) {
  angle = angle % 360;
  if (angle < 0) angle += 360;
  return angle;
}

/**
 * Calculate the longitude where a planet's ecliptic longitude equals the local MC
 *
 * For MC/IC lines, the solution is direct:
 * MC = atan(tan(LST) / cos(obliquity))
 *
 * Given a target MC (planet's longitude), solve for LST, then longitude.
 *
 * @param {number} planetLongitude - Planet's ecliptic longitude
 * @param {number} gst - Greenwich apparent sidereal time (degrees)
 * @returns {number} Geographic longitude where planet is on MC
 */
function findMCLongitude(planetLongitude, gst, obliquity) {
  // MC = atan2(sin(LST), cos(LST) * cos(obliquity))
  // We need to find LST such that MC = planetLongitude
  //
  // Let MC = planet longitude (in radians)
  // tan(MC) = sin(LST) / (cos(LST) * cos(obliquity))
  // tan(MC) * cos(obliquity) = tan(LST)
  // LST = atan(tan(MC) * cos(obliquity))

  const mcRad = planetLongitude * DEG_TO_RAD;
  const oblRad = obliquity * DEG_TO_RAD;

  // Calculate the LST that produces this MC
  // Using atan2 for proper quadrant handling
  const tanMC = Math.tan(mcRad);
  const lst = Math.atan(tanMC * Math.cos(oblRad)) * RAD_TO_DEG;

  // Adjust for correct quadrant (MC should be in same semicircle as LST)
  let adjustedLst = lst;

  // Determine which quadrant the planet is in
  const quadrant = Math.floor(planetLongitude / 90);
  const lstQuadrant = Math.floor(normalizeAngle(adjustedLst) / 90);

  // Adjust LST to match the correct quadrant pair
  if (quadrant === 1 || quadrant === 2) {
    if (lstQuadrant === 0 || lstQuadrant === 3) {
      adjustedLst += 180;
    }
  } else {
    if (lstQuadrant === 1 || lstQuadrant === 2) {
      adjustedLst += 180;
    }
  }

  adjustedLst = normalizeAngle(adjustedLst);

  // Geographic longitude = LST - GST
  let geoLon = adjustedLst - gst;

  // Normalize to -180 to 180
  if (geoLon > 180) geoLon -= 360;
  if (geoLon < -180) geoLon += 360;

  return geoLon;
}

/**
 * Find latitude where a planet is on the Ascendant at a given longitude
 *
 * The Ascendant formula:
 * tan(ASC) = cos(RAMC) / -(sin(ε) * tan(φ) + cos(ε) * sin(RAMC))
 *
 * Given ASC (planet longitude) and RAMC (LST), solve for φ (latitude).
 *
 * @param {number} planetLongitude - Planet's ecliptic longitude (target ASC)
 * @param {number} lst - Local Sidereal Time at the test longitude
 * @returns {number|null} Latitude where planet is on ASC, or null if no solution
 */
function findASCLatitude(planetLongitude, lst, obliquity) {
  const ascRad = planetLongitude * DEG_TO_RAD;
  const lstRad = lst * DEG_TO_RAD;
  const oblRad = obliquity * DEG_TO_RAD;

  // Horizon condition:
  // cos(LST) * cos(λ) + cos(ε) * sin(LST) * sin(λ) + sin(ε) * sin(λ) * tan(φ) = 0
  // Solved via sin/cos (avoids tan(λ) overflow near solstices 90° / 270°).
  const sinASC = Math.sin(ascRad);
  const cosASC = Math.cos(ascRad);
  const sinObl = Math.sin(oblRad);
  const cosObl = Math.cos(oblRad);
  const sinLST = Math.sin(lstRad);
  const cosLST = Math.cos(lstRad);

  const denom = sinASC * sinObl;
  if (Math.abs(denom) < 1e-10) {
    return null;
  }

  const tanPhi = -(cosLST * cosASC + cosObl * sinLST * sinASC) / denom;

  // Check if solution is valid (latitude must be -90 to 90)
  if (!isFinite(tanPhi)) {
    return null;
  }

  const lat = Math.atan(tanPhi) * RAD_TO_DEG;
  if (lat > 90 || lat < -90) {
    return null;
  }

  // Verify the solution is on the eastern (rising / ASC) horizon, not DSC.
  // For a given (LST, λ), tan(φ) is unique; negating lat does not swap
  // rising/setting. If MC-corrected ASC is opposite λ, λ is setting here.
  const calcASC = calculateAscendantDirect(lst, lat, obliquity);
  let diff = Math.abs(normalizeAngle(calcASC) - normalizeAngle(planetLongitude));
  if (diff > 180) diff = 360 - diff;

  if (diff > 1) {
    return null;
  }

  return lat;
}

/**
 * Calculate Midheaven directly from LST and obliquity
 */
function calculateMidheavenDirect(lst, obliquity) {
  const lstRad = lst * DEG_TO_RAD;
  const oblRad = obliquity * DEG_TO_RAD;
  return normalizeAngle(Math.atan2(Math.sin(lstRad), Math.cos(lstRad) * Math.cos(oblRad)) * RAD_TO_DEG);
}

/**
 * Calculate Ascendant directly from LST and latitude
 */
function calculateAscendantDirect(lst, latitude, obliquity) {
  const lstRad = lst * DEG_TO_RAD;
  const latRad = latitude * DEG_TO_RAD;
  const oblRad = obliquity * DEG_TO_RAD;

  const y = Math.cos(lstRad);
  const x = -(Math.sin(oblRad) * Math.tan(latRad) + Math.cos(oblRad) * Math.sin(lstRad));

  let asc = Math.atan2(y, x) * RAD_TO_DEG;
  asc = normalizeAngle(asc);

  // MC-based correction: ASC must be within 180° following MC in zodiacal order
  // (mirrors astronomy.js calculateAscendant so polar latitudes never swap ASC/DSC).
  const mc = calculateMidheavenDirect(lst, obliquity);
  if (normalizeAngle(asc - mc) > 180) {
    asc = normalizeAngle(asc + 180);
  }

  return asc;
}

/**
 * Sample a rising horizon (ASC) curve by latitude for near-equinox longitudes
 * where the curve runs almost vertically along a meridian.
 */
function sampleHorizonByLatitude(targetLongitude, gst, obliquity) {
  const lamRad = targetLongitude * DEG_TO_RAD;
  const oblRad = obliquity * DEG_TO_RAD;
  const sinDec = Math.sin(oblRad) * Math.sin(lamRad);
  const cosDec = Math.hypot(Math.cos(lamRad), Math.cos(oblRad) * Math.sin(lamRad));
  const ra = normalizeAngle(Math.atan2(Math.cos(oblRad) * Math.sin(lamRad), Math.cos(lamRad)) * RAD_TO_DEG);
  const tanDec = sinDec / cosDec;
  const maxLat = Math.min(80, 90 - Math.asin(Math.min(1, Math.abs(sinDec))) * RAD_TO_DEG);

  const points = [];
  for (let lat = -80; lat <= 80; lat += 2) {
    if (Math.abs(lat) > maxLat) continue;
    const ratio = -Math.tan(lat * DEG_TO_RAD) * tanDec;
    if (Math.abs(ratio) > 1) continue;

    // Rising horizon: hour angle H in [-180°, 0°], so sin(H) <= 0 (dAlt/dt >= 0).
    const hourAngle = -Math.acos(ratio) * RAD_TO_DEG;
    const lst = normalizeAngle(ra + hourAngle);
    let lon = lst - gst;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;

    points.push({ lat, lon });
  }

  return points;
}

/**
 * Calculate MC/IC line points for a planet
 *
 * MC lines are meridians (constant longitude) - they run pole to pole.
 *
 * @param {number} planetLongitude - Planet's ecliptic longitude
 * @param {number} gst - Greenwich apparent sidereal time at birth (degrees)
 * @param {string} angleType - 'MC' or 'IC'
 * @returns {Object} Line data with points
 */
function calculateMeridianLine(planetLongitude, gst, angleType, obliquity) {
  // For IC, add 180° to the planet longitude
  const targetLongitude = angleType === 'IC'
    ? normalizeAngle(planetLongitude + 180)
    : planetLongitude;

  // Find the geographic longitude where this planet is on MC
  const geoLon = findMCLongitude(targetLongitude, gst, obliquity);

  // MC/IC lines run from pole to pole at constant longitude
  const points = [];
  for (let lat = -85; lat <= 85; lat += 5) {
    points.push({ lat, lon: geoLon });
  }

  return {
    type: 'meridian',
    longitude: geoLon,
    points
  };
}

/**
 * Calculate ASC/DSC line points for a planet
 *
 * ASC lines are curves that vary by latitude.
 *
 * @param {number} planetLongitude - Planet's ecliptic longitude
 * @param {number} gst - Greenwich apparent sidereal time at birth (degrees)
 * @param {string} angleType - 'ASC' or 'DSC'
 * @returns {Object} Line data with points
 */
function calculateHorizonLine(planetLongitude, gst, angleType, obliquity) {
  // For DSC, add 180° to the planet longitude
  const targetLongitude = angleType === 'DSC'
    ? normalizeAngle(planetLongitude + 180)
    : planetLongitude;

  const points = [];

  // Scan across all longitudes to find where ASC = planet longitude
  for (let lon = -180; lon <= 180; lon += 2) {
    // Calculate LST at this longitude
    const lst = normalizeAngle(gst + lon);

    // Find latitude where ASC equals target
    const lat = findASCLatitude(targetLongitude, lst, obliquity);

    if (lat !== null && lat >= -80 && lat <= 80) {
      points.push({ lat, lon });
    }
  }

  // Near equinox (target longitude ≈ 0° or 180°), the horizon curve runs almost
  // vertically along a meridian, so a 2° longitude scan misses it or leaves large
  // vertical gaps. Sample directly by latitude using the exact hour-angle equation.
  if (points.length < 10) {
    return {
      type: 'curve',
      points: sampleHorizonByLatitude(targetLongitude, gst, obliquity)
    };
  }

  // Sort points by longitude for proper line drawing
  points.sort((a, b) => a.lon - b.lon);

  return {
    type: 'curve',
    points
  };
}

/**
 * Calculate all planetary lines for a birth chart
 *
 * @param {string} birthDate - Birth date in YYYY-MM-DD format
 * @param {number} birthHour - Birth hour in decimal (e.g., 14.5 for 2:30 PM)
 * @param {number} timezone - UTC offset in hours
 * @param {Object} options - Optional settings
 * @param {string[]} options.planets - Which planets to include (default: all)
 * @param {string[]} options.angles - Which angles to include (default: all)
 * @param {number} options.orb - Orb for considering a planet "angular" (default: 1°)
 * @returns {Object} Astro cartography data with all lines
 */
export function calculateAstroCartography(birthDate, birthHour = 12, timezone = 0, options = {}) {
  const {
    planets = Object.keys(PLANET_INFO),
    angles = ['MC', 'IC', 'ASC', 'DSC'],
    orb = 1
  } = options;

  const { year, month, day } = parseDateComponents(birthDate);

  // Get planetary positions at birth
  const positions = calculateBirthPositions(year, month, day, birthHour, timezone);

  const jd = positions.julianDay;

  // Same frame as the natal angles (astronomy.js): apparent sidereal time and
  // true obliquity of date, so a planet on the natal MC sits on its MC line.
  const gmst = calculateGMST(jd);
  const gast = calculateLST(jd, 0);
  const obliquity = obliquityOfDate(jd);

  const lines = [];

  // Calculate lines for each planet
  for (const planetKey of planets) {
    const planetPos = positions[planetKey];
    if (!planetPos || planetPos.longitude === undefined) continue;

    const planetInfo = PLANET_INFO[planetKey];
    const planetLon = planetPos.longitude;

    // MC line
    if (angles.includes('MC')) {
      const mcLine = calculateMeridianLine(planetLon, gast, 'MC', obliquity);
      lines.push({
        planet: planetKey,
        planetName: planetInfo.name,
        planetSymbol: planetInfo.symbol,
        planetColor: planetInfo.color,
        angle: 'MC',
        angleName: ANGLE_INFO.MC.name,
        angleAbbr: 'MC',
        ...mcLine,
        meaning: `${planetInfo.name} on Midheaven: ${ANGLE_INFO.MC.meaning}`,
        interpretation: getPlanetAngleMeaning(planetKey, 'MC')
      });
    }

    // IC line
    if (angles.includes('IC')) {
      const icLine = calculateMeridianLine(planetLon, gast, 'IC', obliquity);
      lines.push({
        planet: planetKey,
        planetName: planetInfo.name,
        planetSymbol: planetInfo.symbol,
        planetColor: planetInfo.color,
        angle: 'IC',
        angleName: ANGLE_INFO.IC.name,
        angleAbbr: 'IC',
        ...icLine,
        meaning: `${planetInfo.name} on IC: ${ANGLE_INFO.IC.meaning}`,
        interpretation: getPlanetAngleMeaning(planetKey, 'IC')
      });
    }

    // ASC line
    if (angles.includes('ASC')) {
      const ascLine = calculateHorizonLine(planetLon, gast, 'ASC', obliquity);
      lines.push({
        planet: planetKey,
        planetName: planetInfo.name,
        planetSymbol: planetInfo.symbol,
        planetColor: planetInfo.color,
        angle: 'ASC',
        angleName: ANGLE_INFO.ASC.name,
        angleAbbr: 'ASC',
        ...ascLine,
        meaning: `${planetInfo.name} rising: ${ANGLE_INFO.ASC.meaning}`,
        interpretation: getPlanetAngleMeaning(planetKey, 'ASC')
      });
    }

    // DSC line
    if (angles.includes('DSC')) {
      const dscLine = calculateHorizonLine(planetLon, gast, 'DSC', obliquity);
      lines.push({
        planet: planetKey,
        planetName: planetInfo.name,
        planetSymbol: planetInfo.symbol,
        planetColor: planetInfo.color,
        angle: 'DSC',
        angleName: ANGLE_INFO.DSC.name,
        angleAbbr: 'DSC',
        ...dscLine,
        meaning: `${planetInfo.name} setting: ${ANGLE_INFO.DSC.meaning}`,
        interpretation: getPlanetAngleMeaning(planetKey, 'DSC')
      });
    }
  }

  // Find parans (line crossings)
  const parans = findParans(lines, orb);

  return {
    birthInfo: {
      date: birthDate,
      time: birthHour,
      timezone,
      julianDay: jd,
      gmst,
      gast,
      obliquity
    },
    positions: {
      sun: positions.sun,
      moon: positions.moon,
      mercury: positions.mercury,
      venus: positions.venus,
      mars: positions.mars,
      jupiter: positions.jupiter,
      saturn: positions.saturn,
      uranus: positions.uranus,
      neptune: positions.neptune,
      pluto: positions.pluto
    },
    lines,
    parans,
    lineCount: lines.length,
    meta: {
      frame: {
        zodiac: 'n/a',
        reason: 'angles are frame-independent'
      }
    },
    referenceFrame: {
      zodiacInvariant: true,
      explanation: 'MC/IC (meridian) and ASC/DSC (horizon) lines are physical Earth-sky curves determined by planetary positions and Greenwich Sidereal Time. They are invariant to Tropical vs Sidereal zodiac labels.'
    },
    note: 'Lines show where each planet is angular (on ASC, DSC, MC, or IC) at the birth moment; physical curves are invariant to Tropical vs Sidereal zodiac labels'
  };
}

function wrappedLonDiff(lon1, lon2) {
  let d = Math.abs(lon1 - lon2);
  if (d > 180) d = 360 - d;
  return d;
}

function wrappedLonMidpoint(lon1, lon2) {
  let d = lon2 - lon1;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  let mid = lon1 + d / 2;
  if (mid > 180) mid -= 360;
  if (mid < -180) mid += 360;
  return mid;
}

/**
 * Find parans - locations where two planetary lines cross.
 * Deduplicates crossings so the same planet pair + angle pair never emits
 * duplicate crossing records within epsilon.
 *
 * @param {Array} lines - All calculated planetary lines
 * @param {number} orb - Orb for considering lines as crossing
 * @returns {Array} Paran crossings
 */
function findParans(lines, orb = 1) {
  const parans = [];
  const checked = new Set();
  const dedupeEpsilon = Math.max(5, orb * 5);

  // Compare each line with others
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const line1 = lines[i];
      const line2 = lines[j];

      // Skip same planet
      if (line1.planet === line2.planet) continue;

      // Order-independent canonical key for planet pair + angle pair
      const a = `${line1.planet}:${line1.angle}`;
      const b = `${line2.planet}:${line2.angle}`;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (checked.has(key)) continue;
      checked.add(key);

      // Find deduplicated intersections for this pair
      const crossings = findLineCrossings(line1, line2, orb, dedupeEpsilon);

      for (const crossing of crossings) {
        parans.push({
          planet1: line1.planet,
          planet1Name: line1.planetName,
          planet1Symbol: line1.planetSymbol,
          angle1: line1.angle,
          planet2: line2.planet,
          planet2Name: line2.planetName,
          planet2Symbol: line2.planetSymbol,
          angle2: line2.angle,
          lat: crossing.lat,
          lon: crossing.lon,
          interpretation: getParanMeaning(line1.planet, line1.angle, line2.planet, line2.angle)
        });
      }
    }
  }

  return parans;
}

/**
 * Find where two lines cross (deduplicated within `epsilon` degrees).
 */
function findLineCrossings(line1, line2, orb, epsilon = Math.max(5, orb * 5)) {
  const crossings = [];

  // Two meridian lines (MC/IC): constant longitude; at most one alignment
  if (line1.type === 'meridian' && line2.type === 'meridian') {
    if (wrappedLonDiff(line1.longitude, line2.longitude) < orb) {
      crossings.push({ lat: 0, lon: wrappedLonMidpoint(line1.longitude, line2.longitude) });
    }
    return crossings;
  }

  // Meridian + horizon curve: single-valued lat(lon), so at most ONE crossing
  if (line1.type === 'meridian' || line2.type === 'meridian') {
    const meridian = line1.type === 'meridian' ? line1 : line2;
    const curve = line1.type === 'curve' ? line1 : line2;

    let bestPoint = null;
    let bestLonDiff = Infinity;
    let bestIdx = -1;

    for (let idx = 0; idx < curve.points.length; idx++) {
      const point = curve.points[idx];
      const diff = wrappedLonDiff(point.lon, meridian.longitude);
      if (diff < orb * 2 && diff < bestLonDiff) {
        bestLonDiff = diff;
        bestPoint = point;
        bestIdx = idx;
      }
    }

    if (bestPoint) {
      let crossingLat = bestPoint.lat;
      // Interpolate linearly with an adjacent bracketing point when available
      for (const neighborIdx of [bestIdx - 1, bestIdx + 1]) {
        const neighbor = curve.points[neighborIdx];
        if (!neighbor) continue;
        const span = wrappedLonDiff(bestPoint.lon, neighbor.lon);
        if (span > 0 && span <= 4) {
          const dBest = bestLonDiff;
          const dNeighbor = wrappedLonDiff(neighbor.lon, meridian.longitude);
          if (Math.abs((dBest + dNeighbor) - span) < 1e-6) {
            const t = dBest / span;
            crossingLat = bestPoint.lat + (neighbor.lat - bestPoint.lat) * t;
            break;
          }
        }
      }
      crossings.push({ lat: crossingLat, lon: meridian.longitude });
    }
    return crossings;
  }

  // Two horizon curves: both are sampled on the same 2° longitude grid.
  // True crossings occur where diff(lon) = lat1(lon) - lat2(lon) changes sign
  // (or at an isolated near-tangent minimum within orb * 2). Two horizon curves
  // on a sphere intersect at most twice (~180° apart).
  const line2ByLon = new Map();
  for (const p of line2.points) {
    line2ByLon.set(p.lon, p.lat);
  }

  const shared = [];
  for (const p1 of line1.points) {
    const lat2 = line2ByLon.get(p1.lon);
    if (lat2 !== undefined) {
      shared.push({ lon: p1.lon, lat1: p1.lat, lat2, diff: p1.lat - lat2 });
    }
  }

  const candidates = [];
  for (let i = 0; i < shared.length; i++) {
    const cur = shared[i];
    const next = shared[(i + 1) % shared.length];
    if (!next || cur === next) continue;

    const lonStep = wrappedLonDiff(cur.lon, next.lon);
    // Skip gaps or polar asymptote jumps
    if (lonStep > 4) continue;
    if (Math.abs(cur.lat1 - next.lat1) > 40 || Math.abs(cur.lat2 - next.lat2) > 40) continue;

    if (cur.diff === 0) {
      candidates.push({ lat: cur.lat1, lon: cur.lon, dist: 0 });
    } else if ((cur.diff > 0 && next.diff < 0) || (cur.diff < 0 && next.diff > 0)) {
      const t = Math.abs(cur.diff) / (Math.abs(cur.diff) + Math.abs(next.diff));
      const lat = cur.lat1 + (next.lat1 - cur.lat1) * t;
      let dLon = next.lon - cur.lon;
      if (dLon > 180) dLon -= 360;
      if (dLon < -180) dLon += 360;
      let lon = cur.lon + dLon * t;
      if (lon > 180) lon -= 360;
      if (lon < -180) lon += 360;
      candidates.push({ lat, lon, dist: 0 });
    }
  }

  // Fallback for nearly-tangent / conjunct curves that come within orb*2 without crossing
  if (candidates.length === 0 && shared.length > 0) {
    let best = null;
    for (const s of shared) {
      const absDiff = Math.abs(s.diff);
      if (absDiff < orb * 2 && (!best || absDiff < best.dist)) {
        best = { lat: (s.lat1 + s.lat2) / 2, lon: s.lon, dist: absDiff };
      }
    }
    if (best) candidates.push(best);
  }

  candidates.sort((a, b) => a.dist - b.dist);

  const curveEpsilon = Math.max(epsilon, 15);
  for (const cand of candidates) {
    const isDuplicate = crossings.some(c =>
      Math.hypot(c.lat - cand.lat, wrappedLonDiff(c.lon, cand.lon)) < curveEpsilon
    );
    if (!isDuplicate) {
      crossings.push({ lat: cand.lat, lon: cand.lon });
    }
  }

  return crossings;
}

/**
 * Get interpretation for a planet on an angle
 */
function getPlanetAngleMeaning(planet, angle) {
  const meanings = {
    sun: {
      MC: 'Strong career visibility, leadership roles, public recognition',
      IC: 'Deep connection to home and roots, family-centered identity',
      ASC: 'Radiant personal presence, vitality, natural leadership',
      DSC: 'Attracting powerful partners, relationships illuminate you'
    },
    moon: {
      MC: 'Public nurturing role, emotional connection with masses',
      IC: 'Deep emotional roots, strong family bonds, feeling at home',
      ASC: 'Emotionally open, nurturing presence, intuitive connections',
      DSC: 'Seeking emotional security in relationships, caring partners'
    },
    mercury: {
      MC: 'Career in communication, teaching, or commerce',
      IC: 'Intellectual home environment, family communication',
      ASC: 'Quick-witted presence, communicative personality',
      DSC: 'Mental connection in partnerships, articulate partners'
    },
    venus: {
      MC: 'Career in arts, beauty, or relationships; charm in public',
      IC: 'Beautiful home, harmonious family, aesthetic roots',
      ASC: 'Attractive presence, grace, ease in social situations',
      DSC: 'Harmonious relationships, attracting loving partners'
    },
    mars: {
      MC: 'Ambitious career drive, competitive public image',
      IC: 'Active home life, family conflicts or energy',
      ASC: 'Dynamic personal presence, assertive personality',
      DSC: 'Passionate relationships, attracting assertive partners'
    },
    jupiter: {
      MC: 'Career expansion, public success, recognition abroad',
      IC: 'Expansive home, lucky family circumstances',
      ASC: 'Optimistic presence, lucky breaks, generous personality',
      DSC: 'Beneficial partnerships, growth through relationships'
    },
    saturn: {
      MC: 'Career challenges then mastery, authority with time',
      IC: 'Responsibilities at home, structured family life',
      ASC: 'Serious presence, maturity, earning respect over time',
      DSC: 'Committed partnerships, learning through relationships'
    },
    uranus: {
      MC: 'Unconventional career, sudden changes in status',
      IC: 'Unusual home life, freedom-seeking in private',
      ASC: 'Unique presence, independent personality, sudden changes',
      DSC: 'Unusual partnerships, freedom in relationships'
    },
    neptune: {
      MC: 'Creative or spiritual career, public idealization',
      IC: 'Spiritual home, unclear family boundaries',
      ASC: 'Mystical presence, artistic personality, sometimes unclear',
      DSC: 'Idealistic in relationships, spiritual connections'
    },
    pluto: {
      MC: 'Transformative career, power in public sphere',
      IC: 'Deep family transformation, powerful roots',
      ASC: 'Intense presence, transformative personality',
      DSC: 'Powerful partnerships, transformation through others'
    }
  };

  return meanings[planet]?.[angle] || `${PLANET_INFO[planet]?.name || planet} on ${angle}`;
}

/**
 * Get interpretation for a paran (line crossing)
 */
function getParanMeaning(planet1, angle1, planet2, angle2) {
  const p1 = PLANET_INFO[planet1]?.name || planet1;
  const p2 = PLANET_INFO[planet2]?.name || planet2;

  return `${p1} ${angle1} crossing ${p2} ${angle2}: Combined planetary energies activate at this location`;
}

/**
 * Check if a specific location is near a planetary line
 *
 * @param {Object} astroCartoData - Result from calculateAstroCartography
 * @param {number} lat - Latitude to check
 * @param {number} lon - Longitude to check
 * @param {number} orb - Orb in degrees (default: 2)
 * @returns {Array} Lines that are active at this location
 */
export function getLinesAtLocation(astroCartoData, lat, lon, orb = 2) {
  const activeLines = [];

  for (const line of astroCartoData.lines) {
    if (line.type === 'meridian') {
      // For MC/IC lines, check longitude only
      let lonDiff = Math.abs(line.longitude - lon);
      if (lonDiff > 180) lonDiff = 360 - lonDiff;

      if (lonDiff <= orb) {
        activeLines.push({
          ...line,
          distance: lonDiff
        });
      }
    } else {
      // For ASC/DSC lines, find closest point
      let minDist = Infinity;
      let closestPoint = null;

      for (const point of line.points) {
        const latDiff = Math.abs(point.lat - lat);
        let lonDiff = Math.abs(point.lon - lon);
        if (lonDiff > 180) lonDiff = 360 - lonDiff;

        // Simple distance approximation
        const dist = Math.sqrt(latDiff * latDiff + lonDiff * lonDiff);
        if (dist < minDist) {
          minDist = dist;
          closestPoint = point;
        }
      }

      if (minDist <= orb * 1.5) {
        activeLines.push({
          ...line,
          distance: minDist,
          closestPoint
        });
      }
    }
  }

  // Sort by distance (closest first)
  activeLines.sort((a, b) => a.distance - b.distance);

  return activeLines;
}

/**
 * Get a location report for a specific place
 *
 * @param {Object} astroCartoData - Result from calculateAstroCartography
 * @param {number} lat - Latitude
 * @param {number} lon - Longitude
 * @param {string} locationName - Optional location name
 * @returns {Object} Location analysis
 */
export function getLocationReport(astroCartoData, lat, lon, locationName = null) {
  const activeLines = getLinesAtLocation(astroCartoData, lat, lon, 3);
  const nearbyParans = astroCartoData.parans.filter(p => {
    const latDiff = Math.abs(p.lat - lat);
    let lonDiff = Math.abs(p.lon - lon);
    if (lonDiff > 180) lonDiff = 360 - lonDiff;
    return Math.sqrt(latDiff * latDiff + lonDiff * lonDiff) < 5;
  });

  return {
    location: {
      name: locationName,
      latitude: lat,
      longitude: lon
    },
    activeLines: activeLines.map(line => ({
      planet: line.planetName,
      symbol: line.planetSymbol,
      angle: line.angle,
      distance: Math.round(line.distance * 100) / 100,
      interpretation: line.interpretation
    })),
    nearbyParans: nearbyParans.map(p => ({
      planets: `${p.planet1Symbol} ${p.angle1} × ${p.planet2Symbol} ${p.angle2}`,
      interpretation: p.interpretation
    })),
    summary: generateLocationSummary(activeLines, nearbyParans)
  };
}

/**
 * Generate a summary for a location
 */
function generateLocationSummary(activeLines, nearbyParans) {
  if (activeLines.length === 0) {
    return 'No major planetary lines pass through this location.';
  }

  const planets = [...new Set(activeLines.map(l => l.planetName))];
  const angles = [...new Set(activeLines.map(l => l.angle))];

  let summary = `This location is influenced by ${planets.join(', ')}`;

  if (angles.includes('MC') || angles.includes('ASC')) {
    summary += '. Strong potential for visibility and personal expression.';
  } else if (angles.includes('IC') || angles.includes('DSC')) {
    summary += '. Focus on private life, home, and relationships.';
  }

  if (nearbyParans.length > 0) {
    summary += ` ${nearbyParans.length} paran crossing(s) nearby add intensity.`;
  }

  return summary;
}

export default calculateAstroCartography;
export { PLANET_INFO, ANGLE_INFO };
