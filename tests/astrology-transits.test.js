/**
 * Astrological Transits tests:
 * - Planetary positions (Tropical + optional Sidereal via Lahiri)
 * - Major transit-to-natal aspects (conjunction, opposition, trine, square, sextile)
 * - Exact orb, exactness (0-1), applying/separating (rate of change of the orb)
 * - Transit house placement when natal houses exist
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import calculateAstrology from '../src/calculators/astrology.js';
import { calculateAstrologyTransits } from '../src/calculators/astrology-transits.js';

// Barack Obama natal chart with Whole Sign houses
const obama = calculateAstrology('1961-08-04', 19 + 24 / 60, -10, 21.3069, -157.8583);
const obamaNoLoc = calculateAstrology('1961-08-04', 19 + 24 / 60, -10);

describe('calculateAstrologyTransits', () => {
  test('computes transit positions, major aspects, orbs, exactness, and transit houses', () => {
    const res = calculateAstrologyTransits(obama, '2026-08-04', 0);

    assert.equal(res.transitDate, '2026-08-04');
    assert.ok(res.transitUtc.startsWith('2026-08-04'));
    assert.ok(Number.isFinite(res.julianDay));

    // All 12 transit bodies present
    for (const body of ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'northNode', 'southNode']) {
      const p = res.positions[body];
      assert.ok(p, `transit position should include ${body}`);
      assert.ok(p.longitude >= 0 && p.longitude < 360);
      assert.ok(typeof p.sign === 'string');
      assert.ok(typeof p.degree === 'string');
      assert.ok(typeof p.retrograde === 'boolean');
      assert.ok(Number.isInteger(p.transitHouse) && p.transitHouse >= 1 && p.transitHouse <= 12,
        `${body} should have transitHouse 1-12`);
    }

    // On Obama's birthday (Aug 4), transit Sun is conjunct natal Sun (~12° Leo)
    const solarReturn = res.aspects.find(a =>
      a.transitPlanet === 'sun' && a.natalPlanet === 'sun' && a.aspect === 'conjunction'
    );
    assert.ok(solarReturn, 'Transit Sun on Aug 4 should conjunct natal Sun');
    assert.ok(solarReturn.orb < 1.5, `Solar return orb should be tight, got ${solarReturn.orb}`);
    assert.ok(solarReturn.exactness > 0.5 && solarReturn.exactness <= 1);
    assert.equal(typeof solarReturn.applying, 'boolean');
    assert.equal(solarReturn.transitHouse, 7, 'Leo is Whole Sign house 7 for Aquarius rising');

    // Aspects sorted by orb ascending and only major aspects
    const majorNames = new Set(['conjunction', 'opposition', 'trine', 'square', 'sextile']);
    for (let i = 0; i < res.aspects.length; i++) {
      const a = res.aspects[i];
      assert.ok(majorNames.has(a.aspect), `unexpected aspect ${a.aspect}`);
      assert.ok(a.exactness >= 0 && a.exactness <= 1);
      assert.equal(typeof a.applying, 'boolean');
      assert.ok(Number.isInteger(a.transitHouse) && a.transitHouse >= 1 && a.transitHouse <= 12);
      if (i > 0) {
        assert.ok(a.orb >= res.aspects[i - 1].orb, 'aspects should be sorted by orb ascending');
      }
    }
  });

  test('applying vs separating flips accurately across an exact transit conjunction', () => {
    // Obama's natal Sun is at ~12.55° Leo (132.55°).
    // Check 1 day before (Sun ~11.5° Leo -> applying) vs 2 days after (Sun ~14.4° Leo -> separating)
    const before = calculateAstrologyTransits(obama, '2026-08-03', 0, { transitHour: 12 });
    const after = calculateAstrologyTransits(obama, '2026-08-06', 0, { transitHour: 12 });

    const aspBefore = before.aspects.find(a => a.transitPlanet === 'sun' && a.natalPlanet === 'sun' && a.aspect === 'conjunction');
    const aspAfter = after.aspects.find(a => a.transitPlanet === 'sun' && a.natalPlanet === 'sun' && a.aspect === 'conjunction');
    assert.ok(aspBefore, 'Sun-Sun conjunction should be in orb 1 day before exact');
    assert.ok(aspAfter, 'Sun-Sun conjunction should be in orb 2 days after exact');
    assert.equal(aspBefore.applying, true, 'Sun approaching natal Sun should be applying');
    assert.equal(aspAfter.applying, false, 'Sun moving past natal Sun should be separating');
  });

  test('supports optional Sidereal longitudes via Lahiri ayanamsa', () => {
    const res = calculateAstrologyTransits(obama, '2026-08-04', 0, { includeSidereal: true });
    assert.ok(res.ayanamsa > 24 && res.ayanamsa < 25, `2026 Lahiri ayanamsa should be ~24.2°, got ${res.ayanamsa}`);
    assert.ok(res.positions.sun.sidereal, 'Sun should include sidereal info');
    assert.ok(res.positions.sun.sidereal.longitude >= 0 && res.positions.sun.sidereal.longitude < 360);
    assert.ok(res.positions.sun.sidereal.rashi);
    assert.ok(res.positions.sun.sidereal.nakshatra);
    assert.ok(res.positions.sun.sidereal.pada >= 1 && res.positions.sun.sidereal.pada <= 4);
  });

  test('omits transitHouse cleanly when natal chart has no houses', () => {
    const res = calculateAstrologyTransits(obamaNoLoc, new Date('2026-08-04T12:00:00Z'));
    assert.equal(res.positions.sun.transitHouse, undefined);
    for (const a of res.aspects) {
      assert.equal(a.transitHouse, undefined);
    }
  });
});

describe('calculateAstrologyTransits: review regressions', () => {
  const at = '2026-03-01T12:00:00Z';
  const moonNow = calculateAstrologyTransits(obamaNoLoc, at).positions.moon.longitude;
  const natalAt = (lon) => ({ sun: { longitude: lon } });
  const find = (res, aspect) => res.aspects.find(a => a.transitPlanet === 'moon' && a.natalPlanet === 'sun' && a.aspect === aspect);

  test('Moon 0.1° before exact is applying, 0.1° past is separating (all aspect geometries)', () => {
    for (const [aspect, angle] of [['conjunction', 0], ['sextile', 60], ['square', 90], ['trine', 120], ['opposition', 180]]) {
      // Natal point placed so the Moon (moving ~0.5°/h forward) is 0.1° short of exact
      const before = find(calculateAstrologyTransits(natalAt((moonNow - angle + 0.1 + 360) % 360), at), aspect);
      assert.ok(before && Math.abs(before.orb - 0.1) < 0.002, `${aspect} before: ${JSON.stringify(before)}`);
      assert.equal(before.applying, true, `${aspect} 0.1° before exact must be applying`);
      const after = find(calculateAstrologyTransits(natalAt((moonNow - angle - 0.1 + 360) % 360), at), aspect);
      assert.equal(after.applying, false, `${aspect} 0.1° past exact must be separating`);
      // Other side of the zodiac: natal point ahead of the Moon by angle ± 0.1°
      if (angle !== 0 && angle !== 180) {
        const closing = find(calculateAstrologyTransits(natalAt((moonNow + angle + 0.1) % 360), at), aspect);
        assert.equal(closing.applying, true, `${aspect} (natal ahead, gap closing) must be applying`);
        const opening = find(calculateAstrologyTransits(natalAt((moonNow + angle - 0.1) % 360), at), aspect);
        assert.equal(opening.applying, false, `${aspect} (natal ahead, gap opening) must be separating`);
      }
    }
  });

  test('ISO datetime without offset uses the timezone argument, not the host zone', () => {
    const res = calculateAstrologyTransits(obama, '2026-03-01T12:00', 3);
    assert.equal(res.transitUtc, '2026-03-01T09:00:00.000Z');
    assert.equal(res.transitDate, '2026-03-01');
    assert.equal(calculateAstrologyTransits(obama, '2026-03-01T12:00+02:00', -5).transitUtc, '2026-03-01T10:00:00.000Z');
  });

  test('unpadded dates still work; a non-numeric timezone is a clear error', () => {
    assert.equal(calculateAstrologyTransits(obama, '2026-8-4', 0).transitUtc, '2026-08-04T12:00:00.000Z');
    assert.equal(calculateAstrologyTransits(obama, '2026-8-4T12:00Z').transitUtc, '2026-08-04T12:00:00.000Z');
    assert.equal(calculateAstrologyTransits(obama, '2026-03-01T23:30-0530').transitUtc, '2026-03-02T05:00:00.000Z');
    assert.equal(calculateAstrologyTransits(obama, '2026-03-01', null).transitUtc, '2026-03-01T12:00:00.000Z');
    assert.throws(() => calculateAstrologyTransits(obama, new Date(), 'America/Denver'), /Invalid timezone/);
    assert.throws(() => calculateAstrologyTransits(obama, '2026-03-01T12:00', 'America/Denver'), /Invalid timezone/);
  });

  test('malformed or impossible dates throw a clear RangeError', () => {
    for (const bad of ['2026/03/01', '2026-02-31', '2026-13-01', 'tomorrow', '2026-03-01T25:00', '2026-03-01T24:00Z', '2026-03-01T12:00+25:00', '2026-03-01T12:00+05:60', '2026-03-01T12:00+14:30', '2026-03-01T12:00-13:00']) {
      assert.throws(() => calculateAstrologyTransits(obama, bad), (e) => e instanceof RangeError && /Invalid transitDate/.test(e.message), bad);
    }
    assert.throws(() => calculateAstrologyTransits(obama, '2026-03-01', 14.5), RangeError);
    assert.throws(() => calculateAstrologyTransits(obama, '2026-03-01', -12.5), RangeError);
  });
});
