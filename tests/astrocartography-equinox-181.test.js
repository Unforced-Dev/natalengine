/**
 * Equinox regression chart (natalengine 1.8.1).
 *
 * Invented birth: equinox noon, 1943-09-23 12:00 UTC at 40, 90, asking about the birth place itself.
 * Mercury, Neptune and the Sun are near the equinox point (~180°), so their DSC
 * curves run almost along a meridian. The 1.8.0 build scanned by longitude only,
 * lost those stretches, and reported no line within 300 km.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as Astronomy from 'astronomy-engine';

import { calculateAstroCartography } from '../src/calculators/astrocartography.js';

const DEG = Math.PI / 180;
const EARTH_KM = 6371;
const HERE = { lat: 40, lon: 90 };

function haversineKm(a, b) {
  const s = Math.sin(((b.lat - a.lat) * DEG) / 2) ** 2
    + Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(((b.lon - a.lon) * DEG) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(s));
}

/** Nearest distance to the drawn curve, walking the segments between its points. */
function distanceToCurveKm(points, place) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (Math.abs(b.lon - a.lon) > 180) continue; // date line wrap
    for (let step = 0; step <= 100; step++) {
      const t = step / 100;
      best = Math.min(best, haversineKm(place, {
        lat: a.lat + t * (b.lat - a.lat),
        lon: a.lon + t * (b.lon - a.lon)
      }));
    }
  }
  return best;
}

/**
 * Distance to the true horizon curve: where a body stands h degrees from the
 * horizon, the nearest place that sees it on the horizon is h degrees away.
 */
function horizonDistanceKm(acg, planet, place) {
  const eps = acg.birthInfo.obliquity * DEG;
  const lam = acg.positions[planet].longitude * DEG;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / DEG;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam)) / DEG;
  const time = Astronomy.MakeTime(new Date('1943-09-23T12:00:00Z'));
  const observer = new Astronomy.Observer(place.lat, place.lon, 0);
  return Math.abs(Astronomy.Horizon(time, observer, ra / 15, dec).altitude) * DEG * EARTH_KM;
}

describe('Equinox noon 1943-09-23 12:00 UTC astrocartography', () => {
  const acg = calculateAstroCartography('1943-09-23', 12, 0);
  const near = acg.lines
    .filter(line => line.angle === 'ASC' || line.angle === 'DSC')
    .map(line => ({ line, id: `${line.planet} ${line.angle}`, km: distanceToCurveKm(line.points, HERE) }))
    .filter(entry => entry.km <= 300)
    .sort((a, b) => a.km - b.km);

  test('Mercury, Neptune and Sun DSC are the horizon lines within 300 km', () => {
    assert.deepEqual(near.map(entry => entry.id), ['mercury DSC', 'neptune DSC', 'sun DSC']);
    [21, 39, 145].forEach((expected, i) => {
      assert.ok(Math.abs(near[i].km - expected) < 1, `${near[i].id}: expected ~${expected} km, got ${near[i].km.toFixed(2)}`);
    });
  });

  test('those distances agree with each planet\'s altitude at the birth place', () => {
    assert.equal(near.length, 3);
    for (const { line, id, km } of near) {
      const exact = horizonDistanceKm(acg, line.planet, HERE);
      assert.ok(Math.abs(km - exact) < 1, `${id}: curve ${km.toFixed(2)} km, altitude ${exact.toFixed(2)} km`);
    }
  });
});

test('package, lockfile and both MCP servers report the same version', () => {
  const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const { version } = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
  for (const path of ['src/mcp/index.js', 'mcp-server/src/index.js']) {
    assert.ok(read(path).includes(`version: "${version}"`), path);
  }
});
