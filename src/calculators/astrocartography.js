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
  calculateGMST,
  calculateLST,
  obliquityOfDate
} from './astronomy.js';
import { parseDateComponents } from './utils.js';

// Constants
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

// ASC/DSC curves: spacing between points and highest latitude drawn (degrees)
const CURVE_STEP = 2;
const MAX_CURVE_LATITUDE = 80;
// Stop this far short of where rising turns into setting (degrees of hour angle)
const TURN_MARGIN = 0.01;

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
 * Wrap a longitude or hour angle to -180..180 degrees
 */
function wrapLongitude(lon) {
  if (lon > 180) return lon - 360;
  if (lon < -180) return lon + 360;
  return lon;
}

/**
 * The place on Earth with the planet's ecliptic point straight overhead.
 *
 * Its rising (ASC) and setting (DSC) lines are the two halves of the great
 * circle 90° from this place, so everything about them follows from it.
 *
 * @returns {{dec: number, lon: number}} Declination (= latitude) and longitude, degrees
 */
function findZenithPoint(planetLongitude, gst, obliquity) {
  const lamRad = planetLongitude * DEG_TO_RAD;
  const oblRad = obliquity * DEG_TO_RAD;
  const ra = Math.atan2(Math.cos(oblRad) * Math.sin(lamRad), Math.cos(lamRad)) * RAD_TO_DEG;
  return {
    dec: Math.asin(Math.sin(oblRad) * Math.sin(lamRad)) * RAD_TO_DEG,
    lon: wrapLongitude(normalizeAngle(ra - gst))
  };
}

/**
 * Latitude at which the planet is on the horizon, `hourAngle` degrees from
 * its zenith point (east is positive): sin(φ) sin(δ) + cos(φ) cos(δ) cos(H) = 0.
 */
function horizonLatitude(hourAngle, dec) {
  return Math.atan(-Math.cos(hourAngle * DEG_TO_RAD) / Math.tan(dec * DEG_TO_RAD)) * RAD_TO_DEG;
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
 * Points run west to east along the curve, on every even degree of longitude.
 * Where the curve is steep, every even degree of latitude is added, so
 * neighbouring points are never more than 2° apart either way.
 *
 * @param {{dec: number, lon: number}} zenith - Planet's zenith point
 * @param {string} angleType - 'ASC' or 'DSC'
 * @returns {Object} Line data with points
 */
function calculateHorizonLine(zenith, angleType) {
  const { dec, lon: zenithLon } = zenith;

  // Hour angle runs -180..0 while the planet rises and 0..180 while it sets.
  // Latitude goes one way only along each half, between these two ends.
  const isRising = angleType === 'ASC';
  const turnLat = 90 - Math.abs(dec);
  const northFirst = isRising === (dec >= 0);
  const hourAngleAt = lat => {
    const h = Math.acos(-Math.tan(lat * DEG_TO_RAD) * Math.tan(dec * DEG_TO_RAD)) * RAD_TO_DEG;
    return isRising ? -h : h;
  };

  // The curve ends at the drawn limit, or just short of the point where
  // rising turns into setting.
  let first, last;
  if (turnLat > MAX_CURVE_LATITUDE) {
    const lat = northFirst ? MAX_CURVE_LATITUDE : -MAX_CURVE_LATITUDE;
    first = { lat, h: hourAngleAt(lat) };
    last = { lat: -lat, h: hourAngleAt(-lat) };
  } else {
    const [h1, h2] = isRising ? [-180 + TURN_MARGIN, -TURN_MARGIN] : [TURN_MARGIN, 180 - TURN_MARGIN];
    first = { lat: horizonLatitude(h1, dec), h: h1 };
    last = { lat: horizonLatitude(h2, dec), h: h2 };
  }

  const points = [];
  const add = (lat, lon) => points.push({ lat, lon });
  const addBetween = (from, to) => {
    if (Math.abs(to.lat - from.lat) <= CURVE_STEP) return;
    const low = Math.min(from.lat, to.lat);
    const high = Math.max(from.lat, to.lat);
    const lats = [];
    for (let lat = (Math.floor(low / CURVE_STEP) + 1) * CURVE_STEP; lat < high; lat += CURVE_STEP) lats.push(lat);
    if (to.lat < from.lat) lats.reverse();
    for (const lat of lats) add(lat, wrapLongitude(zenithLon + hourAngleAt(lat)));
  };

  add(first.lat, wrapLongitude(zenithLon + first.h));
  let prev = first;
  const firstLon = zenithLon + first.h;
  const lastLon = zenithLon + last.h;
  for (let lon = (Math.floor(firstLon / CURVE_STEP) + 1) * CURVE_STEP; lon < lastLon; lon += CURVE_STEP) {
    const h = lon - zenithLon;
    const next = { lat: horizonLatitude(h, dec), h };
    addBetween(prev, next);
    if (Math.abs(lon) === 180) {
      // Close the curve at the east map edge and reopen it at the west
      add(next.lat, 180);
      add(next.lat, -180);
    } else {
      add(next.lat, wrapLongitude(lon));
    }
    prev = next;
  }
  addBetween(prev, last);
  add(last.lat, wrapLongitude(lastLon));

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
 * @param {number} options.orb - How close two MC/IC meridians must be to list as a paran (default: 1°); other crossings are exact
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
  const zenithPoints = {};

  // Calculate lines for each planet
  for (const planetKey of planets) {
    const planetPos = positions[planetKey];
    if (!planetPos || planetPos.longitude === undefined) continue;

    const planetInfo = PLANET_INFO[planetKey];
    const planetLon = planetPos.longitude;
    const zenith = findZenithPoint(planetLon, gast, obliquity);
    zenithPoints[planetKey] = zenith;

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
      const ascLine = calculateHorizonLine(zenith, 'ASC');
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
      const dscLine = calculateHorizonLine(zenith, 'DSC');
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
  const parans = findParans(lines, zenithPoints, orb);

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
 * Each pair of lines crosses at most once.
 *
 * @param {Array} lines - All calculated planetary lines
 * @param {Object} zenithPoints - Zenith point of each planet, by planet key
 * @param {number} orb - How close two MC/IC meridians must be to count
 * @returns {Array} Paran crossings
 */
function findParans(lines, zenithPoints, orb) {
  const parans = [];
  const checked = new Set();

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

      const crossing = findLineCrossing(line1, line2, zenithPoints, orb);
      if (crossing) {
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
 * Find where two lines cross, from the line equations.
 *
 * @returns {{lat: number, lon: number}|null} The crossing, or null if the drawn lines never meet
 */
function findLineCrossing(line1, line2, zenithPoints, orb) {
  // Two meridians never cross away from the poles; list them when they run together
  if (line1.type === 'meridian' && line2.type === 'meridian') {
    return wrappedLonDiff(line1.longitude, line2.longitude) < orb
      ? { lat: 0, lon: wrappedLonMidpoint(line1.longitude, line2.longitude) }
      : null;
  }

  const zenith1 = zenithPoints[line1.planet];
  const zenith2 = zenithPoints[line2.planet];
  let crossing;

  if (line1.type === 'meridian' || line2.type === 'meridian') {
    const [lon, curve, zenith] = line1.type === 'meridian'
      ? [line1.longitude, line2, zenith2]
      : [line2.longitude, line1, zenith1];
    if (!isOnSide(curve.angle, lon, zenith)) return null;
    crossing = { lat: horizonLatitude(lon - zenith.lon, zenith.dec), lon };
  } else {
    // Both planets are on the horizon at the two opposite places 90° from both
    // zenith points: plus and minus their cross product. Rising and setting swap
    // between the two, so at most one of them is on this pair of lines.
    const [x1, y1, z1] = unitVector(zenith1);
    const [x2, y2, z2] = unitVector(zenith2);
    const x = y1 * z2 - z1 * y2;
    const y = z1 * x2 - x1 * z2;
    const z = x1 * y2 - y1 * x2;
    if (x === 0 && y === 0) return null; // identical or opposite planets share a curve; otherwise the lines meet only at the poles
    const lat = Math.atan2(z, Math.hypot(x, y)) * RAD_TO_DEG;
    const lon = Math.atan2(y, x) * RAD_TO_DEG;
    crossing = [{ lat, lon }, { lat: -lat, lon: wrapLongitude(lon + 180) }]
      .find(p => isOnSide(line1.angle, p.lon, zenith1) && isOnSide(line2.angle, p.lon, zenith2));
  }

  return crossing && Math.abs(crossing.lat) <= MAX_CURVE_LATITUDE ? crossing : null;
}

/** Whether a longitude is on the rising (ASC) or setting (DSC) side of a planet */
function isOnSide(angle, lon, zenith) {
  const sinHourAngle = Math.sin((lon - zenith.lon) * DEG_TO_RAD);
  return angle === 'ASC' ? sinHourAngle < 0 : sinHourAngle > 0;
}

function unitVector({ dec, lon }) {
  const cosDec = Math.cos(dec * DEG_TO_RAD);
  return [
    cosDec * Math.cos(lon * DEG_TO_RAD),
    cosDec * Math.sin(lon * DEG_TO_RAD),
    Math.sin(dec * DEG_TO_RAD)
  ];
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
