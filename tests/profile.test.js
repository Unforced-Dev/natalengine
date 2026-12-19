/**
 * Woven Cross-System Profile tests (`calculateFullProfile`) &
 * Astrocartography zodiac-invariance metadata checks.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateFullProfile,
  WOVEN_PLANETS
} from '../src/calculators/profile.js';
import {
  calculateHumanDesign,
  longitudeToGate,
  longitudeToLine,
  GENE_KEY_SPECTRUM
} from '../src/calculators/humandesign.js';
import {
  calculateLahiriAyanamsa,
  tropicalToSidereal,
  getRashi,
  getNakshatra
} from '../src/calculators/vedic.js';
import calculateAstroCartography from '../src/calculators/astrocartography.js';

describe('calculateFullProfile — woven cross-lens consistency', () => {
  // Barack Obama: 1961-08-04 19:24 HST (-10), Honolulu (21.3069, -157.8583)
  const profile = calculateFullProfile('1961-08-04', 19 + 24 / 60, -10, 21.3069, -157.8583, {
    geneKeysLabels: true
  });

  test('computes all 5 systems by default and builds woven.summary', () => {
    assert.ok(profile.humanDesign);
    assert.ok(profile.geneKeys);
    assert.ok(profile.tropical);
    assert.ok(profile.sidereal);
    assert.ok(profile.astrocartography);
    assert.ok(profile.woven);

    const s = profile.woven.summary;
    assert.equal(s.hdType, 'Projector');
    assert.equal(s.hdProfile, '6/2');
    assert.equal(s.hdAuthority, profile.humanDesign.authority.name);
    assert.equal(s.hdStrategy, profile.humanDesign.type.strategy);
    assert.deepEqual(s.tropicalBigThree, {
      sun: 'Leo',
      moon: 'Gemini',
      rising: 'Aquarius'
    });
    assert.equal(s.siderealMoon.rashi, profile.sidereal.moonSign.rashi.name);
    assert.equal(s.siderealMoon.nakshatra, profile.sidereal.moonSign.nakshatra.name);
    assert.equal(s.siderealMoon.pada, profile.sidereal.moonSign.nakshatra.pada);
    assert.ok(s.currentDasha?.lord);
    assert.equal(s.lifesWorkGeneKey.key, 33); // Obama Personality Sun = Gate 33.6
    assert.equal(s.lifesWorkGeneKey.shadow, GENE_KEY_SPECTRUM[33][0]);
    assert.equal(s.lifesWorkGeneKey.gift, GENE_KEY_SPECTRUM[33][1]);
    assert.equal(s.lifesWorkGeneKey.siddhi, GENE_KEY_SPECTRUM[33][2]);
  });

  test('every planet aligns across Tropical, Sidereal, Human Design, and Gene Keys for the same birth moment', () => {
    const ayanamsa = calculateLahiriAyanamsa(profile.tropical.julianDay);
    const expectedPlanets = [
      'sun', 'earth', 'moon', 'mercury', 'venus', 'mars',
      'jupiter', 'saturn', 'uranus', 'neptune', 'pluto',
      'northNode', 'southNode'
    ];
    assert.deepEqual(WOVEN_PLANETS, expectedPlanets);

    for (const p of expectedPlanets) {
      const entry = profile.woven.planets[p];
      assert.ok(entry, `woven.planets should contain ${p}`);

      // Tropical
      assert.ok(entry.tropical, `${p} should have tropical lens`);
      assert.ok(typeof entry.tropical.sign === 'string');
      assert.ok(typeof entry.tropical.degree === 'string');
      assert.ok(Number.isFinite(entry.tropical.longitude));
      assert.ok(Number.isInteger(entry.tropical.house) && entry.tropical.house >= 1 && entry.tropical.house <= 12);

      // Sidereal must equal tropical longitude - Lahiri ayanamsa
      assert.ok(entry.sidereal, `${p} should have sidereal lens`);
      const expectedSidLon = tropicalToSidereal(entry.tropical.longitude, ayanamsa);
      const expectedRashi = getRashi(expectedSidLon);
      const expectedNak = getNakshatra(expectedSidLon);
      assert.equal(entry.sidereal.rashi, expectedRashi.name, `${p} sidereal rashi alignment`);
      assert.equal(entry.sidereal.nakshatra, expectedNak.name, `${p} sidereal nakshatra alignment`);
      assert.equal(entry.sidereal.pada, expectedNak.pada, `${p} sidereal pada alignment`);

      // Human Design Personality gate/line must match tropical longitude directly
      assert.ok(entry.humanDesign?.personality, `${p} should have HD personality`);
      assert.ok(entry.humanDesign?.design, `${p} should have HD design`);
      assert.equal(entry.humanDesign.personality.gate, longitudeToGate(entry.tropical.longitude),
        `${p} Personality gate must align with tropical longitude`);
      assert.equal(entry.humanDesign.personality.line, longitudeToLine(entry.tropical.longitude),
        `${p} Personality line must align with tropical longitude`);

      // Gene Keys must match HD Personality and Design gates
      assert.ok(entry.geneKey?.personality, `${p} should have personality geneKey`);
      assert.ok(entry.geneKey?.design, `${p} should have design geneKey`);
      const pGate = entry.humanDesign.personality.gate;
      const dGate = entry.humanDesign.design.gate;
      assert.equal(entry.geneKey.personality.key, pGate);
      assert.equal(entry.geneKey.personality.shadow, GENE_KEY_SPECTRUM[pGate][0]);
      assert.equal(entry.geneKey.personality.gift, GENE_KEY_SPECTRUM[pGate][1]);
      assert.equal(entry.geneKey.personality.siddhi, GENE_KEY_SPECTRUM[pGate][2]);
      assert.equal(entry.geneKey.design.key, dGate);
      assert.equal(entry.geneKey.design.shadow, GENE_KEY_SPECTRUM[dGate][0]);
      assert.equal(entry.geneKey.design.gift, GENE_KEY_SPECTRUM[dGate][1]);
      assert.equal(entry.geneKey.design.siddhi, GENE_KEY_SPECTRUM[dGate][2]);
    }
  });

  test('respects options.systems subset, houseSystem, and location', () => {
    const partial = calculateFullProfile('1961-08-04', 19 + 24 / 60, -10, 21.3069, -157.8583, {
      systems: ['tropical', 'human_design'],
      houseSystem: 'placidus',
      location: 'Honolulu, HI'
    });
    assert.ok(partial.tropical);
    assert.equal(partial.tropical.houses.system, 'placidus');
    assert.equal(partial.woven.planets.sun.tropical.house, 6); // Placidus House 6 for Obama
    assert.ok(partial.humanDesign);
    assert.equal(partial.sidereal, null);
    assert.equal(partial.geneKeys, null);
    assert.equal(partial.astrocartography, null);
    assert.equal(partial.meta.location, 'Honolulu, HI');
    assert.equal(partial.woven.planets.sun.sidereal, undefined);
    assert.equal(partial.woven.planets.sun.geneKey, undefined);
  });

  test('Earth row is opposite the Sun and carries the HD/Gene Keys Earth activations', () => {
    const earth = profile.woven.planets.earth;
    const sun = profile.woven.planets.sun;
    assert.ok(Math.abs(((earth.tropical.longitude - sun.tropical.longitude + 360) % 360) - 180) < 1e-9);
    assert.equal(earth.humanDesign.personality.gate, profile.humanDesign.gates.personality.earth.gate);
    assert.equal(earth.humanDesign.design.gate, profile.humanDesign.gates.design.earth.gate);
    assert.equal(earth.geneKey.personality.key, profile.humanDesign.gates.personality.earth.gate);
  });

  test('rejects bad systems lists instead of silently computing nothing or everything', () => {
    assert.ok(calculateFullProfile('1990-06-15', 14.5, -5, null, null, { systems: null }).astrocartography, 'null means all systems');
    for (const systems of [[], 'tropical', ['tropical', 'astro']]) {
      assert.throws(() => calculateFullProfile('1990-06-15', 14.5, -5, null, null, { systems }), RangeError, JSON.stringify(systems));
    }
  });

  test('supports gene_keys without explicitly listing human_design', () => {
    const gkOnly = calculateFullProfile('1990-06-15', 14.5, -5, null, null, {
      systems: ['gene_keys'],
      geneKeysLabels: true
    });
    assert.ok(gkOnly.geneKeys);
    assert.equal(gkOnly.humanDesign, null);
    assert.ok(gkOnly.woven.summary.lifesWorkGeneKey.key);
    assert.ok(gkOnly.woven.planets.sun.geneKey.personality.gift);
  });

  test('astrocartography includes zodiac-invariance reference frame metadata', () => {
    const acg = calculateAstroCartography('1961-08-04', 19 + 24 / 60, -10);
    assert.equal(acg.referenceFrame.zodiacInvariant, true);
    assert.match(acg.referenceFrame.explanation, /invariant.*Tropical.*Sidereal/i);
    assert.equal(profile.astrocartography.referenceFrame.zodiacInvariant, true);
  });
});
