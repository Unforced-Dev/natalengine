/**
 * Pure SVG renderer tests — string in/out, no DOM anywhere.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import calculateHumanDesign from '../src/calculators/humandesign.js';
import renderBodygraphSVG, { renderChartCardSVG, THEMES } from '../src/render/bodygraph-svg.js';

const chart = calculateHumanDesign('1990-06-15', 14.5, -6);

test('renders a self-contained svg with all 64 gates twice (paths + circles)', () => {
  const svg = renderBodygraphSVG(chart);
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.endsWith('</svg>'));
  assert.equal((svg.match(/data-gate="/g) || []).length, 128);
  assert.equal((svg.match(/data-center="/g) || []).length, 9);
});

test('defined centers get theme colors, undefined stay background', () => {
  const svg = renderBodygraphSVG(chart);
  for (const name of chart.centers.definedNames) {
    assert.ok(svg.includes(`fill="${THEMES.light.centers[name]}" stroke="none" stroke-width="1.5" data-center="${name}"`),
      `${name} should be filled as defined`);
  }
  for (const name of chart.centers.allUndefinedNames) {
    assert.ok(svg.includes(`fill="${THEMES.light.undefinedCenter}" stroke="${THEMES.light.centerStroke}" stroke-width="1.5" data-center="${name}"`),
      `${name} should be undefined-styled`);
  }
});

test('dual-activated gates use the stripe pattern', () => {
  const both = chart.gates.all.find(g =>
    Object.values(chart.gates.personality).some(a => a?.gate === g) &&
    Object.values(chart.gates.design).some(a => a?.gate === g));
  if (both) {
    const svg = renderBodygraphSVG(chart, { id: 'x' });
    assert.ok(svg.includes(`fill="url(#x-stripe-both)" opacity="1" data-gate="${both}"`));
  }
});

test('dark theme swaps the palette', () => {
  const svg = renderBodygraphSVG(chart, { theme: 'dark' });
  assert.ok(svg.includes(THEMES.dark.personality));
  assert.ok(!svg.includes(THEMES.light.centers.sacral));
});

test('planet columns render 26 activations when enabled', () => {
  const svg = renderBodygraphSVG(chart, { planetColumns: true });
  const acts = (svg.match(/font-weight="600"[^>]*>\d+\.\d/g) || []).length;
  assert.equal(acts, 26);
  assert.ok(svg.includes('DESIGN') && svg.includes('PERSONALITY'));
});

test('no DOM globals touched (pure string building)', () => {
  // Would throw ReferenceError under node if the module reached for document/window
  assert.equal(typeof renderBodygraphSVG(chart), 'string');
});

test('chart card is OG-sized with identity text and escaped name', () => {
  const card = renderChartCardSVG(chart, { name: 'A <"name"> & co' });
  assert.ok(card.includes('viewBox="0 0 1200 630"'));
  assert.ok(card.includes(chart.type.name));
  assert.ok(card.includes('A &lt;&quot;name&quot;'));
  assert.ok(!card.includes('A <"name">'));
  assert.ok(card.includes('openhumandesign.com'));
  const noFooter = renderChartCardSVG(chart, { footer: '' });
  assert.ok(!noFooter.includes('openhumandesign.com'));
});

test('reflector (zero definition) renders without errors', () => {
  const reflector = calculateHumanDesign('1985-11-17', 6, 0);
  const svg = renderBodygraphSVG(reflector);
  const undefinedCenters = (svg.match(new RegExp(`fill="${THEMES.light.undefinedCenter}"[^>]*data-center="`, 'g')) || []).length;
  assert.equal(undefinedCenters, 9);
  assert.ok(renderChartCardSVG(reflector).includes('Reflector'));
});

// Helper: parse SVG path d attribute (M/L/m/l/Z) into vertex coordinates
function parsePathVertices(d) {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)/g) || [];
  const pts = [];
  let i = 0, cmd = null, x = 0, y = 0;
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
      if (cmd === 'Z' || cmd === 'z') continue;
    }
    const nx = parseFloat(tokens[i++]);
    const ny = parseFloat(tokens[i++]);
    if (cmd === 'M' || cmd === 'L') { x = nx; y = ny; if (cmd === 'M') cmd = 'L'; }
    else if (cmd === 'm' || cmd === 'l') { x += nx; y += ny; if (cmd === 'm') cmd = 'l'; }
    pts.push([x, y]);
  }
  return pts;
}

// Minimum distance between two polygon vertex sets (point-to-segment distance)
function pointToSegmentDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function polygonGap(ptsA, ptsB) {
  let min = Infinity;
  for (const [px, py] of ptsA) {
    for (let i = 0; i < ptsB.length; i++) {
      const [ax, ay] = ptsB[i];
      const [bx, by] = ptsB[(i + 1) % ptsB.length];
      min = Math.min(min, pointToSegmentDist(px, py, ax, ay, bx, by));
    }
  }
  for (const [px, py] of ptsB) {
    for (let i = 0; i < ptsA.length; i++) {
      const [ax, ay] = ptsA[i];
      const [bx, by] = ptsA[(i + 1) % ptsA.length];
      min = Math.min(min, pointToSegmentDist(px, py, ax, ay, bx, by));
    }
  }
  return min;
}

function extractActivePathPolygons(svg) {
  const layerMatch = svg.match(/<g data-layer="paths">([\s\S]*?)<\/g>/);
  assert.ok(layerMatch, 'SVG should contain data-layer="paths"');
  const paths = [];
  for (const m of layerMatch[1].matchAll(/<path\s+([^>]+)\/>/g)) {
    const attrs = m[1];
    const opacity = attrs.match(/opacity="([^"]+)"/)?.[1];
    if (opacity !== '1') continue;
    const d = attrs.match(/d="([^"]+)"/)?.[1];
    const fill = attrs.match(/fill="([^"]+)"/)?.[1];
    const gate = attrs.match(/data-gate="(\d+)"/)?.[1];
    const bridge = attrs.match(/data-channel-bridge="([^"]+)"/)?.[1];
    paths.push({ d, fill, gate: gate ? Number(gate) : null, bridge, pts: parsePathVertices(d) });
  }
  return paths;
}

function areGatesVisuallyConnected(svg, gateA, gateB, maxGap = 5) {
  const activePaths = extractActivePathPolygons(svg);
  const startIdx = activePaths.findIndex(p => p.gate === gateA);
  const endIdx = activePaths.findIndex(p => p.gate === gateB);
  if (startIdx === -1 || endIdx === -1) return false;

  const visited = new Set([startIdx]);
  const queue = [startIdx];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur === endIdx) return true;
    for (let i = 0; i < activePaths.length; i++) {
      if (visited.has(i)) continue;
      if (polygonGap(activePaths[cur].pts, activePaths[i].pts) <= maxGap) {
        visited.add(i);
        queue.push(i);
      }
    }
  }
  return false;
}

function mockChart({ personalityGates = [], designGates = [], definedCenters = [] }) {
  const toMap = (arr) => Object.fromEntries(arr.map((gate, i) => [`p${i}`, { gate, line: 1 }]));
  return {
    type: { name: 'Generator' },
    profile: { numbers: '1/3' },
    authority: { name: 'Sacral Authority' },
    centers: { definedNames: definedCenters, allUndefinedNames: [] },
    gates: { personality: toMap(personalityGates), design: toMap(designGates), all: [...new Set([...personalityGates, ...designGates])] }
  };
}

test('Issue #15: Channel 10-34 active segments connect visually across the Integration bridge', () => {
  const ch1034 = mockChart({ personalityGates: [10], designGates: [34], definedCenters: ['g', 'sacral'] });
  const svg = renderBodygraphSVG(ch1034);
  assert.ok(areGatesVisuallyConnected(svg, 10, 34),
    'Channel 10-34 should form a visually continuous path from Gate 10 to Gate 34');

  const activePaths = extractActivePathPolygons(svg);
  const upperBridge = activePaths.find(p => p.bridge === 'integration-upper');
  const lowerBridge = activePaths.find(p => p.bridge === 'integration-lower');
  assert.ok(upperBridge, 'Upper Integration bridge should be active for 10-34');
  assert.ok(lowerBridge, 'Lower Integration bridge should be active for 10-34');
  assert.equal(upperBridge.fill, THEMES.light.personality, 'Upper bridge inherits Gate 10 (personality) fill');
  assert.equal(lowerBridge.fill, THEMES.light.design, 'Lower bridge inherits Gate 34 (design) fill');
});

test('Issue #15: all four cross-junction Integration channels (10-34, 10-57, 20-34, 20-57) connect visually', () => {
  for (const [g1, g2] of [[10, 34], [10, 57], [20, 34], [20, 57]]) {
    const ch = mockChart({ personalityGates: [g1, g2] });
    const svg = renderBodygraphSVG(ch);
    assert.ok(areGatesVisuallyConnected(svg, g1, g2),
      `Channel ${g1}-${g2} should connect visually across the Integration bridge`);
  }
});

test('Issue #15: Integration bridge stays inactive when only one side or same-junction channel is active', () => {
  for (const gates of [[10], [34], [10, 20], [34, 57]]) {
    const ch = mockChart({ personalityGates: gates });
    const svg = renderBodygraphSVG(ch);
    const activePaths = extractActivePathPolygons(svg);
    assert.equal(activePaths.filter(p => p.bridge).length, 0,
      `Bridge should stay inactive for gates [${gates.join(', ')}]`);
  }
});

test('active gate paths are drawn after (on top of) inactive ones', () => {
  const ch = mockChart({ personalityGates: [10], designGates: [34], definedCenters: ['g', 'sacral'] });
  const svg = renderBodygraphSVG(ch);
  const order = [...svg.matchAll(/opacity="([\d.]+)" data-gate="(\d+)"/g)].map(m => m[1]);
  assert.equal(order.length, 64);
  const firstActive = order.indexOf('1');
  assert.ok(firstActive > 0 && order.slice(firstActive).every(o => o === '1'),
    'no faded gate path may follow an active one (inactive 20 veiled active 10 at the elbow)');
});
