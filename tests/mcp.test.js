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

describe('MCP 1.8.0 — Timing, Compare Bonds, Detail Modes, Frames, and IP Leak Check', async () => {
  const { GENE_KEY_SPECTRUM, CODON_RING_LABELS } = await import('../src/data/gene-key-labels.js');

  function assertNoRuddVocabulary(obj, context) {
    const text = JSON.stringify(obj);
    for (const ringName of Object.values(CODON_RING_LABELS)) {
      assert.ok(!text.includes(ringName), `${context}: leaked Codon Ring name "${ringName}"`);
    }
    for (const triad of Object.values(GENE_KEY_SPECTRUM)) {
      for (const word of triad) {
        assert.ok(!text.includes(`"${word}"`), `${context}: leaked Rudd spectrum word "${word}"`);
      }
    }
  }

  for (const scriptPath of ['src/mcp/index.js', 'mcp-server/src/index.js']) {
    test(`${scriptPath}: get_timing_windows, compare_bonds, detail modes (< 4KB compact), frames, and labels:false leak check`, async () => {
      const res = await runMcpSession(scriptPath, [
        { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.8.0' } } },
        { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
        // 3: get_timing_windows compact
        {
          jsonrpc: '2.0', id: 3, method: 'tools/call',
          params: {
            name: 'get_timing_windows',
            arguments: {
              birth_date: '1990-06-15', birth_time: '14:30', latitude: 40.7128, longitude: -74.006, timezone: -5,
              target_date: '2026-06-15', detail: 'compact'
            }
          }
        },
        // 4: compare_bonds compact
        {
          jsonrpc: '2.0', id: 4, method: 'tools/call',
          params: {
            name: 'compare_bonds',
            arguments: {
              person_a: { name: 'Alice', birth_date: '1977-07-07', birth_time: '07:07', latitude: 34.0522, longitude: -118.2437, timezone: -7 },
              person_b: { name: 'Bob', birth_date: '1966-06-06', birth_time: '06:06', latitude: 40.7128, longitude: -74.006, timezone: -4 },
              detail: 'compact'
            }
          }
        },
        // 5: calculate_full_profile compact with True Sidereal frame
        {
          jsonrpc: '2.0', id: 5, method: 'tools/call',
          params: {
            name: 'calculate_full_profile',
            arguments: {
              birth_date: '1985-06-15', birth_time: '14:30', latitude: 39.7392, longitude: -104.9903, timezone: -6,
              frame: 'sidereal', ayanamsa: 'true-sidereal-midpoint', detail: 'compact'
            }
          }
        },
        // 6: calculate_gene_keys default (labels: false)
        {
          jsonrpc: '2.0', id: 6, method: 'tools/call',
          params: {
            name: 'calculate_gene_keys',
            arguments: {
              birth_date: '1985-06-15', birth_time: '14:30', timezone: -6,
              frame: 'sidereal', ayanamsa: 'true-sidereal-midpoint'
            }
          }
        },
        // 7: sidereal without ayanamsa -> error
        {
          jsonrpc: '2.0', id: 7, method: 'tools/call',
          params: {
            name: 'calculate_human_design',
            arguments: { birth_date: '1985-06-15', birth_time: '14:30', timezone: -6, frame: 'sidereal' }
          }
        }
      ]);

      const toolNames = res.get(2).result.tools.map(t => t.name);
      assert.ok(toolNames.includes('get_timing_windows'), `${scriptPath} should expose get_timing_windows`);
      assert.ok(toolNames.includes('compare_bonds'), `${scriptPath} should expose compare_bonds`);

      // Timing compact
      const timingText = res.get(3).result.content[0].text;
      assert.ok(Buffer.byteLength(timingText, 'utf8') < 4096, `${scriptPath} compact timing should be < 4KB, got ${Buffer.byteLength(timingText)}`);
      const timing = JSON.parse(timingText);
      assert.equal(timing.detail, 'compact');
      assert.ok(timing.dasha.mahadasha.lord);
      assert.ok(Array.isArray(timing.topTransitArcs));
      assert.ok(timing.topTransitArcs.length <= 5);

      // Compare bonds compact + zero Rudd leak
      const bondsText = res.get(4).result.content[0].text;
      assert.ok(Buffer.byteLength(bondsText, 'utf8') < 4096, `${scriptPath} compact bonds should be < 4KB, got ${Buffer.byteLength(bondsText)}`);
      const bonds = JSON.parse(bondsText);
      assert.equal(bonds.meta.geneKeysLabels, false);
      assert.ok(bonds.humanDesign.compositeType);
      assert.ok(Array.isArray(bonds.geneKeys.programmingPartners));
      assert.ok(Array.isArray(bonds.geneKeys.sharedCodonRings));
      assert.ok(typeof bonds.astrology.overallScore === 'number');
      assert.ok(typeof bonds.vedic.totalPoints === 'number' && bonds.vedic.maxPoints === 36);
      assertNoRuddVocabulary(bonds.geneKeys, `${scriptPath} compare_bonds`);

      // Full profile compact + True Sidereal + zero Rudd leak
      const profileText = res.get(5).result.content[0].text;
      assert.ok(Buffer.byteLength(profileText, 'utf8') < 4096, `${scriptPath} compact profile should be < 4KB, got ${Buffer.byteLength(profileText)}`);
      const profile = JSON.parse(profileText);
      assert.equal(profile.meta.frame.ayanamsa, 'true-sidereal-midpoint');
      assert.equal(profile.geneKeys.lifeWork.keyLine, '23.6');
      assert.equal(profile.meta.geneKeysLabels, false);
      assertNoRuddVocabulary(profile.geneKeys, `${scriptPath} full_profile.geneKeys`);
      assertNoRuddVocabulary(profile.summary.lifesWorkGeneKey, `${scriptPath} full_profile.summary`);

      // calculate_gene_keys default (labels: false) -> zero Rudd leak + 11 pathways + 3 spokes
      const gk = JSON.parse(res.get(6).result.content[0].text);
      assert.equal(gk.meta.labels, false);
      assert.equal(gk.meta.frame.ayanamsa, 'true-sidereal-midpoint');
      assert.equal(gk.pathways.length, 11);
      assert.equal(gk.spokes.length, 3);
      assert.equal(gk.activationSequence.lifeWork.keyLine, '23.6');
      assert.equal(gk.activationSequence.lifeWork.programmingPartner, 43);
      assertNoRuddVocabulary(gk, `${scriptPath} calculate_gene_keys`);

      // Sidereal without ayanamsa must error
      assert.equal(res.get(7).result.isError, true);
    });
  }
});
