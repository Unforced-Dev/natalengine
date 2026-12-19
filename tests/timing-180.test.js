/**
 * Timing Cycles Engine Tests (`calculateTimingWindows`, natalengine 1.8.0)
 *
 * Verifies:
 * - Multi-day/multi-month transit arcs with refined entry, exact peak(s), exit, orb, phase
 * - Retrograde multi-hit pass (3 exact hits on a Pluto-Sun conjunction)
 * - Exact timestamp accuracy verified against bodyLongitudeAtUtc (< 0.02° error)
 * - Active Vimshottari Dasha (Mahadasha / Antardasha / Pratyantardasha + window transitions)
 * - Human Design sky gates & electromagnetic channel completions
 * - Structured cross-system convergence summary
 * - Sidereal frame support
 * - Performance benchmark: 135-day window executes in < 150 ms
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { calculateTimingWindows } from '../src/calculators/timing.js';
import calculateAstrology from '../src/calculators/astrology.js';
import { bodyLongitudeAtUtc } from '../src/calculators/astronomy.js';

function angDiff(a, b) {
  let d = Math.abs(a - b) % 360;
  if (d > 180) d = 360 - d;
  return d;
}

describe('calculateTimingWindows — Core Structure & Astronomical Accuracy', () => {
  const birthDate = '1990-06-15';
  const birthHour = 14.5;
  const tz = -5;
  const lat = 40.7128;
  const lon = -74.006;

  const natal = calculateAstrology(birthDate, birthHour, tz, lat, lon);
  const res = calculateTimingWindows(birthDate, birthHour, tz, lat, lon, {
    targetDate: '2026-06-15',
    windowDaysBefore: 45,
    windowDaysAfter: 90,
    orb: 2.0
  });

  test('returns meta, transitArcs, dasha, hdTransits, convergence, and summary', () => {
    assert.equal(res.meta.targetDate, '2026-06-15');
    assert.equal(res.meta.windowDaysBefore, 45);
    assert.equal(res.meta.windowDaysAfter, 90);
    assert.equal(res.meta.orb, 2.0);
    assert.equal(res.meta.frame.zodiac, 'tropical');

    assert.ok(Array.isArray(res.transitArcs) && res.transitArcs.length > 0);
    assert.ok(res.dasha.mahadasha?.lord);
    assert.ok(res.dasha.antardasha?.lord);
    assert.ok(res.dasha.pratyantardasha?.lord);
    assert.ok(Array.isArray(res.dasha.transitions));
    assert.ok(res.hdTransits.skyGates.sun?.gate);
    assert.ok(Array.isArray(res.hdTransits.electromagneticChannels));
    assert.ok(Array.isArray(res.hdTransits.temporarilyDefinedCenters));
    assert.ok(Array.isArray(res.convergence));
  });

  test('every exact hit timestamp is astronomically accurate (< 0.02° residual)', () => {
    const aspectAngle = { conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180 };
    const natalLonOf = (pt) => {
      if (pt === 'sun') return natal.sun.longitude;
      if (pt === 'moon') return natal.moon.longitude;
      if (pt === 'ascendant') return natal.houses.ascendant.longitude;
      if (pt === 'midheaven') return natal.houses.midheaven.longitude;
      if (pt === 'northNode') return natal.nodes.north.longitude;
      return natal.planets[pt]?.longitude;
    };

    let verifiedHits = 0;
    for (const arc of res.transitArcs) {
      assert.ok(arc.id && arc.startDate && arc.endDate && arc.peakDate);
      assert.ok(['approaching', 'peak', 'separating', 'upcoming', 'recent'].includes(arc.phase));
      assert.ok(['major', 'notable', 'background'].includes(arc.significance));
      assert.equal(typeof arc.activeOnTarget, 'boolean');
      assert.ok(arc.durationDays > 0);

      const nLon = natalLonOf(arc.natalPoint);
      for (const exactIso of arc.exactDates) {
        const ms = Date.parse(exactIso);
        const tLon = bodyLongitudeAtUtc(arc.transitPlanet, ms, 'true');
        const diff = angDiff(tLon, nLon);
        const err = Math.abs(diff - aspectAngle[arc.aspect]);
        assert.ok(
          err < 0.02,
          `${arc.id} exact hit at ${exactIso} off by ${err.toFixed(4)}°`
        );
        verifiedHits++;
      }
    }
    assert.ok(verifiedHits > 0, 'Should verify at least one exact transit hit');
  });

  test('Vimshottari Dasha sub-periods nest properly (Pratyantar inside Antar inside Maha)', () => {
    const { mahadasha, antardasha, pratyantardasha } = res.dasha;
    const targetMs = Date.parse(res.meta.targetUtc);

    for (const p of [mahadasha, antardasha, pratyantardasha]) {
      const s = Date.parse(p.startDate);
      const e = Date.parse(p.endDate);
      assert.ok(s <= targetMs && targetMs < e, `${p.lord} should bracket targetDate`);
      assert.ok(p.remainingDays >= 0);
    }

    assert.ok(Date.parse(mahadasha.startDate) <= Date.parse(antardasha.startDate));
    assert.ok(Date.parse(antardasha.endDate) <= Date.parse(mahadasha.endDate) + 1000);
    assert.ok(Date.parse(antardasha.startDate) <= Date.parse(pratyantardasha.startDate));
    assert.ok(Date.parse(pratyantardasha.endDate) <= Date.parse(antardasha.endDate) + 1000);
  });
});

describe('calculateTimingWindows — Retrograde Multi-Hit Pass', () => {
  test('captures all 3 exact hits on a Pluto retrograde conjunction to natal Sun', () => {
    // 1990-01-24 12:00 UTC -> natal Sun at ~4.2° Aquarius; Pluto retrogrades across ~3°–5.5° Aquarius in 2026
    const natal = calculateAstrology('1990-01-24', 12, 0, 40.7128, -74.006);
    const res = calculateTimingWindows('1990-01-24', 12, 0, 40.7128, -74.006, {
      targetDate: '2026-06-15',
      windowDaysBefore: 45,
      windowDaysAfter: 90,
      orb: 2.0,
      planets: ['pluto'],
      natalPoints: ['sun']
    });

    const arc = res.transitArcs.find(a =>
      a.transitPlanet === 'pluto' && a.aspect === 'conjunction' && a.natalPoint === 'sun'
    );
    assert.ok(arc, 'Should detect Pluto conjunct natal Sun arc');
    assert.equal(arc.exactDates.length, 3, `Expected 3 retrograde hits, got ${arc.exactDates.length}`);
    assert.equal(arc.orbDeg, 0);
    assert.equal(arc.activeOnTarget, true);
    assert.equal(arc.significance, 'major');
    assert.ok(arc.durationDays > 300, 'Pluto conjunction should span > 300 days');

    // Every single hit must be exact (< 0.01°)
    for (const iso of arc.exactDates) {
      const pLon = bodyLongitudeAtUtc('pluto', Date.parse(iso), 'true');
      const err = angDiff(pLon, natal.sun.longitude);
      assert.ok(err < 0.01, `Retrograde exact hit ${iso} off by ${err.toFixed(5)}°`);
    }

    // peakDate must be the closest exact hit to targetDate (2026-06-15 -> July 2026 retrograde hit)
    assert.equal(arc.peakDate, arc.exactDates[1]);
  });
});

describe('calculateTimingWindows — Sidereal Frame & Performance Benchmark', () => {
  test('supports sidereal frame (true-sidereal-midpoint) and rejects sidereal without ayanamsa', () => {
    assert.throws(
      () => calculateTimingWindows('1990-06-15', 14.5, -5, 40.7128, -74.006, { frame: 'sidereal' }),
      RangeError
    );

    const sid = calculateTimingWindows('1990-06-15', 14.5, -5, 40.7128, -74.006, {
      targetDate: '2026-06-15',
      frame: 'sidereal',
      ayanamsa: 'true-sidereal-midpoint'
    });
    assert.equal(sid.meta.frame.zodiac, 'sidereal');
    assert.equal(sid.meta.frame.ayanamsa, 'true-sidereal-midpoint');
    assert.ok(sid.hdTransits.skyGates.sun.gate >= 1);
  });

  test('executes 135-day window in < 150 ms (Cloudflare Worker CPU budget)', () => {
    // Warm up JIT once
    calculateTimingWindows('1990-06-15', 14.5, -5, 40.7128, -74.006, { targetDate: '2026-06-15' });

    const runs = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      calculateTimingWindows('1990-06-15', 14.5, -5, 40.7128, -74.006, {
        targetDate: '2026-06-15',
        windowDaysBefore: 45,
        windowDaysAfter: 90,
        orb: 2.0
      });
      runs.push(performance.now() - t0);
    }
    const medianMs = runs.sort((a, b) => a - b)[Math.floor(runs.length / 2)];
    assert.ok(medianMs < 150, `Expected < 150 ms for 135-day window, got median ${medianMs.toFixed(2)} ms`);
  });
});
