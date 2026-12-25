/**
 * Gene Keys Compatibility Calculator
 *
 * Analyzes compatibility between two Gene Keys profiles:
 * - Shared Gene Keys across spheres
 * - Complementary pairs (wheel-derived programming partners: gate at lon + 180°)
 * - Shared biochemical amino-acid Codon Rings
 * - Sequence alignment (Activation, Venus, Pearl)
 *
 * Respects `{ labels: false }` (default when input profiles omit labels) so
 * zero Richard Rudd Shadow/Gift/Siddhi keywords or Codon Ring names are emitted
 * unless explicitly opted in.
 */

import { isLabelsOptIn } from '../utils.js';
import {
  PROGRAMMING_PARTNERS,
  getCodonRing,
  GENE_KEY_SPECTRUM
} from '../humandesign.js';

export { PROGRAMMING_PARTNERS };

/**
 * Extract all Gene Keys from a profile as a simple set
 */
function extractAllKeys(profile) {
  const keys = new Set();

  if (profile.activationSequence) {
    keys.add(profile.activationSequence.lifeWork?.key);
    keys.add(profile.activationSequence.evolution?.key);
    keys.add(profile.activationSequence.radiance?.key);
    keys.add(profile.activationSequence.purpose?.key);
  }

  if (profile.venusSequence) {
    keys.add(profile.venusSequence.attraction?.key);
    keys.add(profile.venusSequence.iq?.key);
    keys.add(profile.venusSequence.eq?.key);
    keys.add(profile.venusSequence.sq?.key);
  }

  if (profile.pearlSequence) {
    keys.add(profile.pearlSequence.vocation?.key);
    keys.add(profile.pearlSequence.culture?.key);
    keys.add(profile.pearlSequence.pearl?.key);
  }

  keys.delete(undefined);
  keys.delete(null);

  return keys;
}

/**
 * Find which spheres a Gene Key appears in for a profile
 */
function findSpheresForKey(profile, key) {
  const spheres = [];

  if (profile.activationSequence?.lifeWork?.key === key) spheres.push("Life's Work");
  if (profile.activationSequence?.evolution?.key === key) spheres.push('Evolution');
  if (profile.activationSequence?.radiance?.key === key) spheres.push('Radiance');
  if (profile.activationSequence?.purpose?.key === key) spheres.push('Purpose');

  if (profile.venusSequence?.attraction?.key === key) spheres.push('Attraction');
  if (profile.venusSequence?.iq?.key === key) spheres.push('IQ');
  if (profile.venusSequence?.eq?.key === key) spheres.push('EQ');
  if (profile.venusSequence?.sq?.key === key) spheres.push('SQ');

  if (profile.pearlSequence?.vocation?.key === key) spheres.push('Vocation');
  if (profile.pearlSequence?.culture?.key === key) spheres.push('Culture');
  if (profile.pearlSequence?.pearl?.key === key) spheres.push('Pearl');

  return spheres;
}

/**
 * Find shared Gene Keys between two profiles
 */
function findSharedKeys(profileA, profileB, labels) {
  const keysA = extractAllKeys(profileA);
  const keysB = extractAllKeys(profileB);

  const shared = [];

  for (const key of keysA) {
    if (keysB.has(key)) {
      const spheresA = findSpheresForKey(profileA, key);
      const spheresB = findSpheresForKey(profileB, key);
      const codonRing = getCodonRing(key, { labels });

      const entry = {
        key,
        codonRing,
        spheresA,
        spheresB,
        resonance: spheresA.some(s => spheresB.includes(s))
          ? 'Same sphere - deep recognition'
          : 'Different spheres - complementary expression'
      };

      if (labels) {
        const triad = GENE_KEY_SPECTRUM[key] || ['', '', ''];
        entry.shadow = triad[0];
        entry.gift = triad[1];
        entry.siddhi = triad[2];
      }

      shared.push(entry);
    }
  }

  return shared;
}

/**
 * Find complementary programming partner pairs (derived from wheel +180°)
 */
function findComplementaryPairs(profileA, profileB, labels) {
  const keysA = extractAllKeys(profileA);
  const keysB = extractAllKeys(profileB);
  const pairs = [];

  for (const keyA of keysA) {
    const partner = PROGRAMMING_PARTNERS[keyA];
    if (partner && keysB.has(partner)) {
      const entry = {
        keyA,
        keyB: partner,
        spheresA: findSpheresForKey(profileA, keyA),
        spheresB: findSpheresForKey(profileB, partner),
        relationship: 'Programming Partners',
        growthPath: labels
          ? `Keys ${keyA} (${GENE_KEY_SPECTRUM[keyA]?.[1] || keyA}) and ${partner} (${GENE_KEY_SPECTRUM[partner]?.[1] || partner}) form a wheel-opposite programming partner polarity`
          : `Keys ${keyA} and ${partner} are wheel-opposite programming partners (180° polarity)`
      };
      pairs.push(entry);
    }
  }

  // Deduplicate (since pairs are symmetric involutions)
  const seen = new Set();
  return pairs.filter(pair => {
    const k = [pair.keyA, pair.keyB].sort((a, b) => a - b).join('-');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Find biochemical amino-acid Codon Rings shared across both profiles
 */
function findSharedCodonRings(profileA, profileB, labels) {
  const keysA = extractAllKeys(profileA);
  const keysB = extractAllKeys(profileB);

  const ringsA = new Map();
  for (const k of keysA) {
    const ring = getCodonRing(k, { labels });
    if (!ring) continue;
    if (!ringsA.has(ring.id)) ringsA.set(ring.id, { ring, keysA: [] });
    ringsA.get(ring.id).keysA.push(k);
  }

  const ringsB = new Map();
  for (const k of keysB) {
    const ring = getCodonRing(k, { labels });
    if (!ring) continue;
    if (!ringsB.has(ring.id)) ringsB.set(ring.id, { ring, keysB: [] });
    ringsB.get(ring.id).keysB.push(k);
  }

  const shared = [];
  for (const [ringId, dataA] of ringsA.entries()) {
    const dataB = ringsB.get(ringId);
    if (!dataB) continue;
    shared.push({
      id: dataA.ring.id,
      aminoAcid: dataA.ring.aminoAcid,
      ...(dataA.ring.name ? { name: dataA.ring.name } : {}),
      gates: dataA.ring.gates,
      keysA: dataA.keysA.sort((a, b) => a - b),
      keysB: dataB.keysB.sort((a, b) => a - b)
    });
  }

  return shared;
}

/**
 * Analyze Activation Sequence alignment
 */
function analyzeActivationAlignment(profileA, profileB) {
  const seqA = profileA.activationSequence;
  const seqB = profileB.activationSequence;

  if (!seqA || !seqB) {
    return { lifeWorkHarmony: 0.5, evolutionSync: 0.5, purposeConnection: 0.5, description: 'Incomplete data' };
  }

  const lifeWorkMatch = seqA.lifeWork?.key === seqB.lifeWork?.key;
  const lifeWorkPartner = PROGRAMMING_PARTNERS[seqA.lifeWork?.key] === seqB.lifeWork?.key;

  const purposeMatch = seqA.purpose?.key === seqB.purpose?.key;
  const purposePartner = PROGRAMMING_PARTNERS[seqA.purpose?.key] === seqB.purpose?.key;

  const crossSupport =
    seqA.lifeWork?.key === seqB.evolution?.key ||
    seqB.lifeWork?.key === seqA.evolution?.key;

  const lifeWorkHarmony = lifeWorkMatch ? 1.0 : lifeWorkPartner ? 0.85 : 0.5;
  const purposeConnection = purposeMatch ? 1.0 : purposePartner ? 0.85 : crossSupport ? 0.75 : 0.5;

  let description = '';
  if (lifeWorkMatch) {
    description = "Same Life's Work Key - shared primary theme";
  } else if (lifeWorkPartner) {
    description = "Life's Work Keys are programming partners - opposite polarities on the wheel";
  } else if (crossSupport) {
    description = "One's Life's Work matches the other's Evolution - cross-polarity support";
  } else {
    description = 'Different primary keys across Activation Sequence';
  }

  return {
    lifeWorkHarmony,
    evolutionSync: crossSupport ? 0.8 : 0.5,
    purposeConnection,
    description
  };
}

/**
 * Analyze Venus Sequence (relationships/emotional)
 */
function analyzeVenusAlignment(profileA, profileB) {
  const venusA = profileA.venusSequence;
  const venusB = profileB.venusSequence;

  if (!venusA || !venusB) {
    return { attractionDynamic: 'Unknown', emotionalResonance: 0.5, description: 'Incomplete data' };
  }

  const attractionMatch = venusA.attraction?.key === venusB.attraction?.key;
  const attractionPartner = PROGRAMMING_PARTNERS[venusA.attraction?.key] === venusB.attraction?.key;

  const eqMatch = venusA.eq?.key === venusB.eq?.key;
  const eqPartner = PROGRAMMING_PARTNERS[venusA.eq?.key] === venusB.eq?.key;

  const sqMatch = venusA.sq?.key === venusB.sq?.key;

  let attractionDynamic = 'Standard';
  let emotionalResonance = 0.5;

  if (attractionMatch) {
    attractionDynamic = 'Mirror';
    emotionalResonance = 0.9;
  } else if (attractionPartner) {
    attractionDynamic = 'Magnetic';
    emotionalResonance = 0.85;
  } else if (eqMatch || eqPartner) {
    attractionDynamic = 'Emotionally Aligned';
    emotionalResonance = 0.75;
  }

  let description = '';
  if (attractionMatch) {
    description = `Both have Key ${venusA.attraction?.key} in Attraction - mirrored relational pattern`;
  } else if (attractionPartner) {
    description = `Attraction Keys ${venusA.attraction?.key} and ${venusB.attraction?.key} are programming partners - 180° polarity`;
  } else if (eqMatch) {
    description = `Same EQ Key (${venusA.eq?.key}) - aligned emotional processing`;
  } else {
    description = 'Different Venus sequence keys - complementary relational patterns';
  }

  return {
    attractionDynamic,
    emotionalResonance,
    sqAlignment: sqMatch ? 'Aligned' : 'Complementary',
    description
  };
}

/**
 * Analyze Pearl Sequence (prosperity/vocation)
 */
function analyzePearlAlignment(profileA, profileB) {
  const pearlA = profileA.pearlSequence;
  const pearlB = profileB.pearlSequence;

  if (!pearlA || !pearlB) {
    return { vocationalSynergy: 0.5, prosperityConnection: 0.5, description: 'Incomplete data' };
  }

  const vocationMatch = pearlA.vocation?.key === pearlB.vocation?.key;
  const vocationPartner = PROGRAMMING_PARTNERS[pearlA.vocation?.key] === pearlB.vocation?.key;

  const pearlMatch = pearlA.pearl?.key === pearlB.pearl?.key;
  const pearlPartner = PROGRAMMING_PARTNERS[pearlA.pearl?.key] === pearlB.pearl?.key;

  let vocationalSynergy = 0.5;
  let prosperityConnection = 0.5;

  if (vocationMatch) {
    vocationalSynergy = 0.9;
  } else if (vocationPartner) {
    vocationalSynergy = 0.8;
  }

  if (pearlMatch) {
    prosperityConnection = 0.9;
  } else if (pearlPartner) {
    prosperityConnection = 0.8;
  }

  let description = '';
  if (vocationMatch && pearlMatch) {
    description = 'Matching Vocation and Pearl keys - strong shared vocational focus';
  } else if (vocationPartner || pearlPartner) {
    description = 'Programming partner alignment in Vocation or Pearl sphere';
  } else {
    description = 'Distinct Pearl sequence keys - varied vocational perspectives';
  }

  return {
    vocationalSynergy,
    prosperityConnection,
    description
  };
}

/**
 * Generate summary text
 */
function generateSummary(sharedKeys, complementaryPairs, sharedCodonRings, activationAlignment, venusAlignment) {
  const parts = [];

  if (sharedKeys.length > 0) {
    parts.push(`${sharedKeys.length} shared Gene Key${sharedKeys.length > 1 ? 's' : ''}.`);
  }

  if (complementaryPairs.length > 0) {
    parts.push(`${complementaryPairs.length} programming partner pair${complementaryPairs.length > 1 ? 's' : ''}.`);
  }

  if (sharedCodonRings.length > 0) {
    parts.push(`${sharedCodonRings.length} shared amino-acid codon ring${sharedCodonRings.length > 1 ? 's' : ''}.`);
  }

  parts.push(activationAlignment.description + '.');

  if (venusAlignment.attractionDynamic !== 'Standard') {
    parts.push(`Venus alignment: ${venusAlignment.attractionDynamic}.`);
  }

  return parts.join(' ');
}

/**
 * Main comparison function
 * @param {Object} profileA - First person's Gene Keys profile
 * @param {Object} profileB - Second person's Gene Keys profile
 * @param {Object} [options={}]
 * @param {boolean} [options.labels] - Include Rudd spectrum/ring labels (defaults to input profile label mode)
 * @returns {Object} Compatibility analysis
 */
export function compareGeneKeys(profileA, profileB, options = {}) {
  // Without the option, follow profileA; one with no meta.labels counts as labelled if it carries the words
  const labels = isLabelsOptIn(options?.labels !== undefined
    ? options.labels
    : profileA?.meta?.labels ?? Boolean(profileA?.activationSequence?.lifeWork?.shadow));

  const sharedKeys = findSharedKeys(profileA, profileB, labels);
  const complementaryPairs = findComplementaryPairs(profileA, profileB, labels);
  const sharedCodonRings = findSharedCodonRings(profileA, profileB, labels);

  const activationAlignment = analyzeActivationAlignment(profileA, profileB);
  const venusAlignment = analyzeVenusAlignment(profileA, profileB);
  const pearlAlignment = analyzePearlAlignment(profileA, profileB);

  const summary = generateSummary(
    sharedKeys,
    complementaryPairs,
    sharedCodonRings,
    activationAlignment,
    venusAlignment
  );

  return {
    sharedKeys,
    complementaryPairs,
    sharedCodonRings,
    activationAlignment,
    venusAlignment,
    pearlAlignment,
    summary,
    meta: { labels },
    stats: {
      sharedKeysCount: sharedKeys.length,
      complementaryPairsCount: complementaryPairs.length,
      sharedCodonRingsCount: sharedCodonRings.length,
      hasLifeWorkConnection: activationAlignment.lifeWorkHarmony >= 0.8,
      hasVenusConnection: venusAlignment.emotionalResonance >= 0.75,
      hasPearlConnection: pearlAlignment.vocationalSynergy >= 0.75
    }
  };
}

export default compareGeneKeys;
