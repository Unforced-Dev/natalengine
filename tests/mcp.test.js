/**
 * End-to-end stdio JSON-RPC tests for bundled MCP servers:
 * - src/mcp/index.js
 * - mcp-server/src/index.js
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function runMcpSession(scriptRelPath, requests) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, scriptRelPath)], {
      stdio: ['pipe', 'pipe', 'pipe']
    });
    const responses = new Map();
    let buffer = '';
    const expectedIds = new Set(requests.filter(r => r.id != null).map(r => r.id));

    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`MCP session timed out waiting for responses (${responses.size}/${expectedIds.size})`));
    }, 10000);

    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      let nl;
      while ((nl = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (msg.id != null) responses.set(msg.id, msg);
        if (responses.size >= expectedIds.size) {
          clearTimeout(timer);
          child.kill();
          resolve(responses);
        }
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    for (const req of requests) {
      child.stdin.write(JSON.stringify(req) + '\n');
    }
    child.stdin.end();
  });
}

describe('MCP Server — src/mcp/index.js', () => {
  test('lists existing and 1.7.0 tools and executes house_system, transits, and full_profile', async () => {
    const res = await runMcpSession('src/mcp/index.js', [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0.0' } } },
      { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
      {
        jsonrpc: '2.0', id: 3, method: 'tools/call',
        params: {
          name: 'calculate_astrology',
          arguments: { birth_date: '1961-08-04', birth_time: '19:24', latitude: 21.3069, longitude: -157.8583, timezone: -10, house_system: 'placidus' }
        }
      },
      {
        jsonrpc: '2.0', id: 4, method: 'tools/call',
        params: {
          name: 'calculate_astrology_transits',
          arguments: { birth_date: '1961-08-04', birth_time: '19:24', latitude: 21.3069, longitude: -157.8583, timezone: -10, transit_date: '2026-08-04', include_sidereal: true }
        }
      },
      {
        jsonrpc: '2.0', id: 5, method: 'tools/call',
        params: {
          name: 'calculate_full_profile',
          arguments: { birth_date: '1961-08-04', birth_time: '19:24', latitude: 21.3069, longitude: -157.8583, timezone: -10, house_system: 'whole-sign' }
        }
      }
    ]);

    const tools = res.get(2).result.tools;
    const names = tools.map(t => t.name);
    for (const expected of [
      'calculate_natal_chart', 'calculate_astrology', 'calculate_vedic',
      'calculate_human_design', 'calculate_gene_keys', 'get_planetary_positions',
      'calculate_astrology_transits', 'calculate_full_profile',
      'calculate_hd_transits', 'analyze_team'
    ]) {
      assert.ok(names.includes(expected), `tools/list should include ${expected}`);
    }

    const astro = JSON.parse(res.get(3).result.content[0].text);
    assert.equal(astro.houses.system, 'placidus');
    assert.equal(astro.sun.house, 6);

    const transits = JSON.parse(res.get(4).result.content[0].text);
    assert.equal(transits.transitDate, '2026-08-04');
    assert.ok(transits.ayanamsa > 24);
    assert.ok(transits.aspects.some(a => a.transitPlanet === 'sun' && a.natalPlanet === 'sun' && a.aspect === 'conjunction'));

    const profile = JSON.parse(res.get(5).result.content[0].text);
    assert.equal(profile.woven.summary.hdType, 'Projector');
    assert.equal(profile.woven.summary.tropicalBigThree.rising, 'Aquarius');
    assert.equal(profile.woven.planets.sun.tropical.house, 7);
    assert.equal(profile.astrocartography.referenceFrame.zodiacInvariant, true);
  });
});

describe('MCP Server — mcp-server/src/index.js', () => {
  test('stays in sync with house_system, calculate_astrology_transits, and calculate_full_profile', async () => {
    const res = await runMcpSession('mcp-server/src/index.js', [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0.0' } } },
      { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
      {
        jsonrpc: '2.0', id: 3, method: 'tools/call',
        params: {
          name: 'calculate_full_profile',
          arguments: { birth_date: '1961-08-04', birth_time: '19:24', latitude: 21.3069, longitude: -157.8583, timezone: -10, systems: ['tropical', 'human_design'], house_system: 'placidus' }
        }
      }
    ]);

    const names = res.get(2).result.tools.map(t => t.name);
    for (const expected of ['calculate_starchart', 'calculate_astrology', 'calculate_astrology_transits', 'calculate_full_profile', 'calculate_human_design', 'calculate_gene_keys']) {
      assert.ok(names.includes(expected), `mcp-server should expose ${expected}`);
    }

    const profile = JSON.parse(res.get(3).result.content[0].text);
    assert.equal(profile.tropical.houses.system, 'placidus');
    assert.equal(profile.woven.summary.hdType, 'Projector');
  });
});
