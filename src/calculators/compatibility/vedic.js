/**
 * Vedic (Jyotish) Ashtakoota (36-Point Gun Milan) Compatibility Calculator
 *
 * Computes the classical 8 Kutas from both charts' sidereal Moon Rashi
 * (sign, 1–12) and Nakshatra (lunar mansion, 1–27):
 *
 * 1. Varna (max 1)         — Spiritual/temperament alignment
 * 2. Vashya (max 2)        — Mutual attraction and magnetic harmony
 * 3. Tara (max 3)          — Nakshatra resonance and rhythm
 * 4. Yoni (max 4)          — Instinctual / physical compatibility (14 animals)
 * 5. Graha Maitri (max 5)  — Planetary friendship of Moon Rashi lords
 * 6. Gana (max 6)          — Nature (Deva / Manushya / Rakshasa)
 * 7. Bhakoot (max 7)       — Rashi-to-Rashi angular relationship
 * 8. Nadi (max 8)          — Constitutional / vitality polarity (Adi / Madhya / Antya)
 *
 * Total possible score: 36 points.
 */

// Rashi index 0..11 (Mesha=0 .. Meena=11)
// Varna ranks: Brahmin=4 (Water), Kshatriya=3 (Fire), Vaishya=2 (Earth), Shudra=1 (Air)
const RASHI_VARNA = [
  'Kshatriya', 'Vaishya', 'Shudra', 'Brahmin',
  'Kshatriya', 'Vaishya', 'Shudra', 'Brahmin',
  'Kshatriya', 'Vaishya', 'Shudra', 'Brahmin'
];
const VARNA_RANK = { Shudra: 1, Vaishya: 2, Kshatriya: 3, Brahmin: 4 };

// Vashya groups by Rashi (0..11)
// Chatushpada (quadruped), Manava (human), Jalachara (water), Vanachara (wild/Leo), Keeta (insect/Scorpio)
const RASHI_VASHYA = [
  'Chatushpada', 'Chatushpada', 'Manava', 'Jalachara',
  'Vanachara', 'Manava', 'Manava', 'Keeta',
  'Chatushpada', 'Jalachara', 'Manava', 'Jalachara'
];

const VASHYA_SCORE = {
  Chatushpada: { Chatushpada: 2, Manava: 1, Jalachara: 1, Vanachara: 0.5, Keeta: 1 },
  Manava:      { Chatushpada: 1, Manava: 2, Jalachara: 0.5, Vanachara: 0, Keeta: 1 },
  Jalachara:   { Chatushpada: 1, Manava: 0.5, Jalachara: 2, Vanachara: 1, Keeta: 1 },
  Vanachara:   { Chatushpada: 0.5, Manava: 0, Jalachara: 1, Vanachara: 2, Keeta: 0 },
  Keeta:       { Chatushpada: 1, Manava: 1, Jalachara: 1, Vanachara: 0, Keeta: 2 }
};

// Yoni (animal) for each of the 27 Nakshatras (1-indexed 1..27 -> index 0..26)
const NAKSHATRA_YONI = [
  'Horse', 'Elephant', 'Sheep', 'Serpent', 'Serpent', 'Dog', 'Cat', 'Sheep', 'Cat',
  'Rat', 'Rat', 'Cow', 'Buffalo', 'Tiger', 'Buffalo', 'Tiger', 'Deer', 'Deer',
  'Dog', 'Monkey', 'Mongoose', 'Monkey', 'Lion', 'Horse', 'Lion', 'Cow', 'Elephant'
];

// Classical Yoni enemies (score 0)
const YONI_ENEMIES = new Set([
  'Cow:Tiger', 'Tiger:Cow',
  'Elephant:Lion', 'Lion:Elephant',
  'Horse:Buffalo', 'Buffalo:Horse',
  'Dog:Deer', 'Deer:Dog',
  'Mongoose:Serpent', 'Serpent:Mongoose',
  'Monkey:Sheep', 'Sheep:Monkey',
  'Cat:Rat', 'Rat:Cat'
]);

const YONI_FRIENDS = new Set([
  'Horse:Deer', 'Deer:Horse',
  'Elephant:Sheep', 'Sheep:Elephant',
  'Cow:Buffalo', 'Buffalo:Cow',
  'Monkey:Dog', 'Dog:Monkey',
  'Lion:Tiger', 'Tiger:Lion',
  'Cat:Serpent', 'Serpent:Cat',
  'Rat:Mongoose', 'Mongoose:Rat'
]);

// Natural planetary friendships (Naisargika Maitri) for Moon Rashi lords
const PLANET_FRIENDS = {
  Sun:     { friends: ['Moon', 'Mars', 'Jupiter'], neutrals: ['Mercury'], enemies: ['Venus', 'Saturn'] },
  Moon:    { friends: ['Sun', 'Mercury'], neutrals: ['Mars', 'Jupiter', 'Venus', 'Saturn'], enemies: [] },
  Mars:    { friends: ['Sun', 'Moon', 'Jupiter'], neutrals: ['Venus', 'Saturn'], enemies: ['Mercury'] },
  Mercury: { friends: ['Sun', 'Venus'], neutrals: ['Mars', 'Jupiter', 'Saturn'], enemies: ['Moon'] },
  Jupiter: { friends: ['Sun', 'Moon', 'Mars'], neutrals: ['Saturn'], enemies: ['Mercury', 'Venus'] },
  Venus:   { friends: ['Mercury', 'Saturn'], neutrals: ['Mars', 'Jupiter'], enemies: ['Sun', 'Moon'] },
  Saturn:  { friends: ['Mercury', 'Venus'], neutrals: ['Jupiter'], enemies: ['Sun', 'Moon', 'Mars'] }
};

// Gana for each of the 27 Nakshatras (0..26): Deva, Manushya, Rakshasa
const NAKSHATRA_GANA = [
  'Deva', 'Manushya', 'Rakshasa', 'Manushya', 'Deva', 'Manushya', 'Deva', 'Deva', 'Rakshasa',
  'Rakshasa', 'Manushya', 'Manushya', 'Deva', 'Rakshasa', 'Deva', 'Rakshasa', 'Deva', 'Rakshasa',
  'Rakshasa', 'Manushya', 'Manushya', 'Deva', 'Rakshasa', 'Rakshasa', 'Manushya', 'Manushya', 'Deva'
];

// Nadi for each of the 27 Nakshatras (0..26): Adi, Madhya, Antya (serpentine pattern 1-2-3-3-2-1...)
const NAKSHATRA_NADI = [
  'Adi', 'Madhya', 'Antya', 'Antya', 'Madhya', 'Adi', 'Adi', 'Madhya', 'Antya',
  'Antya', 'Madhya', 'Adi', 'Adi', 'Madhya', 'Antya', 'Antya', 'Madhya', 'Adi',
  'Adi', 'Madhya', 'Antya', 'Antya', 'Madhya', 'Adi', 'Adi', 'Madhya', 'Antya'
];

function relation(lordA, lordB) {
  if (lordA === lordB) return 'same';
  const entry = PLANET_FRIENDS[lordA];
  if (!entry) return 'neutral';
  if (entry.friends.includes(lordB)) return 'friend';
  if (entry.enemies.includes(lordB)) return 'enemy';
  return 'neutral';
}

function scoreGrahaMaitri(lordA, lordB) {
  if (lordA === lordB) return 5;
  const rAB = relation(lordA, lordB);
  const rBA = relation(lordB, lordA);
  if (rAB === 'friend' && rBA === 'friend') return 5;
  if ((rAB === 'friend' && rBA === 'neutral') || (rAB === 'neutral' && rBA === 'friend')) return 4;
  if (rAB === 'neutral' && rBA === 'neutral') return 3;
  if ((rAB === 'friend' && rBA === 'enemy') || (rAB === 'enemy' && rBA === 'friend')) return 1;
  if ((rAB === 'neutral' && rBA === 'enemy') || (rAB === 'enemy' && rBA === 'neutral')) return 0.5;
  return 0;
}

function scoreTara(nakIdxA, nakIdxB) {
  const isAuspicious = (from, to) => {
    const rem = (((to - from + 27) % 27) + 1) % 9;
    // Auspicious Taras: 1 (Janma, neutral-good), 2 (Sampat), 4 (Kshema), 6 (Sadhaka), 8 (Mitra), 0/9 (Parama Mitra)
    // Challenging Taras: 3 (Vipat), 5 (Pratyari), 7 (Naidhana)
    return rem !== 3 && rem !== 5 && rem !== 7;
  };
  const aToB = isAuspicious(nakIdxA, nakIdxB);
  const bToA = isAuspicious(nakIdxB, nakIdxA);
  if (aToB && bToA) return 3;
  if (aToB || bToA) return 1.5;
  return 0;
}

function scoreYoni(yoniA, yoniB) {
  if (yoniA === yoniB) return 4;
  if (YONI_ENEMIES.has(`${yoniA}:${yoniB}`)) return 0;
  if (YONI_FRIENDS.has(`${yoniA}:${yoniB}`)) return 3;
  return 2;
}

function scoreGana(ganaA, ganaB) {
  if (ganaA === ganaB) return 6;
  const pair = new Set([ganaA, ganaB]);
  if (pair.has('Deva') && pair.has('Manushya')) return 5;
  if (pair.has('Deva') && pair.has('Rakshasa')) return 1;
  return 0; // Manushya + Rakshasa
}

function scoreBhakoot(rashiIdxA, rashiIdxB, lordA, lordB) {
  const dist = ((rashiIdxB - rashiIdxA + 12) % 12) + 1;
  // Classical favorable distances: 1/1, 1/7 (7), 3/11 (3, 11), 4/10 (4, 10)
  // Dosha distances: 2/12 (2, 12), 5/9 (5, 9), 6/8 (6, 8)
  const favorable = dist === 1 || dist === 3 || dist === 4 || dist === 7 || dist === 10 || dist === 11;
  if (favorable) return { points: 7, distance: dist, cancelled: false };
  // Cancellation when Moon lords are identical or mutual friends
  const cancelled = lordA === lordB || (relation(lordA, lordB) === 'friend' && relation(lordB, lordA) === 'friend');
  return { points: 0, distance: dist, cancelled };
}

/**
 * Compare two Vedic charts via classical Ashtakoota (36-point Gun Milan).
 *
 * @param {object} vedicA - Result from calculateVedic()
 * @param {object} vedicB - Result from calculateVedic()
 * @returns {object} Ashtakoota breakdown, total score out of 36, and Moon comparison
 */
export function compareVedic(vedicA, vedicB) {
  const moonA = vedicA?.positions?.moon;
  const moonB = vedicB?.positions?.moon;

  if (!moonA?.rashi || !moonB?.rashi || !moonA?.nakshatra || !moonB?.nakshatra) {
    throw new RangeError('compareVedic requires two valid Vedic chart objects with Moon rashi and nakshatra');
  }

  const rashiIdxA = (moonA.rashi.index ?? 1) - 1;
  const rashiIdxB = (moonB.rashi.index ?? 1) - 1;
  const nakIdxA = (moonA.nakshatra.number ?? 1) - 1;
  const nakIdxB = (moonB.nakshatra.number ?? 1) - 1;

  const lordA = moonA.rashi.ruler;
  const lordB = moonB.rashi.ruler;

  // 1. Varna (max 1) — symmetric comparison of elemental temperament
  const varnaA = RASHI_VARNA[rashiIdxA];
  const varnaB = RASHI_VARNA[rashiIdxB];
  const varnaPoints = varnaA === varnaB ? 1 : (Math.abs(VARNA_RANK[varnaA] - VARNA_RANK[varnaB]) <= 1 ? 0.5 : 0);

  // 2. Vashya (max 2)
  const vashyaA = RASHI_VASHYA[rashiIdxA];
  const vashyaB = RASHI_VASHYA[rashiIdxB];
  const vashyaPoints = VASHYA_SCORE[vashyaA]?.[vashyaB] ?? 1;

  // 3. Tara (max 3)
  const taraPoints = scoreTara(nakIdxA, nakIdxB);

  // 4. Yoni (max 4)
  const yoniA = NAKSHATRA_YONI[nakIdxA];
  const yoniB = NAKSHATRA_YONI[nakIdxB];
  const yoniPoints = scoreYoni(yoniA, yoniB);

  // 5. Graha Maitri (max 5)
  const maitriPoints = scoreGrahaMaitri(lordA, lordB);

  // 6. Gana (max 6)
  const ganaA = NAKSHATRA_GANA[nakIdxA];
  const ganaB = NAKSHATRA_GANA[nakIdxB];
  const ganaPoints = scoreGana(ganaA, ganaB);

  // 7. Bhakoot (max 7)
  const bhakoot = scoreBhakoot(rashiIdxA, rashiIdxB, lordA, lordB);

  // 8. Nadi (max 8)
  const nadiA = NAKSHATRA_NADI[nakIdxA];
  const nadiB = NAKSHATRA_NADI[nakIdxB];
  const nadiPoints = nadiA !== nadiB ? 8 : 0;

  const kutas = {
    varna:       { points: varnaPoints, max: 1, personA: varnaA, personB: varnaB },
    vashya:      { points: vashyaPoints, max: 2, personA: vashyaA, personB: vashyaB },
    tara:        { points: taraPoints, max: 3, personA: moonA.nakshatra.name, personB: moonB.nakshatra.name },
    yoni:        { points: yoniPoints, max: 4, personA: yoniA, personB: yoniB },
    grahaMaitri: { points: maitriPoints, max: 5, personA: lordA, personB: lordB },
    gana:        { points: ganaPoints, max: 6, personA: ganaA, personB: ganaB },
    bhakoot:     { points: bhakoot.points, max: 7, distance: bhakoot.distance, doshaCancelled: bhakoot.cancelled },
    nadi:        { points: nadiPoints, max: 8, personA: nadiA, personB: nadiB }
  };

  const totalPoints = Math.round(
    (varnaPoints + vashyaPoints + taraPoints + yoniPoints + maitriPoints + ganaPoints + bhakoot.points + nadiPoints) * 10
  ) / 10;
  const maxPoints = 36;
  const percentage = Math.round((totalPoints / maxPoints) * 100);

  let verdict;
  if (totalPoints >= 28) verdict = 'Excellent';
  else if (totalPoints >= 24) verdict = 'Very Good';
  else if (totalPoints >= 18) verdict = 'Good';
  else verdict = 'Challenging';

  return {
    system: 'Ashtakoota (Gun Milan)',
    method: 'symmetric (no bride/groom roles): Gana D-M 5, D-R 1, M-R 0; Varna 1 same, 0.5 adjacent, 0 otherwise',
    totalPoints,
    maxPoints,
    percentage,
    verdict,
    moonComparison: {
      personA: {
        rashi: moonA.rashi.name,
        westernSign: moonA.rashi.westernName,
        nakshatra: moonA.nakshatra.name,
        pada: moonA.nakshatra.pada,
        lord: lordA
      },
      personB: {
        rashi: moonB.rashi.name,
        westernSign: moonB.rashi.westernName,
        nakshatra: moonB.nakshatra.name,
        pada: moonB.nakshatra.pada,
        lord: lordB
      }
    },
    kutas,
    summary: `Ashtakoota score ${totalPoints}/${maxPoints} (${percentage}%, ${verdict}): ${moonA.rashi.name}/${moonA.nakshatra.name} meets ${moonB.rashi.name}/${moonB.nakshatra.name}.`
  };
}

export default compareVedic;
