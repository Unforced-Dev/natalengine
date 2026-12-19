/**
 * Vedic (Jyotish) Astrology Calculator
 *
 * Implements Sidereal zodiac calculations using Lahiri Ayanamsa,
 * the official ayanamsa adopted by the Indian government.
 *
 * Features:
 * - Lahiri Ayanamsa calculation (Chitrapaksha)
 * - Sidereal planetary positions
 * - 27 Nakshatras with padas and lords
 * - Vimshottari Dasha system (120-year cycle)
 * - Whole sign house system (Rashi-based)
 *
 * References:
 * - Indian Calendar Reform Committee (1955)
 * - Lahiri ephemeris standards
 */

import { calculateBirthPositions, dateToJulianDay, formatDegree, localToUtcMs } from './astronomy.js';
import { calculateLahiriAyanamsa, toFrame, resolveFrame } from './ayanamsa.js';

export { calculateLahiriAyanamsa };

// ============================================================================
// AYANAMSA CALCULATION (delegated to ayanamsa.js registry)
// ============================================================================

/**
 * Get ayanamsa for a specific date
 * @param {number} year
 * @param {number} month
 * @param {number} day
 * @param {number} hour
 * @returns {number} Ayanamsa in degrees
 */
export function getAyanamsaForDate(year, month, day, hour = 12) {
  const jd = dateToJulianDay(year, month, day, hour);
  return calculateLahiriAyanamsa(jd);
}

// ============================================================================
// SIDEREAL POSITION CONVERSION
// ============================================================================

/**
 * Convert tropical longitude to sidereal longitude
 * @param {number} tropicalLongitude - Tropical (Western) longitude in degrees
 * @param {number} ayanamsa - Ayanamsa value in degrees
 * @returns {number} Sidereal longitude (0-360)
 */
export function tropicalToSidereal(tropicalLongitude, ayanamsa) {
  return toFrame(tropicalLongitude, ayanamsa);
}

// ============================================================================
// RASHIS (VEDIC ZODIAC SIGNS)
// ============================================================================

/**
 * The 12 Rashis (Vedic zodiac signs)
 * Same as Western signs but use sidereal positions
 */
export const RASHIS = [
  { name: 'Mesha', westernName: 'Aries', symbol: '♈', ruler: 'Mars', element: 'Fire', quality: 'Movable' },
  { name: 'Vrishabha', westernName: 'Taurus', symbol: '♉', ruler: 'Venus', element: 'Earth', quality: 'Fixed' },
  { name: 'Mithuna', westernName: 'Gemini', symbol: '♊', ruler: 'Mercury', element: 'Air', quality: 'Dual' },
  { name: 'Karka', westernName: 'Cancer', symbol: '♋', ruler: 'Moon', element: 'Water', quality: 'Movable' },
  { name: 'Simha', westernName: 'Leo', symbol: '♌', ruler: 'Sun', element: 'Fire', quality: 'Fixed' },
  { name: 'Kanya', westernName: 'Virgo', symbol: '♍', ruler: 'Mercury', element: 'Earth', quality: 'Dual' },
  { name: 'Tula', westernName: 'Libra', symbol: '♎', ruler: 'Venus', element: 'Air', quality: 'Movable' },
  { name: 'Vrishchika', westernName: 'Scorpio', symbol: '♏', ruler: 'Mars', element: 'Water', quality: 'Fixed' },
  { name: 'Dhanu', westernName: 'Sagittarius', symbol: '♐', ruler: 'Jupiter', element: 'Fire', quality: 'Dual' },
  { name: 'Makara', westernName: 'Capricorn', symbol: '♑', ruler: 'Saturn', element: 'Earth', quality: 'Movable' },
  { name: 'Kumbha', westernName: 'Aquarius', symbol: '♒', ruler: 'Saturn', element: 'Air', quality: 'Fixed' },
  { name: 'Meena', westernName: 'Pisces', symbol: '♓', ruler: 'Jupiter', element: 'Water', quality: 'Dual' }
];

/**
 * Get Rashi (Vedic sign) from sidereal longitude
 * @param {number} siderealLongitude - Sidereal longitude in degrees (0-360)
 * @returns {Object} Rashi information
 */
export function getRashi(siderealLongitude) {
  const index = Math.floor(siderealLongitude / 30) % 12;
  const degreeInSign = siderealLongitude % 30;
  return {
    ...RASHIS[index],
    index: index + 1, // 1-based house number
    degreeInSign
  };
}

// ============================================================================
// NAKSHATRAS (27 LUNAR MANSIONS)
// ============================================================================

/**
 * The 27 Nakshatras
 * Each nakshatra spans 13°20' (13.333...°)
 * Each nakshatra has 4 padas of 3°20' each
 */
export const NAKSHATRAS = [
  { number: 1, name: 'Ashwini', lord: 'Ketu', deity: 'Ashwini Kumaras', symbol: 'Horse head' },
  { number: 2, name: 'Bharani', lord: 'Venus', deity: 'Yama', symbol: 'Yoni' },
  { number: 3, name: 'Krittika', lord: 'Sun', deity: 'Agni', symbol: 'Razor/flame' },
  { number: 4, name: 'Rohini', lord: 'Moon', deity: 'Brahma', symbol: 'Cart/chariot' },
  { number: 5, name: 'Mrigashira', lord: 'Mars', deity: 'Soma', symbol: 'Deer head' },
  { number: 6, name: 'Ardra', lord: 'Rahu', deity: 'Rudra', symbol: 'Teardrop' },
  { number: 7, name: 'Punarvasu', lord: 'Jupiter', deity: 'Aditi', symbol: 'Bow/quiver' },
  { number: 8, name: 'Pushya', lord: 'Saturn', deity: 'Brihaspati', symbol: 'Flower/circle' },
  { number: 9, name: 'Ashlesha', lord: 'Mercury', deity: 'Nagas', symbol: 'Serpent' },
  { number: 10, name: 'Magha', lord: 'Ketu', deity: 'Pitris', symbol: 'Throne' },
  { number: 11, name: 'Purva Phalguni', lord: 'Venus', deity: 'Bhaga', symbol: 'Hammock' },
  { number: 12, name: 'Uttara Phalguni', lord: 'Sun', deity: 'Aryaman', symbol: 'Bed' },
  { number: 13, name: 'Hasta', lord: 'Moon', deity: 'Savitar', symbol: 'Hand' },
  { number: 14, name: 'Chitra', lord: 'Mars', deity: 'Vishvakarma', symbol: 'Pearl' },
  { number: 15, name: 'Swati', lord: 'Rahu', deity: 'Vayu', symbol: 'Coral' },
  { number: 16, name: 'Vishakha', lord: 'Jupiter', deity: 'Indra-Agni', symbol: 'Archway' },
  { number: 17, name: 'Anuradha', lord: 'Saturn', deity: 'Mitra', symbol: 'Lotus' },
  { number: 18, name: 'Jyeshtha', lord: 'Mercury', deity: 'Indra', symbol: 'Earring/umbrella' },
  { number: 19, name: 'Mula', lord: 'Ketu', deity: 'Nirriti', symbol: 'Roots' },
  { number: 20, name: 'Purva Ashadha', lord: 'Venus', deity: 'Apas', symbol: 'Fan' },
  { number: 21, name: 'Uttara Ashadha', lord: 'Sun', deity: 'Vishvedevas', symbol: 'Elephant tusk' },
  { number: 22, name: 'Shravana', lord: 'Moon', deity: 'Vishnu', symbol: 'Ear/trident' },
  { number: 23, name: 'Dhanishtha', lord: 'Mars', deity: 'Vasus', symbol: 'Drum' },
  { number: 24, name: 'Shatabhisha', lord: 'Rahu', deity: 'Varuna', symbol: 'Circle' },
  { number: 25, name: 'Purva Bhadrapada', lord: 'Jupiter', deity: 'Aja Ekapada', symbol: 'Sword' },
  { number: 26, name: 'Uttara Bhadrapada', lord: 'Saturn', deity: 'Ahir Budhnya', symbol: 'Twins' },
  { number: 27, name: 'Revati', lord: 'Mercury', deity: 'Pushan', symbol: 'Fish/drum' }
];

/**
 * Calculate nakshatra from sidereal longitude
 * @param {number} siderealLongitude - Sidereal longitude (0-360)
 * @returns {Object} Nakshatra information with pada
 */
export function getNakshatra(siderealLongitude) {
  // Normalize longitude into [0, 360), catching float rounding up to 360
  let normalized = ((siderealLongitude % 360) + 360) % 360;
  if (normalized >= 360) normalized = 0;

  // Each nakshatra spans 13°20' = 13.33333...°
  const nakshatraSpan = 360 / 27; // 13.333...
  const padaSpan = nakshatraSpan / 4; // 3.333...

  const nakshatraIndex = Math.min(26, Math.max(0, Math.floor(normalized / nakshatraSpan)));
  const nakshatra = NAKSHATRAS[nakshatraIndex];

  const startDegree = nakshatraIndex * nakshatraSpan;
  // Offset from startDegree so clamping index 26 never wraps back to 0 via %
  const degreeInNakshatra = Math.min(nakshatraSpan, Math.max(0, normalized - startDegree));
  const pada = Math.min(4, Math.max(1, Math.floor(degreeInNakshatra / padaSpan) + 1));

  return {
    ...nakshatra,
    pada,
    degreeInNakshatra,
    startDegree,
    endDegree: (nakshatraIndex + 1) * nakshatraSpan
  };
}

// ============================================================================
// VIMSHOTTARI DASHA SYSTEM
// ============================================================================

/**
 * Vimshottari Dasha - 120 year planetary period system
 * Based on Moon's nakshatra at birth
 */
export const DASHA_YEARS = {
  'Ketu': 7,
  'Venus': 20,
  'Sun': 6,
  'Moon': 10,
  'Mars': 7,
  'Rahu': 18,
  'Jupiter': 16,
  'Saturn': 19,
  'Mercury': 17
};

// Order of Dasha lords (starting from Ketu)
export const DASHA_ORDER = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];

/**
 * Calculate Vimshottari Maha Dasha periods
 * @param {Object} moonNakshatra - Moon's nakshatra info from getNakshatra()
 * @param {Date} birthDate - Date of birth
 * @returns {Object} Dasha information
 */
export function calculateVimshottariDasha(moonNakshatra, birthDate) {
  const birthLord = moonNakshatra.lord;

  // Find starting position in dasha order
  const startIndex = DASHA_ORDER.indexOf(birthLord);

  // Calculate how much of the first dasha has already elapsed
  // Based on Moon's position within the nakshatra
  const nakshatraSpan = 360 / 27;
  const proportionElapsed = moonNakshatra.degreeInNakshatra / nakshatraSpan;
  const firstDashaYears = DASHA_YEARS[birthLord];
  const yearsRemaining = firstDashaYears * (1 - proportionElapsed);

  // Build dasha timeline
  const dashas = [];
  let currentDate = new Date(birthDate);

  // First dasha (partial)
  const firstDashaEnd = new Date(currentDate);
  firstDashaEnd.setFullYear(firstDashaEnd.getFullYear() + Math.floor(yearsRemaining));
  firstDashaEnd.setMonth(firstDashaEnd.getMonth() + Math.round((yearsRemaining % 1) * 12));

  dashas.push({
    lord: birthLord,
    startDate: new Date(currentDate),
    endDate: firstDashaEnd,
    years: yearsRemaining,
    isPartial: true
  });

  currentDate = new Date(firstDashaEnd);

  // Subsequent full dashas (cycle through the order)
  for (let i = 1; i < 9; i++) {
    const lordIndex = (startIndex + i) % 9;
    const lord = DASHA_ORDER[lordIndex];
    const years = DASHA_YEARS[lord];

    const endDate = new Date(currentDate);
    endDate.setFullYear(endDate.getFullYear() + years);

    dashas.push({
      lord,
      startDate: new Date(currentDate),
      endDate,
      years,
      isPartial: false
    });

    currentDate = new Date(endDate);
  }

  return {
    birthLord,
    proportionElapsed: proportionElapsed * 100, // Percentage
    yearsRemaining: Math.round(yearsRemaining * 100) / 100,
    dashas,
    totalCycleYears: 120
  };
}

/**
 * Find current dasha period for a given date
 * @param {Array} dashas - Dasha array from calculateVimshottariDasha
 * @param {Date} currentDate - Date to check
 * @returns {Object} Current maha dasha
 */
export function getCurrentDasha(dashas, currentDate = new Date()) {
  for (const dasha of dashas) {
    if (currentDate >= dasha.startDate && currentDate < dasha.endDate) {
      return dasha;
    }
  }
  return dashas[dashas.length - 1]; // Return last if beyond range
}

const DAY_MS = 86400000;
const DASHA_YEAR_MS = 365.25 * DAY_MS;

/**
 * Calculate active Vimshottari Mahadasha, Antardasha (Bhukti), and Pratyantardasha
 * at `targetUtMs`, plus all transitions across `[windowStartMs, windowEndMs]`.
 *
 * Uses exact UTC millisecond durations (365.25 days/year, host-TZ independent)
 * and shifts the birth Mahadasha start backward by the already-elapsed fraction
 * of the birth nakshatra so Antardasha/Pratyantardasha boundaries align accurately.
 *
 * @param {Object} moonNakshatra - Moon's nakshatra info from getNakshatra()
 * @param {number} birthUtMs - Birth instant in UT ms
 * @param {number} targetUtMs - Target instant in UT ms
 * @param {number} [windowStartMs=targetUtMs] - Transition scan window start (UT ms)
 * @param {number} [windowEndMs=targetUtMs] - Transition scan window end (UT ms)
 * @returns {Object} Active Mahadasha, Antardasha, Pratyantardasha, and window transitions
 */
export function calculateVimshottariSubPeriods(
  moonNakshatra,
  birthUtMs,
  targetUtMs,
  windowStartMs = targetUtMs,
  windowEndMs = targetUtMs
) {
  const birthLord = moonNakshatra.lord;
  const startIdx = DASHA_ORDER.indexOf(birthLord);
  const nakshatraSpan = 360 / 27;
  const proportionElapsed = moonNakshatra.degreeInNakshatra / nakshatraSpan;

  // Build up to 2 full 120-year cycles so dates past 120y or early in life resolve cleanly
  const firstFullDurationMs = DASHA_YEARS[birthLord] * DASHA_YEAR_MS;
  let mahaCursor = birthUtMs - proportionElapsed * firstFullDurationMs;

  const mahadashas = [];
  for (let i = 0; i < 18; i++) {
    const lord = DASHA_ORDER[(startIdx + i) % 9];
    const fullDurationMs = DASHA_YEARS[lord] * DASHA_YEAR_MS;
    const startMs = mahaCursor;
    const endMs = mahaCursor + fullDurationMs;
    mahadashas.push({
      lord,
      rawStartMs: startMs,
      startMs: i === 0 ? birthUtMs : startMs,
      endMs,
      fullDurationMs
    });
    mahaCursor = endMs;
  }

  const formatPeriod = (lord, startMs, endMs) => ({
    lord,
    startDate: new Date(startMs).toISOString(),
    endDate: new Date(endMs).toISOString(),
    durationDays: Math.round(((endMs - startMs) / DAY_MS) * 10) / 10,
    remainingDays: Math.max(0, Math.round(((endMs - targetUtMs) / DAY_MS) * 10) / 10)
  });

  // Expand Antardasha and Pratyantardasha for any Mahadasha overlapping [windowStartMs, windowEndMs] or targetUtMs
  const scanStart = Math.min(windowStartMs, targetUtMs);
  const scanEnd = Math.max(windowEndMs, targetUtMs);

  let activeMaha = null;
  let activeAntar = null;
  let activePratyantar = null;
  const transitions = [];

  for (let mIdx = 0; mIdx < mahadashas.length; mIdx++) {
    const maha = mahadashas[mIdx];
    if (maha.endMs < scanStart || maha.startMs > scanEnd) continue;

    if (targetUtMs >= maha.startMs && targetUtMs < maha.endMs) {
      activeMaha = formatPeriod(maha.lord, maha.startMs, maha.endMs);
    }

    if (mIdx > 0 && maha.startMs >= windowStartMs && maha.startMs <= windowEndMs) {
      transitions.push({
        level: 'mahadasha',
        date: new Date(maha.startMs).toISOString(),
        fromLord: mahadashas[mIdx - 1].lord,
        toLord: maha.lord,
        startDate: new Date(maha.startMs).toISOString(),
        endDate: new Date(maha.endMs).toISOString()
      });
    }

    // Antardashas within this Mahadasha
    const mahaLordIdx = DASHA_ORDER.indexOf(maha.lord);
    let antarCursor = maha.rawStartMs;
    const antars = [];
    for (let a = 0; a < 9; a++) {
      const antarLord = DASHA_ORDER[(mahaLordIdx + a) % 9];
      const antarDurMs = maha.fullDurationMs * (DASHA_YEARS[antarLord] / 120);
      antars.push({
        lord: antarLord,
        startMs: antarCursor,
        endMs: antarCursor + antarDurMs,
        durationMs: antarDurMs
      });
      antarCursor += antarDurMs;
    }

    for (let aIdx = 0; aIdx < antars.length; aIdx++) {
      const antar = antars[aIdx];
      if (antar.endMs < scanStart || antar.startMs > scanEnd) continue;

      const clampedAntarStart = Math.max(birthUtMs, antar.startMs);
      if (targetUtMs >= clampedAntarStart && targetUtMs < antar.endMs) {
        activeAntar = formatPeriod(antar.lord, clampedAntarStart, antar.endMs);
      }

      if (antar.startMs >= windowStartMs && antar.startMs <= windowEndMs && antar.startMs > birthUtMs) {
        const prevAntarLord = aIdx > 0
          ? antars[aIdx - 1].lord
          : (mIdx > 0 ? DASHA_ORDER[(DASHA_ORDER.indexOf(mahadashas[mIdx - 1].lord) + 8) % 9] : null);
        transitions.push({
          level: 'antardasha',
          date: new Date(antar.startMs).toISOString(),
          mahadashaLord: maha.lord,
          fromLord: prevAntarLord,
          toLord: antar.lord,
          startDate: new Date(antar.startMs).toISOString(),
          endDate: new Date(antar.endMs).toISOString()
        });
      }

      // Pratyantardashas within this Antardasha
      const antarLordIdx = DASHA_ORDER.indexOf(antar.lord);
      let pratCursor = antar.startMs;
      const prats = [];
      for (let p = 0; p < 9; p++) {
        const pratLord = DASHA_ORDER[(antarLordIdx + p) % 9];
        const pratDurMs = antar.durationMs * (DASHA_YEARS[pratLord] / 120);
        prats.push({
          lord: pratLord,
          startMs: pratCursor,
          endMs: pratCursor + pratDurMs
        });
        pratCursor += pratDurMs;
      }

      for (let pIdx = 0; pIdx < prats.length; pIdx++) {
        const prat = prats[pIdx];
        if (prat.endMs < scanStart || prat.startMs > scanEnd) continue;

        const clampedPratStart = Math.max(birthUtMs, prat.startMs);
        if (targetUtMs >= clampedPratStart && targetUtMs < prat.endMs) {
          activePratyantar = formatPeriod(prat.lord, clampedPratStart, prat.endMs);
        }

        if (prat.startMs >= windowStartMs && prat.startMs <= windowEndMs && prat.startMs > birthUtMs) {
          const prevPratLord = pIdx > 0
            ? prats[pIdx - 1].lord
            : aIdx > 0
              ? DASHA_ORDER[(DASHA_ORDER.indexOf(antars[aIdx - 1].lord) + 8) % 9]
              // Previous Mahadasha's last Antardasha (+8) and its last Pratyantardasha (+8)
              : mIdx > 0
                ? DASHA_ORDER[(DASHA_ORDER.indexOf(mahadashas[mIdx - 1].lord) + 16) % 9]
                : null;
          transitions.push({
            level: 'pratyantardasha',
            date: new Date(prat.startMs).toISOString(),
            mahadashaLord: maha.lord,
            antardashaLord: antar.lord,
            fromLord: prevPratLord,
            toLord: prat.lord,
            startDate: new Date(prat.startMs).toISOString(),
            endDate: new Date(prat.endMs).toISOString()
          });
        }
      }
    }
  }

  transitions.sort((a, b) => a.date.localeCompare(b.date));

  return {
    mahadasha: activeMaha,
    antardasha: activeAntar,
    pratyantardasha: activePratyantar,
    transitions
  };
}

// ============================================================================
// MAIN VEDIC CHART CALCULATION
// ============================================================================

/**
 * Format sidereal degree as "DD°MM'" within sign
 * @param {number} siderealLongitude
 * @returns {string}
 */
export function formatSiderealDegree(siderealLongitude) {
  const withinSign = siderealLongitude % 30;
  const degrees = Math.floor(withinSign);
  const minutes = Math.round((withinSign - degrees) * 60);
  return `${degrees}°${String(minutes).padStart(2, '0')}'`;
}

/**
 * Calculate complete Vedic astrology chart
 *
 * @param {string} birthDate - ISO date string (YYYY-MM-DD)
 * @param {number} birthHour - Birth hour (0-24, decimal for minutes)
 * @param {number} timezone - Timezone offset from UTC
 * @param {number} latitude - Birth latitude (optional)
 * @param {number} longitude - Birth longitude (optional)
 * @returns {Object} Complete Vedic chart
 */
export function calculateVedic(birthDate, birthHour = 12, timezone = 0, latitude = null, longitude = null, options = {}) {
  // Parse birth date
  const [year, month, day] = birthDate.split('-').map(Number);

  // Get tropical positions from existing calculator
  const tropicalPositions = calculateBirthPositions(year, month, day, birthHour, timezone, latitude, longitude);

  // Resolve sidereal ayanamsa (Vedic defaults to Lahiri)
  const vedicAyanamsaId = options?.ayanamsa ?? 'lahiri';
  const resolvedFrame = resolveFrame({ frame: 'sidereal', ayanamsa: vedicAyanamsaId }, tropicalPositions.julianDay);
  const ayanamsa = resolvedFrame.offsetDeg;

  // Convert all positions to sidereal
  const convertPosition = (planet, tropicalLong) => {
    const siderealLong = tropicalToSidereal(tropicalLong, ayanamsa);
    const rashi = getRashi(siderealLong);
    const nakshatra = getNakshatra(siderealLong);

    return {
      longitude: siderealLong,
      tropicalLongitude: tropicalLong,
      degree: formatSiderealDegree(siderealLong),
      rashi,
      nakshatra
    };
  };

  // Calculate sidereal positions for all planets
  const positions = {
    sun: convertPosition('sun', tropicalPositions.sun.longitude),
    moon: convertPosition('moon', tropicalPositions.moon.longitude),
    mercury: convertPosition('mercury', tropicalPositions.mercury.longitude),
    venus: convertPosition('venus', tropicalPositions.venus.longitude),
    mars: convertPosition('mars', tropicalPositions.mars.longitude),
    jupiter: convertPosition('jupiter', tropicalPositions.jupiter.longitude),
    saturn: convertPosition('saturn', tropicalPositions.saturn.longitude),
    rahu: convertPosition('rahu', tropicalPositions.northNode.longitude), // True North Node
    ketu: convertPosition('ketu', tropicalPositions.southNode.longitude)  // True South Node
  };

  // Add ascendant and midheaven if location provided
  if (tropicalPositions.ascendant) {
    positions.ascendant = convertPosition('ascendant', tropicalPositions.ascendant.longitude);
    positions.midheaven = convertPosition('midheaven', tropicalPositions.midheaven.longitude);
  }

  // Calculate Vimshottari Dasha based on Moon's nakshatra
  const birthDateObj = new Date(year, month - 1, day, Math.floor(birthHour), (birthHour % 1) * 60);
  const dasha = calculateVimshottariDasha(positions.moon.nakshatra, birthDateObj);

  // Calculate whole sign houses (based on Ascendant sign)
  let houses = null;
  if (positions.ascendant) {
    const ascendantSignIndex = positions.ascendant.rashi.index - 1;
    houses = {};
    for (let i = 0; i < 12; i++) {
      const houseNum = i + 1;
      const signIndex = (ascendantSignIndex + i) % 12;
      houses[houseNum] = {
        sign: RASHIS[signIndex],
        planets: []
      };
    }

    // Place planets in houses
    for (const [planet, data] of Object.entries(positions)) {
      if (planet !== 'ascendant' && planet !== 'midheaven') {
        const planetSignIndex = data.rashi.index - 1;
        const houseNum = ((planetSignIndex - ascendantSignIndex + 12) % 12) + 1;
        houses[houseNum].planets.push({
          name: planet,
          degree: data.degree,
          nakshatra: data.nakshatra.name
        });
      }
    }
  }

  // Find current dasha
  const currentDasha = getCurrentDasha(dasha.dashas);

  return {
    positions,
    ayanamsa: {
      value: Math.round(ayanamsa * 10000) / 10000,
      formatted: formatDegree(ayanamsa),
      system: resolvedFrame.meta.label
    },
    meta: {
      birthDate,
      birthHour,
      timezone,
      latitude,
      longitude,
      frame: resolvedFrame.meta
    },
    moonSign: {
      rashi: positions.moon.rashi,
      nakshatra: positions.moon.nakshatra,
      summary: `Moon in ${positions.moon.rashi.name} (${positions.moon.rashi.westernName}), ${positions.moon.nakshatra.name} Nakshatra`
    },
    dasha: {
      ...dasha,
      current: currentDasha
    },
    houses,
    julianDay: tropicalPositions.julianDay,
    hasLocation: latitude !== null && longitude !== null,
    system: 'Vedic (Jyotish)',
    note: `Sidereal calculations using ${resolvedFrame.meta.label}`
  };
}

export default calculateVedic;
