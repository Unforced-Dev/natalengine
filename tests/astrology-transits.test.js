/**
 * Astrological Transits tests:
 * - Planetary positions (Tropical + optional Sidereal via Lahiri)
 * - Major transit-to-natal aspects (conjunction, opposition, trine, square, sextile)
 * - Exact orb, exactness (0-1), applying/separating (+1h check)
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
