/**
 * Ayanamsa Registry & Zodiac Frame Tests (natalengine 1.8.0)
 *
 * Verifies:
 * - Built-in ayanamsa registry (lahiri, fagan-bradley, true-sidereal-midpoint)
 * - Numeric fixed offset & custom precessed object overrides
 * - Strict error handling (unknown id, sidereal without ayanamsa)
 * - `frame: 'sidereal', ayanamsa: 0` === `frame: 'tropical'` in every field except `meta.frame`
 * - Chimenti True Sidereal (Midpoint) precession verification across Births A, B, C (07 §2.3)
 * - Variable (Color/Tone/Base) shifts consistently under sidereal frames
 * - Astrology signs/houses shift while aspects stay invariant
 * - calculateFullProfile orthogonality between `frame` and Vedic `systems: ['sidereal']`
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  AYANAMSAS,
  ayanamsaOffset,
  toFrame,
  calculateLahiriAyanamsa
} from '../src/calculators/ayanamsa.js';
import { calculateLahiriAyanamsa as vedicLahiri } from '../src/calculators/vedic.js';
import calculateHumanDesign, {
  calculateGeneKeys,
  longitudeToColor,
  longitudeToTone
} from '../src/calculators/humandesign.js';
import calculateAstrology from '../src/calculators/astrology.js';
import calculateVedic from '../src/calculators/vedic.js';
import calculateAstroCartography from '../src/calculators/astrocartography.js';
import calculateFullProfile from '../src/calculators/profile.js';
import { dateToJulianDay } from '../src/calculators/astronomy.js';

describe('Ayanamsa Registry', () => {
  test('exports lahiri, fagan-bradley, true-sidereal-midpoint and re-exports calculateLahiriAyanamsa in vedic.js', () => {
    assert.ok(AYANAMSAS.lahiri);
    assert.ok(AYANAMSAS['fagan-bradley']);
    assert.ok(AYANAMSAS['true-sidereal-midpoint']);
    assert.equal(calculateLahiriAyanamsa, vedicLahiri);

    const jd2000 = 2451545.0;
    assert.ok(Math.abs(ayanamsaOffset('lahiri', jd2000) - 23.856944) < 1e-6);
    assert.ok(Math.abs(ayanamsaOffset('fagan-bradley', jd2000) - 24.7403) < 1e-6);
    assert.ok(Math.abs(ayanamsaOffset('true-sidereal-midpoint', jd2000) - 31.2816) < 1e-6);
  });

  test('supports fixed numeric offsets and custom precessed definition objects', () => {
    const jd2026 = dateToJulianDay(2026, 1, 1, 12);
    assert.equal(ayanamsaOffset(25.5, jd2026), 25.5);
    assert.equal(ayanamsaOffset(0, jd2026), 0);

    const custom = ayanamsaOffset({ valueAtEpochDeg: 31.2816, ratePerYearArcsec: 50.291, epoch: 'J2000' }, jd2026);
    assert.ok(Math.abs(custom - ayanamsaOffset('true-sidereal-midpoint', jd2026)) < 1e-9);
  });

  test('toFrame wraps cleanly into [0, 360)', () => {
    assert.equal(toFrame(10, 25), 345);
    assert.equal(toFrame(25, 25), 0);
    assert.equal(toFrame(359.5, 0), 359.5);
    assert.equal(toFrame(0, 360), 0);
  });

  test('unknown ayanamsa id throws RangeError listing valid ids', () => {
    assert.throws(
      () => ayanamsaOffset('nonexistent-ayanamsa', 2451545.0),
      (err) => err instanceof RangeError && /lahiri/.test(err.message) && /fagan-bradley/.test(err.message) && /true-sidereal-midpoint/.test(err.message)
    );
  });

  test('frame: "sidereal" without ayanamsa throws RangeError (no silent default)', () => {
    assert.throws(() => calculateHumanDesign('1990-06-15', 14.5, -5, { frame: 'sidereal' }), RangeError);
    assert.throws(() => calculateAstrology('1990-06-15', 14.5, -5, 40.7128, -74.006, { frame: 'sidereal' }), RangeError);
    assert.throws(() => calculateFullProfile('1990-06-15', 14.5, -5, 40.7128, -74.006, { frame: 'sidereal' }), RangeError);
  });
});

describe('Zero-offset Equivalence: frame: sidereal + ayanamsa: 0 === frame: tropical', () => {
  test('calculateHumanDesign matches in EVERY field except meta.frame', () => {
    const trop = calculateHumanDesign('1985-06-15', 14.5, -6, { frame: 'tropical' });
    const sid0 = calculateHumanDesign('1985-06-15', 14.5, -6, { frame: 'sidereal', ayanamsa: 0 });

    assert.equal(trop.meta.frame.zodiac, 'tropical');
    assert.equal(trop.meta.frame.ayanamsa, null);
    assert.equal(trop.meta.frame.offsetDeg, 0);

    assert.equal(sid0.meta.frame.zodiac, 'sidereal');
    assert.equal(sid0.meta.frame.ayanamsa, 0);
    assert.equal(sid0.meta.frame.offsetDeg, 0);

    const tropCopy = structuredClone(trop);
    const sid0Copy = structuredClone(sid0);
    delete tropCopy.meta.frame;
    delete sid0Copy.meta.frame;

    assert.deepEqual(sid0Copy, tropCopy);
  });

  test('calculateAstrology matches in EVERY field except meta.frame', () => {
    const trop = calculateAstrology('1961-08-04', 19.4, -10, 21.3069, -157.8583, { houseSystem: 'placidus' });
    const sid0 = calculateAstrology('1961-08-04', 19.4, -10, 21.3069, -157.8583, {
      houseSystem: 'placidus',
      frame: 'sidereal',
      ayanamsa: 0
    });

    const tropCopy = structuredClone(trop);
    const sid0Copy = structuredClone(sid0);
    delete tropCopy.meta.frame;
    delete sid0Copy.meta.frame;

    assert.deepEqual(sid0Copy, tropCopy);
  });
});

describe('True Sidereal (Midpoint) Precession Verification (07 §2.3 Chimenti Reference)', () => {
  test('Birth A (1955-02-24 19:15 UTC-8): offset 30.6551°, Sun 41.4, Mars 25.1, Profile 4/6', () => {
    const hd = calculateHumanDesign('1955-02-24', 19.25, -8, {
      frame: 'sidereal',
      ayanamsa: 'true-sidereal-midpoint'
    });
    const gk = calculateGeneKeys(hd);

    assert.ok(Math.abs(hd.meta.frame.offsetDeg - 30.6551) <= 0.0002, `got ${hd.meta.frame.offsetDeg}`);
    assert.equal(`${hd.gates.personality.sun.gate}.${hd.gates.personality.sun.line}`, '41.4');
    assert.equal(`${hd.gates.personality.mars.gate}.${hd.gates.personality.mars.line}`, '25.1');
    assert.equal(hd.type.name, 'Manifesting Generator');
    assert.equal(hd.authority.name, 'Sacral Authority');
    assert.equal(hd.profile.numbers, '4/6');
    assert.equal(gk.activationSequence.lifeWork.keyLine, '41.4');
    assert.equal(gk.meta.frame.ayanamsa, 'true-sidereal-midpoint');
  });

  test('Birth B (1985-06-15 14:30 UTC-6): offset 31.0784°, Sun 23.6, Profile 6/2', () => {
    const hd = calculateHumanDesign('1985-06-15', 14.5, -6, {
      frame: 'sidereal',
      ayanamsa: 'true-sidereal-midpoint'
    });
    const gk = calculateGeneKeys(hd);

    assert.ok(Math.abs(hd.meta.frame.offsetDeg - 31.0784) <= 0.0002, `got ${hd.meta.frame.offsetDeg}`);
    assert.equal(`${hd.gates.personality.sun.gate}.${hd.gates.personality.sun.line}`, '23.6');
    assert.equal(hd.profile.numbers, '6/2');
    assert.equal(gk.activationSequence.lifeWork.keyLine, '23.6');
    assert.equal(gk.activationSequence.evolution.keyLine, '43.6');
  });

  test('Birth C (2010-09-01 12:00 UTC+1): offset 31.4306°, Sun 31.6, Profile 6/2, Generator', () => {
    const hd = calculateHumanDesign('2010-09-01', 12, 1, {
      frame: 'sidereal',
      ayanamsa: 'true-sidereal-midpoint'
    });

    assert.ok(Math.abs(hd.meta.frame.offsetDeg - 31.4306) <= 0.0002, `got ${hd.meta.frame.offsetDeg}`);
    assert.equal(`${hd.gates.personality.sun.gate}.${hd.gates.personality.sun.line}`, '31.6');
    assert.equal(hd.type.name, 'Generator');
    assert.equal(hd.authority.name, 'Emotional Authority');
    assert.equal(hd.profile.numbers, '6/2');
    assert.match(hd.incarnationCross.name, /Alpha/);
  });

  test('Variable (Color/Tone) shifts consistently with frame positions and preserves tropicalLongitude', () => {
    const trop = calculateHumanDesign('1985-06-15', 14.5, -6);
    const sid = calculateHumanDesign('1985-06-15', 14.5, -6, {
      frame: 'sidereal',
      ayanamsa: 'true-sidereal-midpoint'
    });

    // Each activation preserves tropicalLongitude matching the tropical chart
    assert.ok(Math.abs(sid.gates.personality.sun.tropicalLongitude - trop.gates.personality.sun.longitude) < 1e-9);
    assert.ok(Math.abs(sid.gates.design.sun.tropicalLongitude - trop.gates.design.sun.longitude) < 1e-9);

    // Variable derives from shifted longitudes
    assert.equal(sid.variable.determination.color, longitudeToColor(sid.positions.design.sun.longitude));
    assert.equal(sid.variable.determination.tone, longitudeToTone(sid.positions.design.sun.longitude));
    assert.equal(sid.variable.motivation.color, longitudeToColor(sid.positions.personality.sun.longitude));
    assert.equal(sid.variable.motivation.tone, longitudeToTone(sid.positions.personality.sun.longitude));
  });
});

describe('Sidereal Astrology, Vedic, Astrocartography, and Full Profile meta.frame', () => {
  test('calculateAstrology shifts signs & house cusps while aspects remain invariant', () => {
    const trop = calculateAstrology('1961-08-04', 19.4, -10, 21.3069, -157.8583, { houseSystem: 'placidus' });
    const sid = calculateAstrology('1961-08-04', 19.4, -10, 21.3069, -157.8583, {
      houseSystem: 'placidus',
      frame: 'sidereal',
      ayanamsa: 'lahiri'
    });

    assert.equal(trop.sun.sign.name, 'Leo');
    assert.equal(sid.sun.sign.name, 'Cancer'); // 12.5° Leo - ~23.3° Lahiri -> Cancer
    assert.equal(sid.sun.house, trop.sun.house); // Placidus house placement is invariant under uniform shift
    assert.equal(sid.aspects.length, trop.aspects.length);
    assert.deepEqual(
      sid.aspects.map(a => `${a.planet1}-${a.aspect}-${a.planet2}-${a.orb}`),
      trop.aspects.map(a => `${a.planet1}-${a.aspect}-${a.planet2}-${a.orb}`)
    );
    assert.equal(sid.meta.frame.ayanamsa, 'lahiri');
  });

  test('calculateVedic and calculateAstroCartography attach standardized meta.frame', () => {
    const vedic = calculateVedic('1990-06-15', 14.5, -5, 40.7128, -74.006);
    assert.equal(vedic.meta.frame.zodiac, 'sidereal');
    assert.equal(vedic.meta.frame.ayanamsa, 'lahiri');

    const acg = calculateAstroCartography('1990-06-15', 14.5, -5);
    assert.deepEqual(acg.meta.frame, { zodiac: 'n/a', reason: 'angles are frame-independent' });
  });

  test('calculateFullProfile keeps systems: ["sidereal"] (Vedic Lahiri) orthogonal to frame', () => {
    const profile = calculateFullProfile('1985-06-15', 14.5, -6, 39.7392, -104.9903, {
      frame: 'sidereal',
      ayanamsa: 'true-sidereal-midpoint'
    });

    assert.equal(profile.meta.frame.ayanamsa, 'true-sidereal-midpoint');
    assert.equal(profile.humanDesign.meta.frame.ayanamsa, 'true-sidereal-midpoint');
    assert.equal(profile.geneKeys.meta.frame.ayanamsa, 'true-sidereal-midpoint');
    assert.equal(profile.tropical.meta.frame.ayanamsa, 'true-sidereal-midpoint');
    // Vedic plate remains Lahiri!
    assert.equal(profile.sidereal.meta.frame.ayanamsa, 'lahiri');
    assert.equal(profile.astrocartography.meta.frame.zodiac, 'n/a');
    // Woven sidereal entry carries its differing frame metadata
    assert.equal(profile.woven.planets.sun.sidereal.frame.ayanamsa, 'lahiri');
  });
});
