/**
 * Regression tests for the 1.8.0 review findings (T-843).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import calculateAstrology, { getHouseForLongitude } from '../src/calculators/astrology.js';
import calculateHumanDesign from '../src/calculators/humandesign.js';
import { calculateAstrologyTransits } from '../src/calculators/astrology-transits.js';
import { calculateHDTransits, calculateTransitGates } from '../src/calculators/hd-transits.js';
import { calculateTimingWindows } from '../src/calculators/timing.js';
import { compareVedic } from '../src/calculators/compatibility/vedic.js';
import { bodyLongitudeAtUtc } from '../src/calculators/astronomy.js';

const B = ['1990-05-15', 14.5, -5, 40.7, -74];

describe('transits share the natal chart frame', () => {
  test('explicit sidereal transit against a tropical natal chart throws', () => {
    const natal = calculateAstrology(...B);
    assert.throws(
      () => calculateAstrologyTransits(natal, '2026-12-16', 0, { frame: 'sidereal', ayanamsa: 'lahiri' }),
      RangeError
    );
    const hd = calculateHumanDesign(B[0], B[1], B[2]);
    assert.throws(() => calculateHDTransits(hd, '2026-12-16', 0, { frame: 'sidereal', ayanamsa: 'lahiri' }), RangeError);
  });

  test('sidereal natal chart: applying matches the orb shrinking an hour later (incl. retrograde bodies)', () => {
    const natal = calculateAstrology(...B, { frame: 'sidereal', ayanamsa: 'lahiri' });
    const t0 = calculateAstrologyTransits(natal, '2026-12-16T12:00Z');
    const t1 = calculateAstrologyTransits(natal, '2026-12-16T13:00Z');
    assert.equal(t0.meta.frame.zodiac, 'sidereal');
    assert.equal(t0.meta.frame.offsetAt, 'transit');
    let checked = 0, retro = 0;
    for (const a of t0.aspects) {
      if (a.transitPlanet === 'moon') continue;
      const b = t1.aspects.find(x => x.transitPlanet === a.transitPlanet && x.natalPlanet === a.natalPlanet && x.aspect === a.aspect);
      if (!b || a.orb < 0.01 || Math.abs(b.orb - a.orb) < 0.001) continue; // skip exact passes and stations
      assert.equal(a.applying, b.orb < a.orb, `${a.transitPlanet} ${a.aspect} ${a.natalPlanet}`);
      checked++;
      if (t0.positions[a.transitPlanet].retrograde) retro++;
    }
    assert.ok(checked > 5 && retro > 0, `checked ${checked}, retrograde ${retro}`);
  });

  test('custom ayanamsa object natal charts work with both transit calculators', () => {
    const custom = { valueAtEpochDeg: 24, ratePerYearArcsec: 50.29 };
    const hd = calculateHumanDesign(B[0], B[1], B[2], { frame: 'sidereal', ayanamsa: custom });
    const hdT = calculateHDTransits(hd, '2026-12-16');
    assert.equal(hdT.meta.frame.zodiac, 'sidereal');
    const astro = calculateAstrology(...B, { frame: 'sidereal', ayanamsa: custom });
    const aT = calculateAstrologyTransits(astro, '2026-12-16');
    const sun = aT.positions.sun;
    assert.ok(Math.abs(((sun.tropicalLongitude - sun.longitude + 360) % 360) - aT.meta.frame.offsetDeg) < 1e-3);
    const fixed = calculateHumanDesign(B[0], B[1], B[2], { frame: 'sidereal', ayanamsa: 25 });
    assert.equal(calculateHDTransits(fixed, '2026-12-16').meta.frame.offsetDeg, 25);
  });

  test('a Date transit is an absolute instant: timezone does not shift it', () => {
    const d = new Date('2026-12-16T17:00:00Z');
    assert.deepEqual(calculateTransitGates(d, -5).gates, calculateTransitGates(d, 0).gates);
  });
});

describe('timing arcs for fast bodies and transit houses', () => {
  test('Moon conjunction arc lasts hours, and its edges sit on the orb', () => {
    const r = calculateTimingWindows(...B, {
      targetDate: '2026-12-16', planets: ['moon'], natalPoints: ['sun'],
      windowDaysBefore: 0, windowDaysAfter: 30, orb: 1
    });
    const natalSun = calculateAstrology(...B).sun.longitude;
    const conj = r.transitArcs.filter(a => a.aspect === 'conjunction');
    assert.ok(conj.length >= 1);
    for (const a of conj) {
      assert.ok(a.durationDays < 0.3, `moon conjunction ${a.durationDays} days`);
      for (const iso of [a.startDate, a.endDate]) {
        let d = Math.abs(bodyLongitudeAtUtc('moon', Date.parse(iso), 'true') - natalSun) % 360;
        if (d > 180) d = 360 - d;
        assert.ok(Math.abs(d - 1) < 0.1, `edge orb ${d}`);
      }
    }
  });

  test('transitHouse is the house at the arc peak', () => {
    const natal = calculateAstrology(...B);
    const r = calculateTimingWindows(...B, { targetDate: '2026-12-16', windowDaysAfter: 360 });
    assert.ok(r.transitArcs.length > 0);
    for (const a of r.transitArcs) {
      const lon = bodyLongitudeAtUtc(a.transitPlanet, Date.parse(a.peakDate), 'true');
      assert.equal(a.transitHouse, getHouseForLongitude(lon, natal.houses.cusps), a.id);
    }
  });
});

describe('Ashtakoota Gana scoring', () => {
  const chart = (nakNumber) => ({
    positions: { moon: { rashi: { index: 1, name: 'Mesha', westernName: 'Aries', ruler: 'Mars' },
      nakshatra: { number: nakNumber, name: `N${nakNumber}`, pada: 1 } } }
  });
  test('Deva + Rakshasa scores 1, Manushya + Rakshasa scores 0', () => {
    // Ashwini (1) Deva, Krittika (3) Rakshasa, Ardra (6) Manushya, Ashlesha (9) Rakshasa
    assert.equal(compareVedic(chart(1), chart(3)).kutas.gana.points, 1);
    assert.equal(compareVedic(chart(6), chart(9)).kutas.gana.points, 0);
  });
});

describe('custom ayanamsa ids and ayanamsa-only transit options', () => {
  test('a custom object with a built-in id keeps its own definition in transits and timing', () => {
    const custom = { id: 'lahiri', valueAtEpochDeg: 20, ratePerYearArcsec: 50 };
    const astro = calculateAstrology(...B, { frame: 'sidereal', ayanamsa: custom });
    const t = calculateAstrologyTransits(astro, '2026-12-16');
    assert.ok(Math.abs(t.meta.frame.offsetDeg - (20 + 50 / 3600 * 26.96)) < 0.01, `offset ${t.meta.frame.offsetDeg}`);
    assert.doesNotThrow(() => calculateTimingWindows(...B, { targetDate: '2026-12-16', frame: 'sidereal', ayanamsa: custom }));
  });

  test('an explicit ayanamsa that disagrees with the natal chart throws, even without frame', () => {
    const natal = calculateAstrology(...B, { frame: 'sidereal', ayanamsa: 'lahiri' });
    assert.throws(() => calculateAstrologyTransits(natal, '2026-12-16', 0, { ayanamsa: 'fagan-bradley' }), RangeError);
    assert.doesNotThrow(() => calculateAstrologyTransits(natal, '2026-12-16', 0, { ayanamsa: 'lahiri' }));
  });
});
