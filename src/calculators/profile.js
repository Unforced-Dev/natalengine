/**
 * Woven Cross-System Profile Calculator
 *
 * Computes all requested wisdom systems for a single birth moment once cleanly
 * (Human Design, Gene Keys, Western Tropical Astrology with houses, Sidereal/Vedic
 * Astrology, and Astrocartography) and builds a unified `woven` cross-reference
 * joining every planet across all active lenses.
 */

import calculateAstrology, { getHouseForLongitude } from './astrology.js';
import calculateHumanDesign, { calculateGeneKeys, GENE_KEY_SPECTRUM } from './humandesign.js';
import calculateVedic, {
  calculateLahiriAyanamsa,
  tropicalToSidereal,
  getRashi,
  getNakshatra,
  formatSiderealDegree
} from './vedic.js';
import calculateAstroCartography, { getLocationReport } from './astrocartography.js';
import { calculateBirthPositions, getZodiacSign, formatDegree } from './astronomy.js';
import { parseDateComponents } from './utils.js';

export const PROFILE_SYSTEMS = [
  'human_design',
  'gene_keys',
  'tropical',
  'sidereal',
  'astrocartography'
];

export const WOVEN_PLANETS = [
  'sun',
  'earth',
  'moon',
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
  'northNode',
  'southNode'
];

const VEDIC_KEY_MAP = {
  sun: 'sun',
  moon: 'moon',
  mercury: 'mercury',
  venus: 'venus',
  mars: 'mars',
  jupiter: 'jupiter',
  saturn: 'saturn',
  northNode: 'rahu',
  southNode: 'ketu'
};

function geneKeyEntry(gateActivation) {
  if (!gateActivation?.gate) return undefined;
  const key = gateActivation.gate;
  const spectrum = GENE_KEY_SPECTRUM[key] || ['Shadow', 'Gift', 'Siddhi'];
  return {
    key,
    line: gateActivation.line ?? null,
    shadow: spectrum[0],
    gift: spectrum[1],
    siddhi: spectrum[2]
  };
}

function earthFromSun(sunLongitude) {
  if (sunLongitude == null) return null;
  const longitude = (sunLongitude + 180) % 360;
  return { sign: getZodiacSign(longitude), degree: formatDegree(longitude), longitude };
}

function getTropicalPlanetData(tropical, planet) {
  if (!tropical) return null;
  if (planet === 'sun') return tropical.sun;
  // Earth is not an astrological body, but it is half of every HD / Gene Keys
  // Sun-Earth pair: give it the point opposite the Sun so the row joins up.
  if (planet === 'earth') {
    const earth = earthFromSun(tropical.sun?.longitude);
    if (earth && tropical.houses) earth.house = getHouseForLongitude(earth.longitude, tropical.houses.cusps);
    return earth;
  }
  if (planet === 'moon') return tropical.moon;
  if (planet === 'northNode') return tropical.nodes?.north ?? null;
  if (planet === 'southNode') return tropical.nodes?.south ?? null;
  return tropical.planets?.[planet] ?? null;
}

/**
 * Calculate a woven multi-system birth profile.
 *
 * @param {string} birthDate - YYYY-MM-DD (local)
 * @param {number} [birthHour=12] - Decimal local hour (14.5 = 2:30 PM)
 * @param {number} [timezone=0] - UTC offset in hours at birth
 * @param {number|null} [latitude=null] - Birth latitude in degrees
 * @param {number|null} [longitude=null] - Birth longitude in degrees
 * @param {object} [options={}]
 * @param {string[]} [options.systems=['human_design', 'gene_keys', 'tropical', 'sidereal', 'astrocartography']]
 * @param {('whole-sign'|'placidus')} [options.houseSystem='whole-sign']
 * @param {string|{name?: string, latitude?: number, longitude?: number}|null} [options.location=null]
 * @returns {object} Requested system outputs + `woven` cross-system summary and planet map
 */
export function calculateFullProfile(
  birthDate,
  birthHour = 12,
  timezone = 0,
  latitude = null,
  longitude = null,
  options = {}
) {
  const {
    systems: systemsOption,
    houseSystem = 'whole-sign',
    location = null
  } = options || {};

  const systems = systemsOption ?? PROFILE_SYSTEMS;
  if (!Array.isArray(systems) || systems.length === 0) {
    throw new RangeError(`options.systems must be a non-empty array of: ${PROFILE_SYSTEMS.join(', ')}`);
  }
  const unknown = systems.filter(name => !PROFILE_SYSTEMS.includes(name));
  if (unknown.length) {
    throw new RangeError(`Unknown system(s) ${unknown.join(', ')}; use: ${PROFILE_SYSTEMS.join(', ')}`);
  }
  const requested = new Set(systems);

  // Resolve coordinates if passed via location object
  const lat = latitude != null ? latitude : (location && typeof location === 'object' ? location.latitude ?? null : null);
  const lon = longitude != null ? longitude : (location && typeof location === 'object' ? location.longitude ?? null : null);
  const locationLabel = typeof location === 'string'
    ? location
    : (location && typeof location === 'object' ? location.name ?? null : null);

  const wantHD = requested.has('human_design');
  const wantGK = requested.has('gene_keys');
  const wantTropical = requested.has('tropical');
  const wantSidereal = requested.has('sidereal');
  const wantACG = requested.has('astrocartography');

  // Compute each requested system once cleanly
  const hdInternal = (wantHD || wantGK)
    ? calculateHumanDesign(birthDate, birthHour, timezone)
    : null;
  const humanDesign = wantHD ? hdInternal : null;
  const geneKeys = wantGK && hdInternal ? calculateGeneKeys(hdInternal) : null;

  const tropical = wantTropical
    ? calculateAstrology(birthDate, birthHour, timezone, lat, lon, { houseSystem })
    : null;

  const sidereal = wantSidereal
    ? calculateVedic(birthDate, birthHour, timezone, lat, lon)
    : null;

  const astrocartography = wantACG
    ? calculateAstroCartography(birthDate, birthHour, timezone)
    : null;

  // Optional location report if astrocartography + explicit location coordinates were supplied
  const locationReport = (astrocartography && lat != null && lon != null)
    ? getLocationReport(astrocartography, lat, lon, locationLabel)
    : null;

  // If sidereal is requested without tropical, compute raw longitudes once for Earth and Uranus/Neptune/Pluto
  let outerTropicalPositions = null;
  let siderealAyanamsa = null;
  if (wantSidereal) {
    siderealAyanamsa = calculateLahiriAyanamsa(sidereal.julianDay);
    if (!tropical) {
      const { year, month, day } = parseDateComponents(birthDate);
      outerTropicalPositions = calculateBirthPositions(year, month, day, birthHour, timezone);
    }
  }

  // Build woven.planets cross-reference map
  const planets = {};
  for (const planet of WOVEN_PLANETS) {
    const entry = {};

    if (wantTropical && tropical) {
      const t = getTropicalPlanetData(tropical, planet);
      if (t) {
        entry.tropical = {
          sign: t.sign?.name ?? t.sign,
          degree: t.degree,
          longitude: t.longitude,
          ...(t.house != null ? { house: t.house } : {})
        };
      }
    }

    if (wantSidereal && sidereal) {
      const vedicKey = VEDIC_KEY_MAP[planet];
      if (vedicKey && sidereal.positions[vedicKey]) {
        const s = sidereal.positions[vedicKey];
        entry.sidereal = {
          rashi: s.rashi.name,
          westernSign: s.rashi.westernName,
          degree: s.degree,
          longitude: s.longitude,
          nakshatra: s.nakshatra.name,
          pada: s.nakshatra.pada
        };
      } else {
        // Earth and the outer planets (no Vedic graha): convert tropical longitude via Lahiri ayanamsa
        const tropLon = tropical
          ? getTropicalPlanetData(tropical, planet)?.longitude
          : planet === 'earth'
            ? earthFromSun(outerTropicalPositions?.sun?.longitude)?.longitude
            : outerTropicalPositions?.[planet]?.longitude;
        if (tropLon != null) {
          const sidLon = tropicalToSidereal(tropLon, siderealAyanamsa);
          const rashi = getRashi(sidLon);
          const nakshatra = getNakshatra(sidLon);
          entry.sidereal = {
            rashi: rashi.name,
            westernSign: rashi.westernName,
            degree: formatSiderealDegree(sidLon),
            longitude: sidLon,
            nakshatra: nakshatra.name,
            pada: nakshatra.pada
          };
        }
      }
    }

    if (wantHD && hdInternal) {
      const pGate = hdInternal.gates.personality[planet];
      const dGate = hdInternal.gates.design[planet];
      entry.humanDesign = {
        ...(pGate ? { personality: { gate: pGate.gate, line: pGate.line } } : {}),
        ...(dGate ? { design: { gate: dGate.gate, line: dGate.line } } : {})
      };
    }

    if (wantGK && hdInternal) {
      const pGK = geneKeyEntry(hdInternal.gates.personality[planet]);
      const dGK = geneKeyEntry(hdInternal.gates.design[planet]);
      entry.geneKey = {
        ...(pGK ? { personality: pGK } : {}),
        ...(dGK ? { design: dGK } : {})
      };
    }

    planets[planet] = entry;
  }

  // Build woven.summary
  const summary = {
    hdType: humanDesign?.type?.name ?? null,
    hdProfile: humanDesign?.profile?.numbers ?? null,
    hdAuthority: humanDesign?.authority?.name ?? null,
    hdStrategy: humanDesign?.type?.strategy ?? null,
    tropicalBigThree: tropical ? {
      sun: tropical.sun.sign.name,
      moon: tropical.moon.sign.name,
      rising: tropical.rising?.sign?.name ?? null
    } : null,
    siderealMoon: sidereal ? {
      rashi: sidereal.moonSign.rashi.name,
      nakshatra: sidereal.moonSign.nakshatra.name,
      pada: sidereal.moonSign.nakshatra.pada
    } : null,
    currentDasha: sidereal?.dasha?.current ? {
      lord: sidereal.dasha.current.lord,
      startDate: sidereal.dasha.current.startDate,
      endDate: sidereal.dasha.current.endDate
    } : null,
    lifesWorkGeneKey: geneKeys ? {
      key: geneKeys.activationSequence.lifeWork.key,
      line: geneKeys.activationSequence.lifeWork.line,
      shadow: geneKeys.activationSequence.lifeWork.shadow,
      gift: geneKeys.activationSequence.lifeWork.gift,
      siddhi: geneKeys.activationSequence.lifeWork.siddhi
    } : null
  };

  return {
    meta: {
      birthDate,
      birthHour,
      timezone,
      latitude: lat,
      longitude: lon,
      location: locationLabel,
      houseSystem: tropical?.houses?.system ?? (lat != null && lon != null ? houseSystem : null),
      systems: Array.from(requested)
    },
    humanDesign,
    geneKeys,
    tropical,
    sidereal,
    astrocartography,
    locationReport,
    woven: {
      summary,
      planets
    }
  };
}

export default calculateFullProfile;
