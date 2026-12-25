/**
 * natalengine 1.8.3: one block per finding (N1-N6) from the cross-family review.
 * Every birth here is an invented person.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

import { ayanamsaOffset, resolveFrame } from '../src/calculators/ayanamsa.js';
import calculateVedic, {
  calculateVimshottariDasha,
  calculateVimshottariSubPeriods,
  getCurrentDasha,
  DASHA_ORDER
} from '../src/calculators/vedic.js';
import { calculateTimingWindows } from '../src/calculators/timing.js';
import { localToUtcMs } from '../src/calculators/astronomy.js';
import { formatTimingWindowsDetail, buildBondComparison } from '../src/mcp/formatters.js';
import calculateHumanDesign, { calculateGeneKeys } from '../src/calculators/humandesign.js';
import { compareGeneKeys } from '../src/calculators/compatibility/index.js';
import calculateFullProfile from '../src/calculators/profile.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const J2000 = 2451545.0;
const DAY = 86400000;
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

describe('N1: ayanamsa ids are looked up as own properties', () => {
  for (const id of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    test(`"${id}" is an unknown ayanamsa`, () => {
      assert.throws(() => ayanamsaOffset(id, J2000), /Unknown ayanamsa.*lahiri/);
      assert.throws(() => resolveFrame({ frame: 'sidereal', ayanamsa: id }, J2000), RangeError);
    });
  }
});

describe('N2: secondOrderArcsecPerCentury2 is in arcsec per century squared', () => {
  const quadOnly = { valueAtEpochDeg: 0, ratePerYearArcsec: 0, secondOrderArcsecPerCentury2: 3600 };

  test('3600"/cy² gives 1° after one century and 4° after two', () => {
    close(ayanamsaOffset(quadOnly, J2000 + 36525), 1, 1e-12, 'one century');
    close(ayanamsaOffset(quadOnly, J2000 - 2 * 36525), 4, 1e-12, 'two centuries back');
  });

  test('a coefficient that is not a finite number is rejected, and leaving it out is fine', () => {
    for (const bad of ['invalid', '1.1', NaN, Infinity, true]) {
      const def = { valueAtEpochDeg: 24, ratePerYearArcsec: 50, secondOrderArcsecPerCentury2: bad };
      assert.throws(() => ayanamsaOffset(def, J2000 + 36525), { name: 'RangeError', message: /secondOrderArcsecPerCentury2/ }, String(bad));
    }
    for (const none of [undefined, null]) {
      const def = { valueAtEpochDeg: 24, ratePerYearArcsec: 0, secondOrderArcsecPerCentury2: none };
      assert.equal(ayanamsaOffset(def, J2000 + 36525), 24);
    }
  });

  test('built-in Lahiri applies its own coefficient in the same units', () => {
    // 23.856944° + 100 y × 50.291″ + 1.11161″
    close(ayanamsaOffset('lahiri', J2000 + 36525), 23.856944 + (5029.1 + 1.11161) / 3600, 1e-9, 'Lahiri 2100');
  });
});

describe('N3: a transit arc cut by the 365-day scan limit is open-ended', () => {
  const run = (orb) => calculateTimingWindows('1988-04-09', 7.25, 1, 51.5, -0.12, {
    targetDate: '2026-06-15', windowDaysBefore: 0, windowDaysAfter: 0, orb
  });
  const pick = (r, name) => r.transitArcs.find(a => a.id.startsWith(name));
  const wide = run(5);

  test('no exit found: endDate and durationDays are null, the entry stays real', () => {
    const arc = pick(wide, 'uranus-conjunction-venus');
    assert.equal(arc.endDate, null);
    assert.equal(arc.endOpen, true);
    assert.equal(arc.startOpen, false);
    assert.equal(arc.durationDays, null);
    assert.equal(arc.startDate.slice(0, 10), '2026-05-01');
    assert.equal(arc.activeOnTarget, true);
  });

  test('no entry found: startDate is null and the exit stays real', () => {
    const arc = pick(wide, 'pluto-conjunction-mars');
    assert.equal(arc.startDate, null);
    assert.equal(arc.startOpen, true);
    assert.equal(arc.endOpen, false);
    assert.equal(arc.durationDays, null);
    assert.equal(arc.endDate.slice(0, 10), '2027-03-18');
    assert.equal(arc.activeOnTarget, true);
  });

  test('no reported date sits on the scan limit, and ids stay unique', () => {
    for (const arc of wide.transitArcs) {
      for (const d of [arc.startDate, arc.endDate, arc.peakDate, ...arc.exactDates]) {
        if (d === null) continue;
        const fromTarget = Math.abs(Date.parse(d) - Date.parse(wide.meta.targetUtc));
        assert.ok(Math.abs(fromTarget - 365 * DAY) > DAY / 24, `${arc.id} reports the scan limit ${d}`);
      }
    }
    assert.equal(new Set(wide.transitArcs.map(a => a.id)).size, wide.transitArcs.length);
  });

  test('an open arc with no exact hit has no peak, since it may tighten beyond the scan', () => {
    let found = 0;
    for (let y = 1970; y < 1990; y++) {
      const r = calculateTimingWindows(`${y}-04-09`, 7.25, 0, 51.5, -0.12, {
        targetDate: '2026-06-15', windowDaysBefore: 0, windowDaysAfter: 0, orb: 8, planets: ['neptune', 'pluto']
      });
      for (const a of r.transitArcs) {
        assert.equal(a.peakDate === null, (a.startOpen || a.endOpen) && a.exactDates.length === 0, a.id);
        if (a.peakDate !== null) continue;
        found++;
        assert.notEqual(a.phase, 'peak', a.id);
        assert.equal(a.transitHouse === null, !a.activeOnTarget, a.id);
      }
      formatTimingWindowsDetail({ ...r, transitArcs: r.transitArcs.filter(a => a.peakDate === null) }, 'compact');
    }
    assert.ok(found > 0, 'expected at least one arc without a peak');
  });

  test('closed arcs keep both dates and a duration', () => {
    const closed = run(2).transitArcs;
    assert.ok(closed.length > 0);
    for (const a of closed) {
      assert.equal(a.startOpen || a.endOpen, false);
      close(a.durationDays, (Date.parse(a.endDate) - Date.parse(a.startDate)) / DAY, 0.06, a.id);
    }
  });

  test('compact MCP detail shows the open side as "open"', () => {
    const spans = formatTimingWindowsDetail(
      { ...wide, transitArcs: wide.transitArcs.filter(a => a.startOpen || a.endOpen) }, 'compact'
    ).topTransitArcs.map(a => a.span);
    assert.ok(spans.length > 0);
    for (const s of spans) assert.match(s, /^(open\.\.|.*\.\.open$)/);
  });
});

describe('N4: chart and timing share one Vimshottari calculation', () => {
  const birthMs = Date.UTC(1984, 1, 11, 9, 40);

  test('both tools name the same Mahadasha an hour either side of every boundary', () => {
    for (const frac of [0.013, 0.31, 0.5, 0.777, 0.96]) {
      for (const lord of DASHA_ORDER) {
        const nak = { lord, degreeInNakshatra: (360 / 27) * frac };
        const { dashas } = calculateVimshottariDasha(nak, new Date(birthMs));
        for (const d of dashas) {
          for (const ms of [d.startDate.getTime() + 3600000, d.endDate.getTime() - 3600000]) {
            const sub = calculateVimshottariSubPeriods(nak, birthMs, ms);
            assert.equal(sub.mahadasha.lord, d.lord, `${lord} ${frac} at ${new Date(ms).toISOString()}`);
          }
          const sub = calculateVimshottariSubPeriods(nak, birthMs, d.startDate.getTime() + 3600000);
          assert.equal(sub.mahadasha.startDate, d.startDate.toISOString());
          assert.equal(sub.mahadasha.endDate, d.endDate.toISOString());
        }
      }
    }
  });

  test('at every published transition the new period is active, and 1 ms earlier the old one is', () => {
    const levels = ['mahadasha', 'antardasha', 'pratyantardasha'];
    const births = [Date.UTC(2000, 0, 1), Date.UTC(1931, 4, 6, 3, 7) + 0.6, birthMs + 1 / 3];
    for (const birth of births) {
      const nak = { lord: 'Jupiter', degreeInNakshatra: 1.23456789 };
      const { dashas } = calculateVimshottariDasha(nak, new Date(birth));
      const at = (ms) => calculateVimshottariSubPeriods(nak, birth, ms);
      const { transitions } = calculateVimshottariSubPeriods(nak, birth, birth, birth, birth + 60 * 365.25 * DAY);
      assert.equal(at(birth).mahadasha?.startDate, dashas[0].startDate.toISOString(), 'active at the birth instant');
      assert.equal(at(birth).mahadasha.endDate, dashas[0].endDate.toISOString());
      assert.deepEqual(levels.filter(l => transitions.some(t => t.level === l)), levels);
      for (const t of transitions) {
        const ms = Date.parse(t.date);
        const [before, after] = [at(ms - 1), at(ms)];
        assert.equal(after[t.level].lord, t.toLord, `${t.level} at ${t.date}`);
        assert.equal(after[t.level].startDate, t.date);
        assert.equal(before[t.level].lord, t.fromLord, `${t.level} before ${t.date}`);
        assert.equal(before[t.level].endDate, t.date);
        assert.equal(getCurrentDasha(dashas, new Date(ms)).lord, after.mahadasha.lord, t.date);
        assert.equal(getCurrentDasha(dashas, new Date(ms - 1)).lord, before.mahadasha.lord, t.date);
      }
    }
  });

  test('calculateVedic starts the timeline at the birth instant in UT', () => {
    const chart = calculateVedic('1984-02-11', 15 + 10 / 60, 5.5);
    assert.equal(chart.dasha.dashas[0].startDate.toISOString(), '1984-02-11T09:40:00.000Z');
    assert.ok(chart.dasha.dashas.includes(chart.dasha.current), 'current is one of the listed periods');
  });

  test('chart, timing and sub-periods publish the same dates for a birth off the whole millisecond', () => {
    const hour = 23.9082377;
    const listed = calculateVedic('1984-02-11', hour, 0);
    const second = listed.dasha.dashas[1];
    const dates = (p) => [p.lord, new Date(p.startDate).toISOString(), new Date(p.endDate).toISOString()];
    const targetDate = new Date(second.startDate);
    const timing = calculateTimingWindows('1984-02-11', hour, 0, null, null, {
      targetDate, windowDaysBefore: 0, windowDaysAfter: 0, planets: []
    });
    const sub = calculateVimshottariSubPeriods(
      listed.positions.moon.nakshatra, localToUtcMs(1984, 2, 11, hour, 0), targetDate.getTime());
    assert.deepEqual(dates(timing.dasha.mahadasha), dates(second));
    assert.deepEqual(dates(sub.mahadasha), dates(second));
  });

  test('a target string naming the birth instant falls in the birth period', () => {
    const r = calculateTimingWindows('1970-01-01', 61 / 3600, 0, null, null, {
      targetDate: '1970-01-01T00:01:01Z', windowDaysBefore: 0, windowDaysAfter: 0, planets: []
    });
    assert.equal(r.meta.targetUtc, '1970-01-01T00:01:01.000Z');
    assert.equal(r.dasha.mahadasha?.startDate, '1970-01-01T00:01:01.000Z');
  });

  test('dasha.current matches timing past the first nine periods and before birth', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 5, 15) });
    const agree = (date) => {
      const vedic = calculateVedic(date, 6, 0).dasha;
      const timing = calculateTimingWindows(date, 6, 0, null, null, {
        targetDate: new Date(), windowDaysBefore: 0, windowDaysAfter: 0, planets: []
      }).dasha.mahadasha;
      assert.equal(vedic.current?.lord ?? null, timing?.lord ?? null, date);
      assert.equal(vedic.current?.endDate.toISOString() ?? null, timing?.endDate ?? null, date);
      return vedic;
    };
    let pastNine = 0;
    for (let day = 1; day <= 28; day++) {
      const v = agree(`1908-03-${String(day).padStart(2, '0')}`);
      if (v.dashas.at(-1).endDate <= new Date()) pastNine++;
    }
    assert.ok(pastNine > 0, 'expected a birth whose nine listed periods have all ended');
    assert.equal(agree('2027-01-10').current, null);
  });
});

function mcpCalls(script, calls) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, script)], { stdio: ['pipe', 'pipe', 'inherit'] });
    const out = [];
    let buffer = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error(`${script} timed out`)); }, 120000);
    child.on('error', reject);
    child.stdin.on('error', () => {}); // a dead server is reported by 'exit'
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`${script} exited early (${code})`)); });
    child.stdout.on('data', (chunk) => {
      buffer += chunk;
      let nl;
      while ((nl = buffer.indexOf('\n')) !== -1) {
        const msg = JSON.parse(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
        if (msg.id > 0) out[msg.id - 1] = msg.result;
        if (Object.keys(out).length === calls.length) { clearTimeout(timer); child.kill(); resolve(out); }
      }
    });
    const send = (m) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
    send({ id: 0, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
    send({ method: 'notifications/initialized' });
    calls.forEach(([name, args], i) => send({ id: i + 1, method: 'tools/call', params: { name, arguments: args } }));
  });
}

describe('N5: Gene Keys labels need a real true (or "true")', () => {
  const HAS_LABELS = /"(gift|siddhi|spectrum|prime_gifts|labelsCredit|labels_credit)"/; // not "shadow": zodiac signs have one
  const born = { birth_date: '1984-02-11', birth_time: '15:10', latitude: 39.7, longitude: -105, timezone: -7 };
  const born2 = { ...born, birth_date: '1986-09-03' };
  const pair = { person_a: born, person_b: born2 };
  const servers = {
    'src/mcp/index.js': [
      ['calculate_natal_chart', born, 'labels'], ['calculate_natal_chart', born, 'gene_keys_labels'],
      ['calculate_full_profile', born, 'gene_keys_labels'], ['calculate_full_profile', born, 'labels'],
      ['calculate_gene_keys', born, 'labels'], ['compare_bonds', pair, 'labels'],
      ['compare_charts', pair, 'labels'], ['compare_gene_keys', pair, 'labels']
    ],
    'mcp-server/src/index.js': [
      ['calculate_starchart', born, 'labels'], ['calculate_full_profile', born, 'gene_keys_labels'],
      ['compare_bonds', pair, 'labels'], ['calculate_gene_keys', born, 'labels']
    ]
  };

  for (const [script, tools] of Object.entries(servers)) {
    test(`${script}: "false" stays off and "true" turns labels on in every tool`, async () => {
      const cases = tools.flatMap(([name, args, key]) =>
        [['false', false], ['true', true]]
          .map(([value, on]) => ({ name, args: { ...args, [key]: value }, key, value, on })));
      const results = await mcpCalls(script, cases.map(c => [c.name, c.args]));
      cases.forEach((c, i) => {
        const text = results[i].content[0].text;
        const what = `${c.name} ${c.key}=${JSON.stringify(c.value)}`;
        assert.ok(!results[i].isError, `${what}: ${text.slice(0, 200)}`);
        // Comparisons may have no shared key to label, so check the mode they report too.
        const on = HAS_LABELS.test(text) || /"(labels|geneKeysLabels)":\s*true/.test(text);
        assert.equal(on, c.on, what);
      });
    });
  }

  test('compareGeneKeys without options applies the rule to the profile it is given', () => {
    const gk = calculateGeneKeys(calculateHumanDesign('1984-02-11', 15.2, -7), { labels: true });
    for (const [value, on] of [['false', false], [1, false], [false, false], [true, true], ['true', true]]) {
      const profile = { ...gk, meta: { ...gk.meta, labels: value } };
      const result = compareGeneKeys(profile, profile);
      assert.equal(result.meta.labels, on, JSON.stringify(value));
      assert.equal(HAS_LABELS.test(JSON.stringify(result)), on, JSON.stringify(value));
    }
  });

  test('the library functions apply the same rule', () => {
    const hd = calculateHumanDesign('1984-02-11', 15.2, -7);
    const plain = calculateGeneKeys(hd);
    for (const [value, on] of [['false', false], [1, false], ['yes', false], [true, true], ['true', true]]) {
      const gk = calculateGeneKeys(hd, { labels: value });
      assert.equal(gk.meta.labels, on);
      assert.equal('gift' in gk.lifeWork, on);
      assert.equal(compareGeneKeys(plain, plain, { labels: value }).meta.labels, on);
      const profile = calculateFullProfile('1984-02-11', 15.2, -7, 39.7, -105, { geneKeysLabels: value });
      assert.equal(HAS_LABELS.test(JSON.stringify(profile)), on);
      const p = { birthDate: '1984-02-11', birthHour: 15.2, timezone: -7, latitude: 39.7, longitude: -105 };
      const bond = buildBondComparison(p, p, { labels: value, detail: 'full' });
      assert.equal(/"labels":true/.test(JSON.stringify(bond)), on);
    }
  });
});

describe('N6: docs.html matches the engine', () => {
  const html = readFileSync(path.join(ROOT, 'docs.html'), 'utf8');
  const section = (title) => html.split('<section').find(s => s.includes(`<h2>${title}</h2>`));
  const code = (s) => s.match(/<pre><code>([\s\S]*?)<\/code><\/pre>/)[1]
    .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

  test('the quick start prints what its comments say', async () => {
    const src = code(section('Quick Start'));
    const expected = [...src.matchAll(/console\.log\([^\n]*\);\s*\/\/ ("[^\n]*"|\d+|undefined)/g)]
      .map(m => m[1] === 'undefined' ? undefined : JSON.parse(m[1]));
    assert.equal(expected.length, src.match(/console\.log/g).length, 'every console.log has its output');
    const engine = pathToFileURL(path.join(ROOT, 'src/index.js')).href;
    const printed = [];
    const body = src.replace(/import (\{[\s\S]*?\}) from 'natalengine';/, `const $1 = engine;`);
    new Function('engine', 'console', body)(await import(engine), { log: (v) => printed.push(v) });
    assert.deepEqual(printed, expected);
  });

  test('the Gene Keys schema lists the default sphere fields and documents labels', () => {
    const s = section('calculateGeneKeys()');
    const listed = s.match(/lifeWork: \{([^}/]*)/)[1].split(',').map(f => f.trim()).filter(Boolean);
    const gk = calculateGeneKeys(calculateHumanDesign('1984-02-11', 15.2, -7));
    assert.deepEqual(listed.sort(), Object.keys(gk.activationSequence.lifeWork).sort());
    assert.match(s, /<code>options\.labels<\/code> \(boolean, optional\)/);
  });
});
