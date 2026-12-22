/**
 * Steep rising/setting curves and exact line crossings (natalengine 1.8.2).
 *
 * 1.8.1 matched curves on a shared 2° longitude grid, so it lost crossings with
 * near-vertical lines, and it left steep curves with holes many degrees tall.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as Astronomy from 'astronomy-engine';

import { calculateAstroCartography } from '../src/calculators/astrocartography.js';

const DEG = Math.PI / 180;
const EARTH_KM = 6371;

const wrap = deg => ((deg + 540) % 360 + 360) % 360 - 180;

function haversineKm(a, b) {
  const s = Math.sin(((b.lat - a.lat) * DEG) / 2) ** 2
    + Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(((b.lon - a.lon) * DEG) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(s));
}

/** Nearest distance to the drawn curve; steps over 45° of latitude are not a drawn segment. */
function minDistanceToCurveKm(points, place) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (Math.abs(b.lat - a.lat) > 45) continue;
    const dLon = wrap(b.lon - a.lon);
    for (let step = 0; step <= 100; step++) {
      const t = step / 100;
      best = Math.min(best, haversineKm(place, { lat: a.lat + t * (b.lat - a.lat), lon: a.lon + t * dLon }));
    }
  }
  return best;
}

/** Altitude and direction of a planet's ecliptic point, from astronomy-engine rather than our own equations. */
function skyAt(acg, planet, place) {
  const eps = acg.birthInfo.obliquity * DEG;
  const lam = acg.positions[planet].longitude * DEG;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / DEG;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam)) / DEG;
  const time = Astronomy.MakeTime(acg.birthInfo.julianDay - 2451545);
  return Astronomy.Horizon(time, new Astronomy.Observer(place.lat, place.lon, 0), ((ra + 360) % 360) / 15, dec);
}

/** Degrees by which `place` misses the planet's line, or Infinity on the wrong side of the sky. */
function missDegrees(acg, planet, angle, place) {
  const { altitude, azimuth } = skyAt(acg, planet, place);
  if (angle === 'ASC') return azimuth < 180 ? Math.abs(altitude) : Infinity;
  if (angle === 'DSC') return azimuth > 180 ? Math.abs(altitude) : Infinity;
  const line = acg.lines.find(l => l.planet === planet && l.angle === angle);
  return Math.abs(wrap(line.longitude - place.lon));
}

const horizonLines = acg => acg.lines.filter(l => l.type === 'curve');

describe('crossings with near-vertical lines', () => {
  test('1933-03-21 06:00 UT: Mercury ASC crosses Uranus ASC near 65.5, 2', () => {
    const acg = calculateAstroCartography('1933-03-21', 6, 0);
    const found = acg.parans.filter(p =>
      [`${p.planet1} ${p.angle1}`, `${p.planet2} ${p.angle2}`].sort().join() === 'mercury ASC,uranus ASC');
    assert.equal(found.length, 1);
    assert.ok(Math.abs(found[0].lat - 65.5) < 0.5 && Math.abs(found[0].lon - 2) < 0.5, JSON.stringify(found[0]));
  });

  test('every crossing of a horizon line sits on both lines, and none is missing', () => {
    for (const [date, hour, tz] of [['1933-03-21', 6, 0], ['1931-09-23', 12, -7], ['1943-09-23', 12, 0], ['1990-06-15', 14.5, -5]]) {
      const acg = calculateAstroCartography(date, hour, tz);
      const crossings = acg.parans.filter(p => /ASC|DSC/.test(p.angle1 + p.angle2));
      for (const p of crossings) {
        const miss = Math.max(missDegrees(acg, p.planet1, p.angle1, p), missDegrees(acg, p.planet2, p.angle2, p));
        assert.ok(miss < 0.01, `${date} ${p.planet1} ${p.angle1} x ${p.planet2} ${p.angle2} misses by ${miss}°`);
      }

      // Walk each drawn curve: wherever another planet changes side of the horizon
      // or of the meridian, the curves cross and a crossing must be reported.
      const reported = new Set(crossings.map(p => [`${p.planet1} ${p.angle1}`, `${p.planet2} ${p.angle2}`].sort().join()));
      for (const line of horizonLines(acg)) {
        for (const other of Object.keys(acg.positions).filter(name => name !== line.planet)) {
          for (let i = 1; i < line.points.length; i++) {
            const [a, b] = [line.points[i - 1], line.points[i]];
            if (Math.abs(wrap(b.lon - a.lon)) > 10 || Math.abs(b.lat - a.lat) > 45) continue;
            const [skyA, skyB] = [skyAt(acg, other, a), skyAt(acg, other, b)];
            if (skyA.altitude * skyB.altitude >= 0 || (skyA.azimuth < 180) !== (skyB.azimuth < 180)) continue;
            const key = [`${line.planet} ${line.angle}`, `${other} ${skyA.azimuth < 180 ? 'ASC' : 'DSC'}`].sort().join();
            assert.ok(reported.has(key), `${date} missing ${key} near ${JSON.stringify(a)}`);
          }
        }
      }
    }
  });
});

describe('steep rising and setting curves', () => {
  test('1931-09-23 12:00 UTC-7: Venus ASC passes within 50 km of 0, 167', () => {
    const acg = calculateAstroCartography('1931-09-23', 12, -7);
    const venus = acg.lines.find(l => l.planet === 'venus' && l.angle === 'ASC');
    const km = minDistanceToCurveKm(venus.points, { lat: 0, lon: 167 });
    assert.ok(km < 50, `${km.toFixed(0)} km`);
  });

  test('curves have no gap over 2° and no point off the horizon', () => {
    for (const [date, hour, tz] of [['1931-09-23', 12, -7], ['1933-03-21', 6, 0], ['1943-09-23', 12, 0], ['2000-12-21', 12, 0]]) {
      const acg = calculateAstroCartography(date, hour, tz);
      for (const line of horizonLines(acg)) {
        const id = `${date} ${line.planet} ${line.angle}`;
        for (let i = 0; i < line.points.length; i++) {
          const point = line.points[i];
          const miss = missDegrees(acg, line.planet, line.angle, point);
          assert.ok(miss < 0.01, `${id} point ${JSON.stringify(point)} misses by ${miss}°`);
          if (i === 0) continue;
          const prev = line.points[i - 1];
          assert.ok(Math.abs(point.lat - prev.lat) < 2 + 1e-9 && Math.abs(wrap(point.lon - prev.lon)) < 2 + 1e-9,
            `${id} gap ${JSON.stringify(prev)} to ${JSON.stringify(point)}`);
        }
      }
    }
  });
});
