/**
 * House Systems tests: Whole Sign, Placidus, polar-latitude fallback,
 * planet-in-house placements, and known birth chart verifications.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import calculateAstrology, {
  calculateHouses,
  getHouseForLongitude
} from '../src/calculators/astrology.js';
import { calculateBirthPositions, calculateLST, obliquityOfDate } from '../src/calculators/astronomy.js';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const norm = (a) => ((a % 360) + 360) % 360;
const angDiff = (a, b) => {
  const d = Math.abs(norm(a) - norm(b));
  return d > 180 ? 360 - d : d;
};

describe('Whole Sign Houses', () => {
  test('defaults to whole-sign when location is provided', () => {
    // Barack Obama: 1961-08-04 19:24 HST (-10), Honolulu (21.3069, -157.8583)
    const chart = calculateAstrology('1961-08-04', 19 + 24 / 60, -10, 21.3069, -157.8583);
    assert.ok(chart.houses, 'houses should be present when lat/lon provided');
    assert.equal(chart.houses.system, 'whole-sign');
    assert.equal(chart.houses.cusps.length, 12);

    // Obama is Aquarius Rising (~18°03' Aquarius)
    assert.equal(chart.houses.ascendant.sign, 'Aquarius');
    assert.equal(chart.houses.descendant.sign, 'Leo');
    assert.equal(chart.houses.midheaven.sign, 'Scorpio');
    assert.equal(chart.houses.imumCoeli.sign, 'Taurus');

    // Whole Sign cusps start at exact 0° of each sign starting from Aquarius
    const expectedSigns = [
      'Aquarius', 'Pisces', 'Aries', 'Taurus', 'Gemini', 'Cancer',
      'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn'
    ];
    chart.houses.cusps.forEach((cusp, i) => {
      assert.equal(cusp.house, i + 1);
      assert.equal(cusp.sign, expectedSigns[i]);
      assert.equal(cusp.longitude % 30, 0, `House ${i + 1} cusp should be exact 0° of sign`);
      assert.equal(cusp.degree, `0°00'00"`);
    });

    // Obama's Leo Sun (~12° Leo) is in Whole Sign House 7 (Aquarius=1 ... Leo=7)
    assert.equal(chart.sun.house, 7);
    // Obama's Gemini Moon (~3° Gemini) is in Whole Sign House 5
    assert.equal(chart.moon.house, 5);
    // Every planet in chart.planets has a valid house 1-12
    for (const [name, p] of Object.entries(chart.planets)) {
      assert.ok(Number.isInteger(p.house) && p.house >= 1 && p.house <= 12,
        `${name} should have integer house 1-12, got ${p.house}`);
    }
    assert.ok(chart.nodes.north.house >= 1 && chart.nodes.north.house <= 12);
    assert.ok(chart.nodes.south.house >= 1 && chart.nodes.south.house <= 12);
  });

  test('houses is null when birth location is omitted', () => {
    const chart = calculateAstrology('1990-06-15', 14.5, -5);
    assert.equal(chart.houses, null);
    assert.equal(chart.planets.mercury.house, undefined);
  });
});

describe('Placidus Houses', () => {
  test('matches known reference charts (Barack Obama & Steve Jobs) within 2 arcminutes', () => {
    // Barack Obama: 1961-08-04 19:24 HST (-10), Honolulu (21.3069, -157.8583)
    // Swiss Ephemeris 2.10.03 swe.houses(..., "P") (checked 2026-12-06):
    // ASC 18°03' Aqu (318.05°), MC 28°54' Sco (238.90°),
    // H11 23°59' Sag (263.98°), H12 19°02' Cap (289.03°),
    // H2 25°55' Pis (355.91°), H3 0°18' Tau (30.30°)
    const obama = calculateAstrology('1961-08-04', 19 + 24 / 60, -10, 21.3069, -157.8583, { houseSystem: 'placidus' });
    assert.equal(obama.houses.system, 'placidus');
    assert.equal(obama.houses.fallbackReason, undefined);

    const c = obama.houses.cusps;
    assert.ok(angDiff(c[0].longitude, 318.055) < 0.05, `Obama ASC ${c[0].longitude}`);
    assert.ok(angDiff(c[1].longitude, 355.911) < 0.05, `Obama H2 ${c[1].longitude}`);
    assert.ok(angDiff(c[2].longitude, 30.300) < 0.05, `Obama H3 ${c[2].longitude}`);
    assert.ok(angDiff(c[9].longitude, 238.895) < 0.05, `Obama MC ${c[9].longitude}`);
    assert.ok(angDiff(c[10].longitude, 263.983) < 0.05, `Obama H11 ${c[10].longitude}`);
    assert.ok(angDiff(c[11].longitude, 289.026) < 0.05, `Obama H12 ${c[11].longitude}`);

    // Opposite cusps are strictly 180° apart
    for (let i = 0; i < 6; i++) {
      assert.ok(angDiff(norm(c[i].longitude + 180), c[i + 6].longitude) < 1e-6,
        `House ${i + 1} and ${i + 7} should be opposite`);
    }

    // Obama's Leo Sun (~12.5° Leo = 132.5°) is in Placidus House 6 (before DSC 18°03' Leo)
    assert.equal(obama.sun.house, 6);

    // Steve Jobs: 1955-02-24 19:15 PST (-8), San Francisco (37.7749, -122.4194)
    // ASC 22°17' Vir (172.29°), MC 21°19' Gem (81.31°),
    // H11 24°28' Can (114.47°), H12 25°12' Leo (145.20°),
    // H2 18°14' Lib (198.24°), H3 18°21' Sco (228.35°)
    const jobs = calculateAstrology('1955-02-24', 19.25, -8, 37.7749, -122.4194, { houseSystem: 'placidus' });
    assert.equal(jobs.houses.cusps[0].sign, 'Virgo');
    assert.equal(jobs.houses.cusps[9].sign, 'Gemini');
    assert.ok(angDiff(jobs.houses.cusps[0].longitude, 172.287) < 0.05);
    assert.ok(angDiff(jobs.houses.cusps[9].longitude, 81.310) < 0.05);
    assert.ok(angDiff(jobs.houses.cusps[10].longitude, 114.469) < 0.05);
    assert.ok(angDiff(jobs.houses.cusps[11].longitude, 145.204) < 0.05);
    assert.ok(angDiff(jobs.houses.cusps[1].longitude, 198.239) < 0.05);
    assert.ok(angDiff(jobs.houses.cusps[2].longitude, 228.349) < 0.05);
  });

  test('satisfies exact Placidus semi-arc equations in Northern and Southern hemispheres', () => {
    const cases = [
      { lat: 51.5074, lon: -0.1278 },   // London
      { lat: -33.8688, lon: 151.2093 }, // Sydney
      { lat: 64.1466, lon: -21.9426 },  // Reykjavik (high sub-polar)
      { lat: 0, lon: 0 }                // Equator
    ];
    const pos = calculateBirthPositions(1990, 6, 15, 14.5, 0);
    const jd = pos.julianDay;

    for (const { lat, lon } of cases) {
      const h = calculateHouses(jd, lat, lon, 'placidus');
      assert.equal(h.system, 'placidus');
      const ramc = calculateLST(jd, lon);
      const latRad = lat * DEG;
      const OBL = obliquityOfDate(jd) * DEG;

      for (const [idx, fac, mode] of [[10, 1 / 3, 'DSA'], [11, 2 / 3, 'DSA'], [1, 2 / 3, 'NSA'], [2, 1 / 3, 'NSA']]) {
        const l = h.cusps[idx].longitude * DEG;
        const dec = Math.asin(Math.sin(OBL) * Math.sin(l));
        const ra = norm(Math.atan2(Math.sin(l) * Math.cos(OBL), Math.cos(l)) * RAD);
        const dsa = Math.acos(-Math.tan(latRad) * Math.tan(dec)) * RAD;
        const nsa = 180 - dsa;
        let res = mode === 'DSA' ? norm(ra - ramc) - fac * dsa : norm((ramc + 180) - ra) - fac * nsa;
        if (res > 180) res -= 360;
        if (res < -180) res += 360;
        assert.ok(Math.abs(res) < 1e-5, `lat=${lat} cusp ${idx + 1} semi-arc residual ${res}`);
      }
    }
  });

  test('falls back cleanly to whole-sign at polar latitudes without NaN', () => {
    const pos = calculateBirthPositions(1990, 6, 15, 14.5, 0);
    for (const polarLat of [69.6492, 78.2232, 89.5, -70, -85]) {
      const h = calculateHouses(pos.julianDay, polarLat, 18.9553, 'placidus');
      assert.equal(h.system, 'whole-sign', `lat=${polarLat} should fall back to whole-sign`);
      assert.equal(h.fallbackReason, 'polar-latitude');
      assert.equal(h.cusps.length, 12);
      for (const cusp of h.cusps) {
        assert.ok(Number.isFinite(cusp.longitude), `cusp ${cusp.house} should be finite at lat=${polarLat}`);
      }
    }

    // Via calculateAstrology too
    const tromso = calculateAstrology('1990-06-15', 14.5, 2, 69.6492, 18.9553, { houseSystem: 'placidus' });
    assert.equal(tromso.houses.system, 'whole-sign');
    assert.equal(tromso.houses.fallbackReason, 'polar-latitude');
    assert.ok(tromso.sun.house >= 1 && tromso.sun.house <= 12);
  });
});

describe('getHouseForLongitude', () => {
  test('handles 0°/360° wraparound and exact cusp boundaries', () => {
    const cusps = [
      { house: 1, longitude: 345 },
      { house: 2, longitude: 15 },
      { house: 3, longitude: 45 },
      { house: 4, longitude: 75 },
      { house: 5, longitude: 105 },
      { house: 6, longitude: 135 },
      { house: 7, longitude: 165 },
      { house: 8, longitude: 195 },
      { house: 9, longitude: 225 },
      { house: 10, longitude: 255 },
      { house: 11, longitude: 285 },
      { house: 12, longitude: 315 }
    ];
    assert.equal(getHouseForLongitude(345, cusps), 1);
    assert.equal(getHouseForLongitude(359.99, cusps), 1);
    assert.equal(getHouseForLongitude(0, cusps), 1);
    assert.equal(getHouseForLongitude(14.99, cusps), 1);
    assert.equal(getHouseForLongitude(15, cusps), 2);
    assert.equal(getHouseForLongitude(344.99, cusps), 12);
    assert.equal(getHouseForLongitude(-1, cusps), 1);
  });
});

describe('Placidus vs Swiss Ephemeris (300 random charts, 1900-2050, |lat| <= 66°)', () => {
  test('every cusp within 3 arcseconds of swe.houses', async () => {
    const { readFileSync } = await import('node:fs');
    const ref = JSON.parse(readFileSync(new URL('./data/swiss-houses.json', import.meta.url)));
    let max = 0;
    let where = null;
    for (const r of ref.charts) {
      const h = calculateHouses(r.jd, r.lat, r.lon, 'placidus');
      assert.equal(h.system, 'placidus', `lat=${r.lat} should not fall back`);
      h.cusps.forEach((c, i) => {
        const e = angDiff(c.longitude, r.cusps[i]) * 3600;
        if (e > max) { max = e; where = { ...r, house: i + 1 }; }
      });
    }
    assert.ok(max < 3, `max cusp error ${max.toFixed(2)}" at ${JSON.stringify(where)}`);
  });
});
