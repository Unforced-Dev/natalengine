/**
 * Regression tests for T-1182 / T-1198 math edge-case fixes.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as Astronomy from 'astronomy-engine';

import calculateAstroCartography from '../src/calculators/astrocartography.js';
import { calculateAscendant, obliquityOfDate } from '../src/calculators/astronomy.js';
import { getNakshatra, calculateVimshottariSubPeriods, DASHA_ORDER } from '../src/calculators/vedic.js';
import { longitudeToTone, longitudeToBase } from '../src/calculators/humandesign.js';

function normalizeAngle(deg) {
  const a = ((deg % 360) + 360) % 360;
  return a >= 360 ? 0 : a;
}

function circularDiff(a, b) {
  let d = Math.abs(normalizeAngle(a) - normalizeAngle(b));
  if (d > 180) d = 360 - d;
  return d;
}

/**
 * Compute physical altitude rate dAlt/dt (deg/sec) for an ecliptic point
 * (eclLon, 0) at geographic (lat, lon) and Julian Day jd via astronomy-engine Horizon.
 */
function eclipticAltitudeRate(jd, lat, lon, eclLon) {
  const dtDays = 1 / 86400;
  const altAt = (tJd) => {
    const time = Astronomy.MakeTime(tJd - 2451545.0);
    const oblRad = (obliquityOfDate(tJd) * Math.PI) / 180;
    const lamRad = (eclLon * Math.PI) / 180;
    const raDeg = normalizeAngle((Math.atan2(Math.cos(oblRad) * Math.sin(lamRad), Math.cos(lamRad)) * 180) / Math.PI);
    const decDeg = (Math.asin(Math.sin(oblRad) * Math.sin(lamRad)) * 180) / Math.PI;
    const obs = new Astronomy.Observer(lat, lon, 0);
    return Astronomy.Horizon(time, obs, raDeg / 15, decDeg, 'normal').altitude;
  };
  return (altAt(jd + dtDays) - altAt(jd - dtDays)) / 2;
}

describe('Astrocartography polar ASC/DSC rising/setting & equinox sampling', () => {
  const polarCharts = [
    ['1943-07-15', 10.5, 6.5],
    ['1990-06-15', 14.5, -4],
    ['2000-12-21', 12, 0],
    ['1984-01-15', 3.25, 2],
  ];

  test('every ASC point is physically rising (dAlt/dt > 0) and every DSC point is setting (dAlt/dt < 0), including |lat| >= 66.55°', () => {
    let polarChecked = 0;
    let subPolarChecked = 0;
    const swaps = [];
    const ascMismatches = [];

    for (const [date, hour, tz] of polarCharts) {
      const acg = calculateAstroCartography(date, hour, tz);
      const jd = acg.birthInfo.julianDay;

      for (const line of acg.lines) {
        if (line.angle !== 'ASC' && line.angle !== 'DSC') continue;
        const planetLon = acg.positions[line.planet].longitude;
        const expectedAsc = line.angle === 'ASC' ? planetLon : normalizeAngle(planetLon + 180);

        for (const pt of line.points) {
          const isPolar = Math.abs(pt.lat) >= 66.55;
          if (isPolar) polarChecked++;
          else subPolarChecked++;

          const dAlt = eclipticAltitudeRate(jd, pt.lat, pt.lon, planetLon);
          const wrongDir = line.angle === 'ASC' ? dAlt <= 0 : dAlt >= 0;
          if (wrongDir) {
            swaps.push(`${date} ${line.planet}.${line.angle} (${pt.lat.toFixed(2)}, ${pt.lon.toFixed(2)}) dAlt/dt=${dAlt.toFixed(6)}`);
          }

          const calcAsc = calculateAscendant(jd, pt.lat, pt.lon);
          const diff = circularDiff(calcAsc, expectedAsc);
          if (diff >= 0.05) {
            ascMismatches.push(`${date} ${line.planet}.${line.angle} (${pt.lat.toFixed(2)}, ${pt.lon.toFixed(2)}) diff=${diff.toFixed(6)}°`);
          }
          if (!isPolar) {
            assert.ok(diff < 2e-11, `Sub-polar accuracy drift: ${date} ${line.planet}.${line.angle} (${pt.lat.toFixed(2)}, ${pt.lon}) diff=${diff}`);
          }
        }
      }
    }

    assert.ok(polarChecked > 100, `Expected substantial polar sample, got ${polarChecked}`);
    assert.ok(subPolarChecked > 100, `Expected substantial sub-polar sample, got ${subPolarChecked}`);
    assert.equal(swaps.length, 0, `Found ${swaps.length} ASC/DSC swaps; first: ${swaps[0]}`);
    assert.equal(ascMismatches.length, 0, `Found ${ascMismatches.length} ASC mismatches; first: ${ascMismatches[0]}`);
  });

  test('near-equinox Sun ASC and DSC curves are non-empty, continuous, and physically accurate', () => {
    const equinoxCharts = [
      ['2026-03-20', 14.7667, 0],
      ['1993-09-22', 18, -5],
    ];

    for (const [date, hour, tz] of equinoxCharts) {
      const acg = calculateAstroCartography(date, hour, tz, { planets: ['sun'], angles: ['ASC', 'DSC'] });
      const jd = acg.birthInfo.julianDay;
      const sunLon = acg.positions.sun.longitude;

      for (const angle of ['ASC', 'DSC']) {
        const line = acg.lines.find(l => l.planet === 'sun' && l.angle === angle);
        assert.ok(line, `${date} missing sun.${angle}`);
        assert.ok(line.points.length >= 40, `${date} sun.${angle} too sparse: ${line.points.length} points`);

        const expectedAsc = angle === 'ASC' ? sunLon : normalizeAngle(sunLon + 180);
        for (let i = 0; i < line.points.length; i++) {
          const pt = line.points[i];
          assert.ok(pt.lat >= -80 && pt.lat <= 80, `${date} sun.${angle} lat out of bounds: ${pt.lat}`);
          assert.ok(pt.lon >= -180 && pt.lon <= 180, `${date} sun.${angle} lon out of bounds: ${pt.lon}`);

          const dAlt = eclipticAltitudeRate(jd, pt.lat, pt.lon, sunLon);
          if (angle === 'ASC') assert.ok(dAlt > 0, `${date} sun.ASC not rising at ${JSON.stringify(pt)} (dAlt=${dAlt})`);
          else assert.ok(dAlt < 0, `${date} sun.DSC not setting at ${JSON.stringify(pt)} (dAlt=${dAlt})`);

          const diff = circularDiff(calculateAscendant(jd, pt.lat, pt.lon), expectedAsc);
          assert.ok(diff < 0.05, `${date} sun.${angle} mismatch ${diff}° at ${JSON.stringify(pt)}`);

          if (i > 0) {
            const prev = line.points[i - 1];
            let dLon = Math.abs(pt.lon - prev.lon);
            if (dLon > 180) dLon = 360 - dLon;
            const dLat = Math.abs(pt.lat - prev.lat);
            assert.ok(dLat <= 5 && dLon <= 5, `${date} sun.${angle} discontinuity between ${JSON.stringify(prev)} and ${JSON.stringify(pt)}`);
          }
        }
      }
    }
  });
});

describe('getNakshatra boundary normalization', () => {
  const requiredFields = ['name', 'lord', 'number', 'pada', 'startDegree', 'endDegree', 'degreeInNakshatra'];

  test('handles exact, negative, wrap-around, and multi-turn longitudes with zero undefined fields', () => {
    const cases = [
      { lon: 0, expectedName: 'Ashwini', expectedNumber: 1, expectedPada: 1 },
      { lon: -1e-15, expectedName: 'Ashwini', expectedNumber: 1, expectedPada: 1 },
      { lon: -0.0001, expectedName: 'Revati', expectedNumber: 27, expectedPada: 4 },
      { lon: 360 - 1e-15, expectedName: 'Ashwini', expectedNumber: 1, expectedPada: 1 },
      { lon: 360, expectedName: 'Ashwini', expectedNumber: 1, expectedPada: 1 },
      { lon: 720, expectedName: 'Ashwini', expectedNumber: 1, expectedPada: 1 },
      { lon: 360 - 1e-12, expectedName: 'Revati', expectedNumber: 27, expectedPada: 4 },
    ];

    for (const { lon, expectedName, expectedNumber, expectedPada } of cases) {
      const nak = getNakshatra(lon);
      for (const field of requiredFields) {
        assert.notEqual(nak[field], undefined, `getNakshatra(${lon}).${field} was undefined`);
      }
      assert.equal(nak.name, expectedName, `getNakshatra(${lon}).name`);
      assert.equal(nak.number, expectedNumber, `getNakshatra(${lon}).number`);
      assert.equal(nak.pada, expectedPada, `getNakshatra(${lon}).pada`);
      assert.ok(nak.number >= 1 && nak.number <= 27);
      assert.ok(nak.pada >= 1 && nak.pada <= 4);
      assert.ok(nak.degreeInNakshatra >= 0 && nak.degreeInNakshatra <= 360 / 27);
    }
  });
});

describe('calculateVimshottariSubPeriods Mahadasha-boundary continuity', () => {
  test('125-year scan has zero fromLord: null for mIdx > 0 and 0ms gap/overlap at every level', () => {
    const birthUtMs = Date.UTC(1990, 5, 15, 12, 0, 0);
    const endUtMs = birthUtMs + 125 * 365.25 * 86400000;
    const moonNak = getNakshatra(123.45);
    const res = calculateVimshottariSubPeriods(moonNak, birthUtMs, birthUtMs + 1000, birthUtMs, endUtMs);

    const byLevel = {
      mahadasha: res.transitions.filter(t => t.level === 'mahadasha'),
      antardasha: res.transitions.filter(t => t.level === 'antardasha'),
      pratyantardasha: res.transitions.filter(t => t.level === 'pratyantardasha'),
    };

    assert.ok(byLevel.mahadasha.length >= 9, `Expected >= 9 mahadasha transitions, got ${byLevel.mahadasha.length}`);
    assert.ok(byLevel.pratyantardasha.length > 500, `Expected > 500 pratyantardasha transitions, got ${byLevel.pratyantardasha.length}`);

    for (const level of ['mahadasha', 'antardasha', 'pratyantardasha']) {
      const list = byLevel[level];
      const nullFrom = list.filter(t => t.fromLord === null || t.fromLord === undefined);
      assert.equal(nullFrom.length, 0, `${level} has ${nullFrom.length} null fromLord transitions; first: ${JSON.stringify(nullFrom[0])}`);

      for (let i = 1; i < list.length; i++) {
        const prev = list[i - 1];
        const cur = list[i];
        assert.equal(cur.fromLord, prev.toLord, `${level}[${i}] lord discontinuity: ${prev.toLord} -> ${cur.fromLord}`);
        assert.equal(
          Date.parse(cur.startDate),
          Date.parse(prev.endDate),
          `${level}[${i}] time gap/overlap: ${prev.endDate} vs ${cur.startDate}`
        );
      }
    }

    // Explicitly verify each mahadasha boundary has matching antardasha & pratyantardasha fromLord
    for (const m of byLevel.mahadasha) {
      const mStart = Date.parse(m.startDate);
      const prevAntarIdx = (DASHA_ORDER.indexOf(m.fromLord) + 8) % 9;
      const prevPratLord = DASHA_ORDER[(prevAntarIdx + 8) % 9];
      const pratAtBoundary = byLevel.pratyantardasha.find(p => Date.parse(p.startDate) === mStart);
      assert.ok(pratAtBoundary, `Missing pratyantardasha transition at mahadasha boundary ${m.startDate}`);
      assert.equal(pratAtBoundary.fromLord, prevPratLord);
      assert.equal(pratAtBoundary.toLord, m.toLord);
    }
  });
});

describe('Human Design exact Tone and Base divisors', () => {
  test('zero boundary drift across all 64x6x6x6 Tone and Base boundaries + 1e-10°', () => {
    const GATE_WHEEL_OFFSET = 358.25;
    const TONE_SPAN = 5.625 / 216;
    const BASE_SPAN = 5.625 / 1080;

    let toneDrifts = 0;
    let baseDrifts = 0;
    let firstToneDrift = null;
    let firstBaseDrift = null;

    for (let g = 0; g < 64; g++) {
      for (let l = 0; l < 6; l++) {
        for (let c = 0; c < 6; c++) {
          for (let t = 0; t < 6; t++) {
            const lon = GATE_WHEEL_OFFSET + g * 5.625 + l * 0.9375 + c * 0.15625 + t * TONE_SPAN + 1e-10;
            const gotTone = longitudeToTone(lon);
            if (gotTone !== t + 1) {
              toneDrifts++;
              if (!firstToneDrift) firstToneDrift = { g, l, c, t: t + 1, gotTone, lon };
            }

            for (let b = 0; b < 5; b++) {
              const bLon = GATE_WHEEL_OFFSET + g * 5.625 + l * 0.9375 + c * 0.15625 + t * TONE_SPAN + b * BASE_SPAN + 1e-10;
              const gotBase = longitudeToBase(bLon);
              if (gotBase !== b + 1) {
                baseDrifts++;
                if (!firstBaseDrift) firstBaseDrift = { g, l, c, t: t + 1, b: b + 1, gotBase, bLon };
              }
            }
          }
        }
      }
    }

    assert.equal(toneDrifts, 0, `Found ${toneDrifts} tone drifts; first: ${JSON.stringify(firstToneDrift)}`);
    assert.equal(baseDrifts, 0, `Found ${baseDrifts} base drifts; first: ${JSON.stringify(firstBaseDrift)}`);
  });
});
