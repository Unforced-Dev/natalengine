/**
 * T-1198 review fixes:
 * - N1: calculateTimingWindows caps each scan window at 730 days (an unbounded
 *   window could hang the single-threaded MCP server).
 * - N2: an MCP `ayanamsa` without `frame` implies sidereal, as transitFrameOptions does.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { calculateTimingWindows, MAX_WINDOW_DAYS } from '../src/calculators/timing.js';
import { extractFrameOptions } from '../src/mcp/formatters.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIRTH = ['1990-06-15', 14.5, -5, 40.7128, -74.006];

function runMcp(script, calls) {
  const requests = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0.0' } } },
    ...calls.map((c, i) => (c === 'tools/list'
      ? { jsonrpc: '2.0', id: i + 2, method: 'tools/list', params: {} }
      : { jsonrpc: '2.0', id: i + 2, method: 'tools/call', params: c }))
  ];
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, script)], { stdio: ['pipe', 'pipe', 'pipe'] });
    const responses = new Map();
    let buffer = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('MCP session timed out')); }, 20000);
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      let nl;
      while ((nl = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (msg.id != null) responses.set(msg.id, msg);
        if (responses.size >= requests.length) {
          clearTimeout(timer);
          child.kill();
          resolve(calls.map((_, i) => responses.get(i + 2).result));
        }
      }
    });
    child.on('error', reject);
    for (const r of requests) child.stdin.write(JSON.stringify(r) + '\n');
  });
}

describe('N1: timing window cap', () => {
  test('MAX_WINDOW_DAYS is 730', () => {
    assert.equal(MAX_WINDOW_DAYS, 730);
  });

  test('rejects windowDaysBefore or windowDaysAfter above 730', () => {
    const opts = { targetDate: '2026-06-15', planets: ['saturn'] };
    assert.throws(() => calculateTimingWindows(...BIRTH, { ...opts, windowDaysBefore: 731 }), RangeError);
    assert.throws(() => calculateTimingWindows(...BIRTH, { ...opts, windowDaysAfter: 731 }), RangeError);
    assert.throws(() => calculateTimingWindows(...BIRTH, { ...opts, windowDaysBefore: 1e8 }), /0 to 730/);
  });

  test('accepts exactly 730 each way', () => {
    const r = calculateTimingWindows(...BIRTH, {
      targetDate: '2026-06-15', windowDaysBefore: 730, windowDaysAfter: 730, planets: ['saturn']
    });
    assert.ok(Array.isArray(r.transitArcs));
  });

  for (const script of ['src/mcp/index.js', 'mcp-server/src/index.js']) {
    test(`${script}: schema documents the limit and the tool rejects 731`, async () => {
      const [list, res] = await runMcp(script, ['tools/list', {
        name: 'get_timing_windows',
        arguments: { birth_date: '1990-06-15', birth_time: '14:30', latitude: 40.7128, longitude: -74.006, timezone: -5, target_date: '2026-06-15', window_days_after: 731 }
      }]);
      const props = list.tools.find(t => t.name === 'get_timing_windows').inputSchema.properties;
      for (const key of ['window_days_before', 'window_days_after']) {
        assert.equal(props[key].minimum, 0);
        assert.equal(props[key].maximum, 730);
      }
      assert.equal(res.isError, true);
      assert.match(res.content[0].text, /0 to 730/);
    });
  }
});

describe('N2: ayanamsa without frame implies sidereal', () => {
  test('extractFrameOptions infers sidereal from ayanamsa', () => {
    assert.deepEqual(extractFrameOptions({ ayanamsa: 'lahiri' }), { frame: 'sidereal', ayanamsa: 'lahiri' });
    assert.deepEqual(extractFrameOptions({ ayanamsa: 24 }), { frame: 'sidereal', ayanamsa: 24 });
    assert.deepEqual(extractFrameOptions({}), { frame: 'tropical' });
    assert.deepEqual(extractFrameOptions({ ayanamsa: null }), { frame: 'tropical', ayanamsa: null });
    // An explicit frame still wins.
    assert.equal(extractFrameOptions({ frame: 'tropical', ayanamsa: 'lahiri' }).frame, 'tropical');
  });

  for (const script of ['src/mcp/index.js', 'mcp-server/src/index.js']) {
    test(`${script}: ayanamsa alone gives the same chart as frame sidereal + ayanamsa`, async () => {
      const birth = { birth_date: '1990-06-15', birth_time: '14:30', timezone: -5 };
      const [implied, explicit, tropical] = (await runMcp(script, [
        { name: 'calculate_human_design', arguments: { ...birth, ayanamsa: 'lahiri' } },
        { name: 'calculate_human_design', arguments: { ...birth, frame: 'sidereal', ayanamsa: 'lahiri' } },
        { name: 'calculate_human_design', arguments: birth }
      ])).map(r => JSON.parse(r.content[0].text));
      assert.equal(implied.meta.frame.zodiac, 'sidereal');
      assert.equal(implied.meta.frame.ayanamsa, 'lahiri');
      assert.deepEqual(implied.meta.frame, explicit.meta.frame);
      assert.equal(tropical.meta.frame.zodiac, 'tropical');
    });
  }
});
