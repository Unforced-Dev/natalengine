/**
 * Woven Cross-System Profile Calculator
 *
 * Computes all requested wisdom systems for a single birth moment once cleanly
 * (Human Design, Gene Keys, Western/Sidereal Astrology with houses, Vedic
 * Astrology, and Astrocartography) and builds a unified `woven` cross-reference
 * joining every planet across all active lenses.
 */

import calculateAstrology, { getHouseForLongitude } from './astrology.js';
import calculateHumanDesign, {
  calculateGeneKeys,
  GENE_KEY_SPECTRUM,
  getCodonRing,
  getProgrammingPartner
} from './humandesign.js';
import calculateVedic, {
  tropicalToSidereal,
  getRashi,
  getNakshatra,
  formatSiderealDegree
} from './vedic.js';
import calculateAstroCartography, { getLocationReport } from './astrocartography.js';
import { calculateBirthPositions, getZodiacSign, formatDegree } from './astronomy.js';
import { resolveFrame, ayanamsaOffset } from './ayanamsa.js';
import { parseDateComponents, isLabelsOptIn } from './utils.js';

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

function geneKeyEntry(gateActivation, labels = false) {
  if (!gateActivation?.gate) return undefined;
  const key = gateActivation.gate;
  const entry = {
    key,
    line: gateActivation.line ?? null,
    programmingPartner: getProgrammingPartner(key),
    codonRing: getCodonRing(key, { labels })
  };
  if (labels) {
    const spectrum = GENE_KEY_SPECTRUM[key] || ['Shadow', 'Gift', 'Siddhi'];
    entry.shadow = spectrum[0];
    entry.gift = spectrum[1];
    entry.siddhi = spectrum[2];
  }
  return entry;
}

function earthFromSun(sunLongitude, sunTropicalLongitude = sunLongitude) {
  if (sunLongitude == null) return null;
  const longitude = (sunLongitude + 180) % 360;
  const tropicalLongitude = sunTropicalLongitude != null ? (sunTropicalLongitude + 180) % 360 : longitude;
  return {
    sign: getZodiacSign(longitude),
    degree: formatDegree(longitude),
    longitude,
    tropicalLongitude
  };
}

function getTropicalPlanetData(tropical, planet) {
  if (!tropical) return null;
  if (planet === 'sun') return tropical.sun;
  // Earth is not an astrological body, but it is half of every HD / Gene Keys
  // Sun-Earth pair: give it the point opposite the Sun so the row joins up.
  if (planet === 'earth') {
    const earth = earthFromSun(tropical.sun?.longitude, tropical.sun?.tropicalLongitude);
    if (earth && tropical.houses) earth.house = getHouseForLongitude(earth.longitude, tropical.houses.cusps);
    return earth;
  }
  if (planet === 'moon') return tropical.moon;
  if (planet === 'northNode') return tropical.nodes?.north ?? null;
  if (planet === 'southNode') return tropical.nodes?.south ?? null;
  return tropical.planets?.[planet] ?? null;
}

function framesMatch(frameA, frameB) {
  if (!frameA || !frameB) return false;
  return frameA.zodiac === frameB.zodiac && frameA.ayanamsa === frameB.ayanamsa;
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
 * @param {('tropical'|'sidereal')} [options.frame='tropical'] - Zodiac frame for Astrology, HD, and Gene Keys
 * @param {string|number|object} [options.ayanamsa] - Required when options.frame === 'sidereal'
 * @param {boolean} [options.geneKeysLabels=false] - Opt into Richard Rudd's Shadow/Gift/Siddhi & Codon Ring name labels
 * @param {string|number|object} [options.vedicAyanamsa='lahiri'] - Ayanamsa for the Vedic (sidereal) plate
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
    location = null,
    frame = 'tropical',
    ayanamsa,
    geneKeysLabels = false,
    vedicAyanamsa = 'lahiri'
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

  const frameOptions = { frame, ...(ayanamsa !== undefined ? { ayanamsa } : {}) };
  const gkLabels = isLabelsOptIn(geneKeysLabels);

  // Validate frame/ayanamsa up front even if only sidereal/astrocartography are requested
  const { year, month, day } = parseDateComponents(birthDate);
  const rawBirthPositions = (!wantHD && !wantGK && !wantTropical)
    ? calculateBirthPositions(year, month, day, birthHour, timezone)
    : null;

  // Compute each requested system once cleanly
  const hdInternal = (wantHD || wantGK)
    ? calculateHumanDesign(birthDate, birthHour, timezone, frameOptions)
    : null;
  const humanDesign = wantHD ? hdInternal : null;
  const geneKeys = wantGK && hdInternal ? calculateGeneKeys(hdInternal, { labels: gkLabels }) : null;

  const tropical = wantTropical
    ? calculateAstrology(birthDate, birthHour, timezone, lat, lon, { houseSystem, ...frameOptions })
    : null;

  const sidereal = wantSidereal
    ? calculateVedic(birthDate, birthHour, timezone, lat, lon, { ayanamsa: vedicAyanamsa })
    : null;

  const astrocartography = wantACG
    ? calculateAstroCartography(birthDate, birthHour, timezone)
    : null;

  // Top-level resolved frame metadata
  const topFrame = tropical?.meta?.frame
    ?? hdInternal?.meta?.frame
    ?? resolveFrame(frameOptions, sidereal?.julianDay ?? astrocartography?.birthInfo?.julianDay ?? rawBirthPositions.julianDay).meta;

  // Optional location report if astrocartography + explicit location coordinates were supplied
  const locationReport = (astrocartography && lat != null && lon != null)
    ? getLocationReport(astrocartography, lat, lon, locationLabel)
    : null;

  // If sidereal is requested without tropical, compute raw longitudes once for Earth and Uranus/Neptune/Pluto
  let outerTropicalPositions = rawBirthPositions;
  let siderealAyanamsaVal = null;
  if (wantSidereal) {
    siderealAyanamsaVal = ayanamsaOffset(vedicAyanamsa, sidereal.julianDay);
    if (!tropical && !outerTropicalPositions) {
      outerTropicalPositions = calculateBirthPositions(year, month, day, birthHour, timezone);
    }
  }

  const vedicFrameDiffers = wantSidereal && sidereal?.meta?.frame && !framesMatch(sidereal.meta.frame, topFrame);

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
          pada: s.nakshatra.pada,
          ...(vedicFrameDiffers ? { frame: sidereal.meta.frame } : {})
        };
      } else {
        // Earth and the outer planets (no Vedic graha): convert raw tropical longitude via Vedic ayanamsa
        const tropData = tropical ? getTropicalPlanetData(tropical, planet) : null;
        const tropLon = tropData
          ? (tropData.tropicalLongitude ?? tropData.longitude)
          : planet === 'earth'
            ? earthFromSun(outerTropicalPositions?.sun?.longitude)?.longitude
            : outerTropicalPositions?.[planet]?.longitude;
        if (tropLon != null) {
          const sidLon = tropicalToSidereal(tropLon, siderealAyanamsaVal);
          const rashi = getRashi(sidLon);
          const nakshatra = getNakshatra(sidLon);
          entry.sidereal = {
            rashi: rashi.name,
            westernSign: rashi.westernName,
            degree: formatSiderealDegree(sidLon),
            longitude: sidLon,
            nakshatra: nakshatra.name,
            pada: nakshatra.pada,
            ...(vedicFrameDiffers ? { frame: sidereal.meta.frame } : {})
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
      const pGK = geneKeyEntry(hdInternal.gates.personality[planet], gkLabels);
      const dGK = geneKeyEntry(hdInternal.gates.design[planet], gkLabels);
      entry.geneKey = {
        ...(pGK ? { personality: pGK } : {}),
        ...(dGK ? { design: dGK } : {})
      };
    }

    planets[planet] = entry;
  }

  // Build woven.summary
  const lw = geneKeys?.activationSequence?.lifeWork;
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
    lifesWorkGeneKey: lw ? {
      key: lw.key,
      line: lw.line,
      keyLine: lw.keyLine,
      programmingPartner: lw.programmingPartner,
      codonRing: lw.codonRing,
      ...(gkLabels ? { shadow: lw.shadow, gift: lw.gift, siddhi: lw.siddhi } : {})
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
      systems: Array.from(requested),
      frame: topFrame,
      geneKeysLabels: gkLabels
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
