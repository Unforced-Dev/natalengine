/**
 * Ayanamsa Registry & Zodiac Frame Utilities
 *
 * Centralizes sidereal ayanamsa definitions, precession math, and frame
 * resolution across Human Design, Gene Keys, Western/Sidereal Astrology,
 * Vedic (Jyotish), and Timing calculators.
 *
 * Design rules:
 * - One subtraction in one place: `toFrame(tropicalLon, offsetDeg)` before
 *   any sign, nakshatra, gate, line, color, tone, or base lookup.
 * - Default frame is always 'tropical' (offsetDeg = 0).
 * - When `frame === 'sidereal'`, an explicit `ayanamsa` is REQUIRED (no
 *   silent default).
 */

const J2000_JD = 2451545.0;

/**
 * Built-in Ayanamsa definitions.
 *
 * Precession formula:
 *   T = (jdUt - 2451545.0) / 36525
 *   years = T * 100
 *   offsetDeg = valueAtEpochDeg
 *             + (ratePerYearArcsec / 3600) * years
 *             + ((secondOrderArcsecPerCentury2 || 0) / 3600) * T * T
 */
export const AYANAMSAS = {
  lahiri: {
    id: 'lahiri',
    label: 'Lahiri (Chitrapaksha)',
    epoch: 'J2000',
    valueAtEpochDeg: 23.856944,
    ratePerYearArcsec: 50.291,
    secondOrderArcsecPerCentury2: 1.11161,
    source: 'Indian Calendar Reform Committee (1955); Spica at 0° Libra'
  },
  'fagan-bradley': {
    id: 'fagan-bradley',
    label: 'Fagan-Bradley',
    epoch: 'J2000',
    valueAtEpochDeg: 24.740300,
    ratePerYearArcsec: 50.291,
    source: 'Cyril Fagan & Donald Bradley sidereal zodiac (Lahiri + 0.8834°)'
  },
  'true-sidereal-midpoint': {
    id: 'true-sidereal-midpoint',
    label: 'True Sidereal (Midpoint)',
    epoch: 'J2000',
    valueAtEpochDeg: 31.2816,
    ratePerYearArcsec: 50.291,
    source: 'Athen Chimenti / Mastering the Zodiac SVP 31.2816 at 2000'
  }
};

export const VALID_AYANAMSA_IDS = Object.freeze(Object.keys(AYANAMSAS));

/** Registry lookup by own id only, so inherited names such as 'constructor' stay unknown. */
function builtinAyanamsa(id) {
  return Object.hasOwn(AYANAMSAS, id) ? AYANAMSAS[id] : null;
}

/**
 * Calculate Lahiri (Chitrapaksha) Ayanamsa at a Julian Day (UT).
 *
 * @param {number} jd - Julian Day number
 * @returns {number} Ayanamsa offset in degrees
 */
export function calculateLahiriAyanamsa(jd) {
  return evaluatePrecessedDefinition(AYANAMSAS.lahiri, jd);
}

/**
 * Evaluate a precessed ayanamsa definition at a Julian Day (UT).
 */
function evaluatePrecessedDefinition(def, jdUt) {
  const T = (jdUt - J2000_JD) / 36525;
  const years = T * 100;
  const linear = (def.ratePerYearArcsec / 3600) * years;
  const quad = ((def.secondOrderArcsecPerCentury2 || 0) / 3600) * T * T;
  return def.valueAtEpochDeg + linear + quad;
}

/**
 * Compute ayanamsa offset in degrees to subtract from a tropical ecliptic longitude.
 *
 * Accepts:
 * - Built-in string id: `'lahiri' | 'fagan-bradley' | 'true-sidereal-midpoint'`
 * - Finite number: fixed offset in degrees (no precession)
 * - Custom definition object: `{ valueAtEpochDeg, ratePerYearArcsec, epoch?: 'J2000', secondOrderArcsecPerCentury2?: number }`
 *
 * @param {string|number|object} ayanamsa
 * @param {number} jdUt - Julian Day (UT)
 * @returns {number} Offset in degrees
 */
export function ayanamsaOffset(ayanamsa, jdUt) {
  if (typeof ayanamsa === 'number') {
    if (!Number.isFinite(ayanamsa)) {
      throw new RangeError(`Invalid numeric ayanamsa: ${ayanamsa}`);
    }
    return ayanamsa;
  }

  if (typeof ayanamsa === 'string') {
    const def = builtinAyanamsa(ayanamsa);
    if (!def) {
      throw new RangeError(
        `Unknown ayanamsa: "${ayanamsa}". Valid ids: ${VALID_AYANAMSA_IDS.join(', ')}`
      );
    }
    if (!Number.isFinite(jdUt)) {
      throw new RangeError(`Invalid Julian Day for ayanamsa calculation: ${jdUt}`);
    }
    return evaluatePrecessedDefinition(def, jdUt);
  }

  if (ayanamsa && typeof ayanamsa === 'object') {
    const epoch = ayanamsa.epoch ?? 'J2000';
    if (epoch !== 'J2000') {
      throw new RangeError(`Unsupported ayanamsa epoch: "${epoch}". Only "J2000" is supported.`);
    }
    if (typeof ayanamsa.valueAtEpochDeg !== 'number' || !Number.isFinite(ayanamsa.valueAtEpochDeg)) {
      throw new RangeError('Custom ayanamsa object requires a finite numeric valueAtEpochDeg');
    }
    if (typeof ayanamsa.ratePerYearArcsec !== 'number' || !Number.isFinite(ayanamsa.ratePerYearArcsec)) {
      throw new RangeError('Custom ayanamsa object requires a finite numeric ratePerYearArcsec');
    }
    if (ayanamsa.secondOrderArcsecPerCentury2 != null && !Number.isFinite(ayanamsa.secondOrderArcsecPerCentury2)) {
      throw new RangeError('Custom ayanamsa secondOrderArcsecPerCentury2 must be a finite number when given');
    }
    if (!Number.isFinite(jdUt)) {
      throw new RangeError(`Invalid Julian Day for ayanamsa calculation: ${jdUt}`);
    }
    return evaluatePrecessedDefinition(ayanamsa, jdUt);
  }

  throw new RangeError(
    `Invalid ayanamsa: ${JSON.stringify(ayanamsa)}. Use one of [${VALID_AYANAMSA_IDS.join(', ')}], a numeric degree offset, or { valueAtEpochDeg, ratePerYearArcsec, epoch?: 'J2000' }.`
  );
}

/**
 * Shift a tropical ecliptic longitude into a target zodiac frame.
 *
 * @param {number} tropicalLon - Tropical ecliptic longitude in degrees
 * @param {number} [offsetDeg=0] - Ayanamsa offset in degrees to subtract
 * @returns {number} Longitude in [0, 360)
 */
export function toFrame(tropicalLon, offsetDeg = 0) {
  let lon = ((tropicalLon - offsetDeg) % 360 + 360) % 360;
  if (lon >= 360) lon = 0;
  return lon;
}

/**
 * Resolve `options.frame` and `options.ayanamsa` at a given Julian Day (UT),
 * returning both the full-precision `offsetDeg` and the standardized `meta.frame` block.
 *
 * @param {object} [options={}]
 * @param {('tropical'|'sidereal')} [options.frame='tropical']
 * @param {string|number|object} [options.ayanamsa]
 * @param {number} jdUt - Julian Day (UT) at which to evaluate precession
 * @param {object} [extraMeta={}] - Additional fields merged into `meta.frame`
 * @returns {{ frame: 'tropical'|'sidereal', offsetDeg: number, meta: object }}
 */
export function resolveFrame(options = {}, jdUt, extraMeta = {}) {
  const frame = options?.frame ?? 'tropical';
  if (frame !== 'tropical' && frame !== 'sidereal') {
    throw new RangeError(`Unknown frame: "${frame}". Use "tropical" or "sidereal".`);
  }

  if (frame === 'tropical') {
    return {
      frame: 'tropical',
      offsetDeg: 0,
      meta: {
        zodiac: 'tropical',
        ayanamsa: null,
        label: 'Tropical',
        offsetDeg: 0,
        ...extraMeta
      }
    };
  }

  const ayanamsa = options?.ayanamsa;
  if (ayanamsa === undefined || ayanamsa === null || ayanamsa === '') {
    throw new RangeError(
      `frame "sidereal" requires an explicit ayanamsa (valid ids: ${VALID_AYANAMSA_IDS.join(', ')}, a numeric offset in degrees, or a custom definition object)`
    );
  }

  const offsetDeg = ayanamsaOffset(ayanamsa, jdUt);
  const roundedOffset = Math.round(offsetDeg * 10000) / 10000;

  if (typeof ayanamsa === 'string') {
    const def = AYANAMSAS[ayanamsa];
    const definition = {
      epoch: def.epoch,
      valueAtEpochDeg: def.valueAtEpochDeg,
      ratePerYearArcsec: def.ratePerYearArcsec,
      ...(def.secondOrderArcsecPerCentury2 != null
        ? { secondOrderArcsecPerCentury2: def.secondOrderArcsecPerCentury2 }
        : {})
    };
    return {
      frame: 'sidereal',
      offsetDeg,
      meta: {
        zodiac: 'sidereal',
        ayanamsa,
        label: def.label,
        offsetDeg: roundedOffset,
        offsetAt: 'birth',
        definition,
        ...extraMeta
      }
    };
  }

  if (typeof ayanamsa === 'number') {
    return {
      frame: 'sidereal',
      offsetDeg,
      meta: {
        zodiac: 'sidereal',
        ayanamsa,
        label: `Custom fixed (${roundedOffset}°)`,
        offsetDeg: roundedOffset,
        definition: { fixedOffsetDeg: ayanamsa },
        ...extraMeta,
        offsetAt: 'fixed'
      }
    };
  }

  // Custom precessed object
  const definition = {
    epoch: ayanamsa.epoch ?? 'J2000',
    valueAtEpochDeg: ayanamsa.valueAtEpochDeg,
    ratePerYearArcsec: ayanamsa.ratePerYearArcsec,
    ...(ayanamsa.secondOrderArcsecPerCentury2 != null
      ? { secondOrderArcsecPerCentury2: ayanamsa.secondOrderArcsecPerCentury2 }
      : {})
  };
  return {
    frame: 'sidereal',
    offsetDeg,
    meta: {
      zodiac: 'sidereal',
      ayanamsa: ayanamsa.id || 'custom',
      label: ayanamsa.label || 'Custom Sidereal',
      offsetDeg: roundedOffset,
      offsetAt: 'birth',
      definition,
      ...extraMeta
    }
  };
}

/**
 * Rebuild `{ frame, ayanamsa }` options from a result's `meta.frame`, so a
 * transit or timing call can follow the natal chart's frame exactly, including
 * numeric and custom-object ayanamsas.
 *
 * @param {object|null|undefined} metaFrame - `result.meta.frame`
 * @returns {{ frame: 'tropical' } | { frame: 'sidereal', ayanamsa: string|number|object }}
 */
export function frameOptionsFromMeta(metaFrame) {
  if (!metaFrame || metaFrame.zodiac !== 'sidereal') return { frame: 'tropical' };
  const { ayanamsa, definition } = metaFrame;
  if (typeof ayanamsa === 'number') return { frame: 'sidereal', ayanamsa };
  const builtin = typeof ayanamsa === 'string' ? builtinAyanamsa(ayanamsa) : null;
  // A custom object may carry a built-in id; trust the id only when the definition matches it.
  if (builtin && (!definition || (definition.valueAtEpochDeg === builtin.valueAtEpochDeg
    && definition.ratePerYearArcsec === builtin.ratePerYearArcsec
    && (definition.secondOrderArcsecPerCentury2 ?? 0) === (builtin.secondOrderArcsecPerCentury2 ?? 0)))) {
    return { frame: 'sidereal', ayanamsa };
  }
  if (definition && Number.isFinite(definition.fixedOffsetDeg)) {
    return { frame: 'sidereal', ayanamsa: definition.fixedOffsetDeg };
  }
  if (definition && Number.isFinite(definition.valueAtEpochDeg)) {
    return { frame: 'sidereal', ayanamsa: { ...definition } };
  }
  throw new RangeError(`Cannot rebuild ayanamsa from meta.frame: ${JSON.stringify(metaFrame)}`);
}

function sameAyanamsa(a, b) {
  if (typeof a === 'string' && b && typeof b === 'object' && builtinAyanamsa(a)) return sameAyanamsa(builtinAyanamsa(a), b);
  if (typeof b === 'string' && a && typeof a === 'object' && builtinAyanamsa(b)) return sameAyanamsa(a, builtinAyanamsa(b));
  if (typeof a !== typeof b) return false;
  if (a && typeof a === 'object') {
    return a.valueAtEpochDeg === b.valueAtEpochDeg
      && a.ratePerYearArcsec === b.ratePerYearArcsec
      && (a.secondOrderArcsecPerCentury2 ?? 0) === (b.secondOrderArcsecPerCentury2 ?? 0);
  }
  return a === b;
}

/**
 * Frame options for a transit computed against a natal chart. Natal points and
 * transit longitudes must share one zodiac, so the transit follows the natal
 * chart's `meta.frame`. An explicit `frame` that disagrees with the chart throws:
 * recompute the natal chart in that frame instead.
 *
 * @param {object|null|undefined} natalMetaFrame - natal `meta.frame`
 * @param {object} [options] - caller's `{ frame?, ayanamsa? }`
 */
export function transitFrameOptions(natalMetaFrame, options = {}) {
  const natal = frameOptionsFromMeta(natalMetaFrame);
  if (options?.frame === undefined && options?.ayanamsa == null) return natal;
  if (options.frame === undefined) options = { ...options, frame: 'sidereal' }; // an ayanamsa alone implies sidereal
  if (options.frame !== 'tropical' && options.frame !== 'sidereal') {
    throw new RangeError(`Unknown frame: "${options.frame}". Use "tropical" or "sidereal".`);
  }
  const requested = options.frame === 'sidereal'
    ? { frame: 'sidereal', ayanamsa: options.ayanamsa }
    : { frame: 'tropical' };
  if (requested.frame !== natal.frame
    || (requested.frame === 'sidereal' && options.ayanamsa != null
      && !sameAyanamsa(requested.ayanamsa, natal.ayanamsa))) {
    throw new RangeError(
      `Transit frame ${JSON.stringify(requested)} differs from the natal chart's frame ${JSON.stringify(natal)}. `
      + 'Compute the natal chart with the same frame and ayanamsa.'
    );
  }
  return natal;
}

export default {
  AYANAMSAS,
  frameOptionsFromMeta,
  transitFrameOptions,
  VALID_AYANAMSA_IDS,
  calculateLahiriAyanamsa,
  ayanamsaOffset,
  toFrame,
  resolveFrame
};
