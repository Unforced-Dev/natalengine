/**
 * Gene Keys Completeness & IP Hygiene Tests (natalengine 1.8.0)
 *
 * Verifies:
 * - All 64 wheel-derived PROGRAMMING_PARTNERS (symmetric involutions fixing the 17-key bug)
 * - All 21 CODON_RINGS covering all 64 gates once each with genetic-code codon counts
 * - All 11 pathways + 3 Pearl dashed spokes + spheres map + aliases
 * - IP hygiene: zero AI prose paragraphs in GENE_KEY_DESCRIPTIONS, NOTICE present,
 *   labels: false default emits zero Rudd Shadow/Gift/Siddhi keywords or Codon Ring names
 * - Opt-in labels: true attaches Shadow/Gift/Siddhi, codonRing.name, primeGifts, and credit
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import calculateHumanDesign, {
  calculateGeneKeys,
  GATE_ORDER,
  CODON_RINGS,
  PROGRAMMING_PARTNERS,
  getCodonRing,
  getProgrammingPartner,
  longitudeToGate
} from '../src/calculators/humandesign.js';
import { compareGeneKeys } from '../src/calculators/compatibility/genekeys.js';
import calculateFullProfile from '../src/calculators/profile.js';
import { GENE_KEY_DESCRIPTIONS } from '../src/data/gene-key-descriptions.js';
import { GENE_KEY_SPECTRUM, CODON_RING_LABELS } from '../src/data/gene-key-labels.js';

describe('Wheel-Derived PROGRAMMING_PARTNERS (64 Symmetric Involutions)', () => {
  test('all 64 gates are symmetric involutions matching gateAt(lon + 180°)', () => {
    const keys = Object.keys(PROGRAMMING_PARTNERS).map(Number);
    assert.equal(keys.length, 64);

    const GATE_WHEEL_OFFSET = 358.25;
    for (let idx = 0; idx < 64; idx++) {
      const gate = GATE_ORDER[idx];
      const midLon = (GATE_WHEEL_OFFSET + (idx + 0.5) * 5.625) % 360;
      const oppositeGate = longitudeToGate((midLon + 180) % 360);

      assert.equal(PROGRAMMING_PARTNERS[gate], oppositeGate, `Gate ${gate} partner should match wheel +180°`);
      assert.equal(getProgrammingPartner(gate), oppositeGate);
      assert.notEqual(oppositeGate, gate, `Gate ${gate} cannot partner itself`);
      assert.equal(PROGRAMMING_PARTNERS[oppositeGate], gate, `Partner mapping must be an involution for ${gate}`);
    }
  });

  test('fixes the 17 previously buggy programming partner pairs', () => {
    const fixedPairs = [
      [3, 50], [23, 43], [21, 48], [24, 44], [25, 46],
      [27, 28], [32, 42], [51, 57], [53, 54], [56, 60]
    ];
    for (const [a, b] of fixedPairs) {
      assert.equal(PROGRAMMING_PARTNERS[a], b, `${a} should partner ${b}`);
      assert.equal(PROGRAMMING_PARTNERS[b], a, `${b} should partner ${a}`);
    }
  });
});

describe('21 Biochemical CODON_RINGS (64 Gates Once Each)', () => {
  test('covers all 64 gates exactly once with standard genetic-code codon counts', () => {
    const rings = Object.values(CODON_RINGS);
    assert.equal(rings.length, 21);

    const seen = new Set();
    for (const ring of rings) {
      assert.ok(ring.id && ring.aminoAcid && Array.isArray(ring.gates));
      assert.equal(ring.name, undefined, 'Core CODON_RINGS must not embed Rudd ring names');
      for (const g of ring.gates) {
        assert.ok(g >= 1 && g <= 64);
        assert.ok(!seen.has(g), `Duplicate gate ${g} across codon rings`);
        seen.add(g);
      }
    }
    assert.equal(seen.size, 64);

    // Verify genetic-code codon counts
    const expectedCounts = {
      leucine: 6, serine: 6, arginine: 6,
      glycine: 4, proline: 4, threonine: 4, alanine: 4, valine: 4,
      isoleucine: 3, stop: 3,
      asparagine: 2, lysine: 2, 'glutamic-acid': 2, 'aspartic-acid': 2,
      tyrosine: 2, cysteine: 2, glutamine: 2, phenylalanine: 2, histidine: 2,
      methionine: 1, tryptophan: 1
    };
    for (const [id, count] of Object.entries(expectedCounts)) {
      assert.equal(CODON_RINGS[id].gates.length, count, `${id} should have ${count} codons/gates`);
    }
  });

  test('attaches codonRing to HD gate activations and Gene Keys spheres (name ONLY when labels: true)', () => {
    const hd = calculateHumanDesign('1985-06-15', 14.5, -6, {
      frame: 'sidereal',
      ayanamsa: 'true-sidereal-midpoint'
    });
    // Personality Sun is Gate 23 (Leucine)
    assert.equal(hd.gates.personality.sun.gate, 23);
    assert.deepEqual(hd.gates.personality.sun.codonRing, {
      id: 'leucine',
      aminoAcid: 'Leucine',
      gates: [3, 20, 23, 24, 27, 42]
    });
    assert.equal(hd.gates.personality.sun.codonRing.name, undefined);

    const gkDefault = calculateGeneKeys(hd);
    assert.equal(gkDefault.activationSequence.lifeWork.programmingPartner, 43);
    assert.equal(gkDefault.activationSequence.lifeWork.codonRing.id, 'leucine');
    assert.equal(gkDefault.activationSequence.lifeWork.codonRing.name, undefined);

    const gkLabeled = calculateGeneKeys(hd, { labels: true });
    assert.equal(gkLabeled.activationSequence.lifeWork.codonRing.name, 'Ring of Life and Death');
    assert.equal(getCodonRing(41, { labels: true }).name, 'Ring of Origin');
    assert.equal(getCodonRing(41, { labels: false }).name, undefined);
  });
});

describe('11 Gene Keys Pathways, 3 Pearl Spokes, Spheres Map, and Aliases', () => {
  test('returns all 11 pathways, 3 dashed Pearl spokes, 13 sphere ids, and aliases', () => {
    const hd = calculateHumanDesign('1985-06-15', 14.5, -6, {
      frame: 'sidereal',
      ayanamsa: 'true-sidereal-midpoint'
    });
    const gk = calculateGeneKeys(hd);

    assert.equal(gk.pathways.length, 11);
    assert.deepEqual(
      gk.pathways.map(p => p.id),
      [
        'challenge', 'breakthrough', 'coreStability',
        'dharma', 'karma', 'intelligence', 'love', 'realisation',
        'initiative', 'growth', 'service'
      ]
    );

    const challenge = gk.pathways.find(p => p.id === 'challenge');
    assert.equal(challenge.sequence, 'activation');
    assert.equal(challenge.from, 'lifeWork');
    assert.equal(challenge.to, 'evolution');
    assert.equal(challenge.fromKey, '23.6');
    assert.equal(challenge.toKey, '43.6');
    assert.equal(challenge.style, 'solid');

    const breakthrough = gk.pathways.find(p => p.id === 'breakthrough');
    assert.equal(breakthrough.style, 'dashed');
    assert.equal(breakthrough.via, 'sq');

    for (const p of gk.pathways) {
      assert.ok(p.fromKey && p.toKey, `${p.id} must have fromKey and toKey`);
      assert.ok(gk.spheres[p.from], `spheres map must contain ${p.from}`);
      assert.ok(gk.spheres[p.to], `spheres map must contain ${p.to}`);
    }

    assert.equal(gk.spokes.length, 3);
    assert.deepEqual(
      gk.spokes.map(s => `${s.from}->${s.to}:${s.style}`),
      ['pearl->brand:dashed', 'pearl->vocation:dashed', 'pearl->culture:dashed']
    );
    assert.deepEqual(gk.aliases, { core: 'vocation', brand: 'lifeWork' });
    assert.equal(gk.spheres.core.key, gk.spheres.vocation.key);
    assert.equal(gk.spheres.brand.key, gk.spheres.lifeWork.key);
  });
});

describe('Gene Keys IP Hygiene (genekeys.com Terms §22 & NOTICE)', () => {
  test('GENE_KEY_DESCRIPTIONS removes all 64 AI prose paragraphs and keeps clean structural metadata', () => {
    const keys = Object.keys(GENE_KEY_DESCRIPTIONS).map(Number);
    assert.equal(keys.length, 64);

    const serialized = JSON.stringify(GENE_KEY_DESCRIPTIONS);
    for (let k = 1; k <= 64; k++) {
      const entry = GENE_KEY_DESCRIPTIONS[k];
      assert.equal(entry.key, k);
      assert.equal(entry.description, undefined, `Key ${k} must not contain prose description`);
      assert.equal(entry.shadow, undefined, `Key ${k} must not contain shadow`);
      assert.equal(entry.gift, undefined, `Key ${k} must not contain gift`);
      assert.equal(entry.siddhi, undefined, `Key ${k} must not contain siddhi`);
      assert.equal(entry.programmingPartner, PROGRAMMING_PARTNERS[k]);
      assert.equal(entry.url, `https://genekeys.com/gene-key-${k}/`);
    }
    assert.ok(!/siddhi|frequency|transmut/i.test(serialized));
  });

  test('default calculateGeneKeys, compareGeneKeys, and calculateFullProfile leak ZERO Rudd words', () => {
    const hdA = calculateHumanDesign('1977-07-07', 7.117, -7);
    const hdB = calculateHumanDesign('1966-06-06', 6.1, -4);
    const gkA = calculateGeneKeys(hdA);
    const gkB = calculateGeneKeys(hdB);
    const cmp = compareGeneKeys(gkA, gkB);
    const profile = calculateFullProfile('1977-07-07', 7.117, -7, 34.0522, -118.2437, {
      systems: ['gene_keys']
    });

    const payloads = [gkA, gkB, cmp, profile.geneKeys, profile.woven.summary.lifesWorkGeneKey, profile.woven.planets];
    const combined = JSON.stringify(payloads);

    // Check every triad word of every key in both charts + every Codon Ring name
    const allRuddStrings = [
      ...Object.values(GENE_KEY_SPECTRUM).flat(),
      ...Object.values(CODON_RING_LABELS)
    ];

    for (const sphere of [...gkA.allKeys, ...gkB.allKeys]) {
      assert.equal(sphere.shadow, undefined);
      assert.equal(sphere.gift, undefined);
      assert.equal(sphere.siddhi, undefined);
      assert.equal(sphere.spectrum, undefined);
      assert.equal(sphere.codonRing.name, undefined);
    }
    assert.equal(gkA.primeGifts, undefined);

    // Check none of the 21 Ring names appear anywhere
    for (const ringName of Object.values(CODON_RING_LABELS)) {
      assert.ok(!combined.includes(ringName), `Default output leaked ring name: ${ringName}`);
    }
    // Check none of the 192 triad words appear as values in GK output
    for (const word of allRuddStrings) {
      // Exact quoted value check (avoids accidental substring match with generic JSON keys like "key" or "style")
      const quoted = `"${word}"`;
      assert.ok(!combined.includes(quoted), `Default GK output leaked Rudd label: ${quoted}`);
    }
  });

  test('opt-in labels: true includes triad words, ring names, primeGifts, and attribution credit', () => {
    const hd = calculateHumanDesign('1990-06-15', 14.5, -5);
    const gk = calculateGeneKeys(hd, { labels: true });

    assert.equal(gk.meta.labels, true);
    assert.ok(gk.activationSequence.lifeWork.shadow);
    assert.ok(gk.activationSequence.lifeWork.gift);
    assert.ok(gk.activationSequence.lifeWork.siddhi);
    assert.ok(gk.activationSequence.lifeWork.codonRing.name.startsWith('Ring of '));
    assert.equal(gk.primeGifts.length, 4);
    assert.match(gk.labelsCredit, /Richard Rudd/);
  });

  test('top-level NOTICE file exists and excludes Gene Keys terminology from MIT relicensing', () => {
    const notice = readFileSync(new URL('../NOTICE', import.meta.url), 'utf8');
    assert.match(notice, /MIT License/);
    assert.match(notice, /Richard Rudd/);
    assert.match(notice, /Gene Keys Publishing Ltd/);
    assert.match(notice, /excluded from/i);
  });
});
