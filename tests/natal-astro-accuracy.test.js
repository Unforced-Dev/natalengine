/**
 * Natal Astrology Accuracy Regression Tests (T-1072)
 *
 * Verifies:
 * - True ephemeris-computed `speedDegPerDay` and `retrograde` on natal Sun, Moon,
 *   Mercury–Pluto, and True Lunar Nodes (North & South)
 * - True natal aspect `applying` / separating via real ephemeris velocities
 *   (including Ingrid Solheim 1985-12-21T09:15Z reference chart, wraparound across
 *   0° Aries / 360° Pisces, fast-body tight orbs, retrograde planet passes, and
 *   fixed-angle planet-to-angle aspects)
 * - Backwards-compatible return shape and Tropical/Sidereal frame invariance
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import calculateAstrology from '../src/calculators/astrology.js';

function findAspectPair(aspects, p1, p2, aspectName = null) {
  return aspects.find(a =>
    ((a.planet1 === p1 && a.planet2 === p2) || (a.planet1 === p2 && a.planet2 === p1)) &&
    (aspectName == null || a.aspect === aspectName)
  );
}

describe('Ingrid Solheim reference chart (1985-12-21T09:15:00Z, Tromsø)', () => {
  const ingrid = calculateAstrology('1985-12-21', 9.25, 0, 69.6492, 18.9553);

  test('applying major aspects match real ephemeris motion', () => {
    const expectedApplying = [
      ['sun', 'moon', 'trine'],
      ['sun', 'venus', 'conjunction'],
      ['sun', 'neptune', 'conjunction'],
      ['sun', 'mars', 'sextile']
    ];

    for (const [p1, p2, name] of expectedApplying) {
      const asp = findAspectPair(ingrid.aspects, p1, p2, name);
      assert.ok(asp, `Expected ${p1}-${p2} ${name} in Ingrid Solheim chart`);
      assert.equal(asp.applying, true, `${p1}-${p2} ${name} (orb ${asp.orb}°) must be applying`);
    }

    // Sun–Mars sextile is ~55.39° widening toward 60° (orb ~4.61°)
    const sunMars = findAspectPair(ingrid.aspects, 'sun', 'mars', 'sextile');
    assert.ok(Math.abs(sunMars.orb - 4.61) < 0.05, `Expected Sun-Mars orb ~4.61°, got ${sunMars.orb}`);
  });

  test('separating major aspects match real ephemeris motion', () => {
    const expectedSeparating = [
      ['mars', 'neptune', 'sextile'],
      ['moon', 'venus', 'trine'],
      ['venus', 'uranus', 'conjunction'],
      ['mercury', 'saturn', 'conjunction'],
      ['moon', 'uranus', 'trine']
    ];

    for (const [p1, p2, name] of expectedSeparating) {
      const asp = findAspectPair(ingrid.aspects, p1, p2, name);
      assert.ok(asp, `Expected ${p1}-${p2} ${name} in Ingrid Solheim chart`);
      assert.equal(asp.applying, false, `${p1}-${p2} ${name} (orb ${asp.orb}°) must be separating`);
    }
  });

  test('True North Node stationary-direct on 1985-12-21T09:15Z vs retrograde on 1985-12-15T09:15Z', () => {
    // 1985-12-21T09:15:00Z: rare direct True Node (~+0.0195°/day)
    assert.equal(ingrid.nodes.north.retrograde, false, 'True North Node on 1985-12-21T09:15Z must be direct');
    assert.equal(ingrid.nodes.south.retrograde, false, 'True South Node on 1985-12-21T09:15Z must be direct');
    assert.ok(ingrid.nodes.north.speedDegPerDay > 0, `Expected positive True Node speed, got ${ingrid.nodes.north.speedDegPerDay}`);
    assert.equal(ingrid.nodes.south.speedDegPerDay, ingrid.nodes.north.speedDegPerDay);

    // 1985-12-15T09:15:00Z: retrograde True Node (~-0.1101°/day)
    const sixDaysEarlier = calculateAstrology('1985-12-15', 9.25, 0, 69.6492, 18.9553);
    assert.equal(sixDaysEarlier.nodes.north.retrograde, true, 'True North Node on 1985-12-15T09:15Z must be retrograde');
    assert.equal(sixDaysEarlier.nodes.south.retrograde, true, 'True South Node on 1985-12-15T09:15Z must be retrograde');
    assert.ok(sixDaysEarlier.nodes.north.speedDegPerDay < 0, `Expected negative True Node speed, got ${sixDaysEarlier.nodes.north.speedDegPerDay}`);
    assert.equal(sixDaysEarlier.nodes.south.speedDegPerDay, sixDaysEarlier.nodes.north.speedDegPerDay);
  });

  test('all planetary bodies and nodes expose finite speedDegPerDay and boolean retrograde', () => {
    assert.equal(ingrid.sun.retrograde, false);
    assert.ok(typeof ingrid.sun.speedDegPerDay === 'number' && ingrid.sun.speedDegPerDay > 0.9 && ingrid.sun.speedDegPerDay < 1.1);

    assert.equal(ingrid.moon.retrograde, false);
    assert.ok(typeof ingrid.moon.speedDegPerDay === 'number' && ingrid.moon.speedDegPerDay > 11 && ingrid.moon.speedDegPerDay < 16);

    for (const name of ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto']) {
      const body = ingrid.planets[name];
      assert.equal(typeof body.retrograde, 'boolean', `${name} must have boolean retrograde`);
      assert.ok(typeof body.speedDegPerDay === 'number' && Number.isFinite(body.speedDegPerDay), `${name} must have finite speedDegPerDay`);
      assert.equal(body.retrograde, body.speedDegPerDay < 0, `${name} retrograde must match speed sign`);
    }

    // Backwards-compatible existing fields remain intact
    assert.ok(ingrid.sun.sign?.name && ingrid.sun.degree && typeof ingrid.sun.longitude === 'number');
    assert.ok(ingrid.moon.sign?.name && ingrid.moon.degree && typeof ingrid.moon.longitude === 'number');
    assert.ok(ingrid.nodes.north.sign?.name && ingrid.nodes.south.sign?.name);
  });

  test('planet-to-angle aspects treat natal angles as fixed', () => {
    // Mercury (~248.55°, +1.22°/day) approaching fixed Midheaven (~249.28°) -> applying
    const mercMc = findAspectPair(ingrid.aspects, 'mercury', 'midheaven', 'conjunction');
    assert.ok(mercMc, 'Expected Mercury-Midheaven conjunction');
    assert.equal(mercMc.applying, true, 'Mercury moving forward into fixed Midheaven must be applying');

    // Sun (~269.45°, +1.02°/day) approaching fixed Ascendant quincunx (150.06° -> 150°) -> applying
    const sunAsc = findAspectPair(ingrid.allAspects, 'sun', 'ascendant', 'quincunx');
    assert.ok(sunAsc, 'Expected Sun-Ascendant quincunx');
    assert.equal(sunAsc.applying, true, 'Sun closing quincunx to fixed Ascendant must be applying');

    // Moon (~24.86°, +11.84°/day) moving past fixed Midheaven sesquiquadrate (135.58° widening) -> separating
    const moonMc = findAspectPair(ingrid.allAspects, 'moon', 'midheaven', 'sesquiquadrate');
    assert.ok(moonMc, 'Expected Moon-Midheaven sesquiquadrate');
    assert.equal(moonMc.applying, false, 'Moon widening sesquiquadrate from fixed Midheaven must be separating');

    // Saturn (~244.01°, +0.11°/day) separating from fixed Ascendant opposition (175.50° shrinking away from 180°) -> separating
    const satAsc = findAspectPair(ingrid.aspects, 'saturn', 'ascendant', 'opposition');
    assert.ok(satAsc, 'Expected Saturn-Ascendant opposition');
    assert.equal(satAsc.applying, false, 'Saturn separating from fixed Ascendant opposition must be separating');
  });
});

describe('0° Aries / 360° Pisces wraparound applying vs separating', () => {
  test('fast planet (Moon) approaching Sun across 360° -> applying; after passing -> separating', () => {
    // 2023-03-21 Spring Equinox New Moon:
    // 16:00 UTC: Sun ~0.77° Aries, Moon ~359.99° Pisces (approaching across 0° Aries)
    const approaching = calculateAstrology('2023-03-21', 16, 0);
    assert.ok(approaching.moon.longitude > 359, `Expected Moon near 360°, got ${approaching.moon.longitude}`);
    assert.ok(approaching.sun.longitude < 1, `Expected Sun near 0°, got ${approaching.sun.longitude}`);
    const aspBefore = findAspectPair(approaching.aspects, 'sun', 'moon', 'conjunction');
    assert.ok(aspBefore, 'Expected Sun-Moon conjunction across 0° Aries');
    assert.equal(aspBefore.applying, true, 'Moon approaching Sun across 0° Aries must be applying');

    // 17:15 UTC: Moon ~0.75° Aries, Sun ~0.82° Aries (only ~0.07° before exact — crosses exact within 1h)
    const tightBefore = calculateAstrology('2023-03-21', 17.25, 0);
    const aspTight = findAspectPair(tightBefore.aspects, 'sun', 'moon', 'conjunction');
    assert.ok(aspTight && aspTight.orb < 0.2, `Expected tight Sun-Moon conjunction, got ${JSON.stringify(aspTight)}`);
    assert.equal(aspTight.applying, true, 'Moon 0.07° before exact conjunction must still be applying');

    // 18:00 UTC: Sun ~0.85° Aries, Moon ~1.20° Aries (past exact)
    const separating = calculateAstrology('2023-03-21', 18, 0);
    assert.ok(separating.moon.longitude > separating.sun.longitude);
    const aspAfter = findAspectPair(separating.aspects, 'sun', 'moon', 'conjunction');
    assert.ok(aspAfter, 'Expected Sun-Moon conjunction just after exact');
    assert.equal(aspAfter.applying, false, 'Moon past Sun must be separating');
  });
});

describe('Retrograde planet applying vs separating', () => {
  test('retrograde Mercury inferior conjunction with Sun (April 2024)', () => {
    // 2024-04-10 12:00 UTC: Mercury Rx (~23.61°, -0.72°/day) approaching Sun (~21.11°, +0.98°/day)
    const before = calculateAstrology('2024-04-10', 12, 0);
    assert.equal(before.planets.mercury.retrograde, true, 'Mercury must be retrograde on 2024-04-10');
    assert.ok(before.planets.mercury.speedDegPerDay < -0.5);
    const aspBefore = findAspectPair(before.aspects, 'sun', 'mercury', 'conjunction');
    assert.ok(aspBefore, 'Expected Sun-Mercury conjunction on 2024-04-10');
    assert.equal(aspBefore.applying, true, 'Retrograde Mercury approaching Sun must be applying');

    // 2024-04-13 12:00 UTC: Mercury Rx (~21.38°, -0.75°/day) separating from Sun (~24.05°, +0.98°/day)
    const after = calculateAstrology('2024-04-13', 12, 0);
    assert.equal(after.planets.mercury.retrograde, true, 'Mercury must still be retrograde on 2024-04-13');
    assert.ok(after.planets.mercury.speedDegPerDay < -0.5);
    const aspAfter = findAspectPair(after.aspects, 'sun', 'mercury', 'conjunction');
    assert.ok(aspAfter, 'Expected Sun-Mercury conjunction on 2024-04-13');
    assert.equal(aspAfter.applying, false, 'Retrograde Mercury past Sun must be separating');
  });

  test('retrograde Mars trine Neptune driven by Mars retrograde motion (January 2025)', () => {
    // 2025-01-10 12:00 UTC: Mars Rx (~118.44°, -0.39°/day), Neptune (~357.46°, +0.02°/day)
    // Separation is ~120.99° shrinking toward 120° ONLY because Mars is retrograde
    const before = calculateAstrology('2025-01-10', 12, 0);
    assert.equal(before.planets.mars.retrograde, true, 'Mars must be retrograde on 2025-01-10');
    assert.ok(before.planets.mars.speedDegPerDay < -0.3);
    const aspBefore = findAspectPair(before.aspects, 'mars', 'neptune', 'trine');
    assert.ok(aspBefore, 'Expected Mars-Neptune trine on 2025-01-10');
    assert.equal(aspBefore.applying, true, 'Retrograde Mars closing 120.99° trine to Neptune must be applying');

    // 2025-01-14 12:00 UTC: Mars Rx (~116.85°, -0.40°/day), separation ~119.32° moving away from 120°
    const after = calculateAstrology('2025-01-14', 12, 0);
    assert.equal(after.planets.mars.retrograde, true, 'Mars must still be retrograde on 2025-01-14');
    const aspAfter = findAspectPair(after.aspects, 'mars', 'neptune', 'trine');
    assert.ok(aspAfter, 'Expected Mars-Neptune trine on 2025-01-14');
    assert.equal(aspAfter.applying, false, 'Retrograde Mars past exact trine to Neptune must be separating');
  });
});

describe('Frame invariance of retrograde, speed, and applying', () => {
  test('sidereal (Lahiri) natal chart has identical retrograde, speedDegPerDay, and aspect applying as tropical', () => {
    const trop = calculateAstrology('1985-12-21', 9.25, 0, 69.6492, 18.9553);
    const sid = calculateAstrology('1985-12-21', 9.25, 0, 69.6492, 18.9553, {
      frame: 'sidereal',
      ayanamsa: 'lahiri'
    });

    assert.equal(sid.sun.retrograde, trop.sun.retrograde);
    assert.equal(sid.sun.speedDegPerDay, trop.sun.speedDegPerDay);
    assert.equal(sid.moon.retrograde, trop.moon.retrograde);
    assert.equal(sid.moon.speedDegPerDay, trop.moon.speedDegPerDay);
    assert.equal(sid.nodes.north.retrograde, trop.nodes.north.retrograde);
    assert.equal(sid.nodes.north.speedDegPerDay, trop.nodes.north.speedDegPerDay);
    for (const p of Object.keys(trop.planets)) {
      assert.equal(sid.planets[p].retrograde, trop.planets[p].retrograde, `${p} retrograde`);
      assert.equal(sid.planets[p].speedDegPerDay, trop.planets[p].speedDegPerDay, `${p} speedDegPerDay`);
    }
    assert.deepEqual(
      sid.allAspects.map(a => `${a.planet1}-${a.aspect}-${a.planet2}-${a.applying}`),
      trop.allAspects.map(a => `${a.planet1}-${a.aspect}-${a.planet2}-${a.applying}`)
    );
  });
});
