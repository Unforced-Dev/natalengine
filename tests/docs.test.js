/**
 * The docs (site/*.html, README.md) match the package:
 * - every JavaScript example runs, as a user would run it, and prints exactly
 *   the output its comments show
 * - every field in the first column of a "Field" table exists on a real result
 * - docs.html covers every export, mcp.html every tool
 *
 * Running these tests executes the JavaScript examples in those files, so read
 * a docs change before you run it, as you would a code change.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import path from 'node:path';
import * as engine from 'natalengine';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Git may check files out with CRLF line endings (the Windows default).
const read = (file) => readFileSync(path.resolve(ROOT, file), 'utf8').replaceAll('\r\n', '\n');
const decode = (html) => html.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

const docs = read('site/docs.html');
const PAGES = {
  'site/index.html': read('site/index.html'),
  'site/docs.html': docs,
  'site/mcp.html': read('site/mcp.html'),
  'README.md': read('README.md')
};
const examples = (file, text = PAGES[file]) => file.endsWith('.md')
  ? [...text.matchAll(/```(?:js|javascript)\n([\s\S]*?)```/g)].map(m => m[1])
  : [...text.matchAll(/<pre><code class="js">([\s\S]*?)<\/code>/g)].map(m => decode(m[1]));

/** Output shown for each console.log: the comment after it, or the comment lines under it. */
function shownOutput(code) {
  const shown = [];
  let afterLog = false;
  for (const line of code.split('\n')) {
    const log = line.match(/^console\.log\(.*?\);(?:\s*\/\/ (.*))?$/);
    if (log) {
      if (log[1] !== undefined) shown.push(log[1]);
      afterLog = log[1] === undefined;
      if (afterLog) shown.push(null); // replaced by the lines below it
    } else if (afterLog && line.startsWith('// ')) {
      if (shown.at(-1) === null) shown.pop();
      shown.push(line.slice(3));
    } else {
      afterLog = false;
    }
  }
  return shown;
}

// The only network call in the docs is searchPlaces('Denver'); this is Open-Meteo's answer.
const DENVER = { name: 'Denver', admin1: 'Colorado', country: 'United States', latitude: 39.73915, longitude: -104.9847, timezone: 'America/Denver', country_code: 'US' };
const OFFLINE = `data:text/javascript,${encodeURIComponent(
  `globalThis.fetch = async () => ({ ok: true, json: async () => (${JSON.stringify({ results: [DENVER] })}) });`
)}`;

describe('docs examples run and print what they show', () => {
  for (const file of Object.keys(PAGES)) {
    examples(file).forEach((code, i) => {
      test(`${file} example ${i + 1}`, async () => {
        const shown = shownOutput(code);
        assert.ok(shown.length > 0 && !shown.includes(null), 'every console.log shows its output');
        const { stdout } = await run(process.execPath, ['--import', OFFLINE, '--input-type=module', '-e', code], { cwd: ROOT });
        assert.deepEqual(stdout.trimEnd().split('\n'), shown);
      });
    });
  }
  test('the pages have examples', () => {
    assert.ok(examples('site/docs.html').length >= 14);
    assert.ok(examples('site/index.html').length >= 1);
    assert.ok(examples('README.md').length >= 1);
  });
  test('a CRLF checkout gives the same examples', (t) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'natalengine-docs-'));
    t.after(() => rmSync(dir, { recursive: true }));
    for (const file of Object.keys(PAGES)) {
      const copy = path.join(dir, path.basename(file));
      writeFileSync(copy, PAGES[file].replaceAll('\n', '\r\n'));
      assert.deepEqual(examples(file, read(copy)), examples(file), file);
    }
  });
});

describe('docs.html describes the real API', () => {
  const nyc = ['1990-06-15', 14.5, -4, 40.7128, -74.0060];
  const london = ['1988-11-02', 9.25, 0, 51.5074, -0.1278];
  const chart = (b) => {
    const hd = engine.calculateHumanDesign(...b.slice(0, 3));
    return { astro: engine.calculateAstrology(...b), vedic: engine.calculateVedic(...b), hd, gk: engine.calculateGeneKeys(hd) };
  };
  const a = chart(nyc);
  const b = chart(london);
  const results = {
    calculateAstrology: a.astro,
    calculateVedic: a.vedic,
    calculateHumanDesign: a.hd,
    calculateGeneKeys: a.gk,
    calculateAstroCartography: engine.calculateAstroCartography(...nyc.slice(0, 3)),
    calculateFullProfile: engine.calculateFullProfile(...nyc),
    calculateAstrologyTransits: engine.calculateAstrologyTransits(a.astro, '2026-06-15'),
    calculateHDTransits: engine.calculateHDTransits(a.hd, '2026-06-15'),
    calculateTimingWindows: engine.calculateTimingWindows(...nyc, { targetDate: '2026-06-15' }),
    compareAstrology: engine.compareAstrology(a.astro, b.astro),
    compareVedic: engine.compareVedic(a.vedic, b.vedic),
    compareHumanDesign: engine.compareHumanDesign(a.hd, b.hd),
    compareGeneKeys: engine.compareGeneKeys(a.gk, b.gk),
    analyzePenta: engine.analyzePenta([a.hd, b.hd])
  };
  const has = (obj, fieldPath) => {
    let value = obj;
    for (const key of fieldPath.replaceAll('[]', '.0').split('.')) {
      if (value == null || !(key in Object(value))) return false;
      value = value[key];
    }
    return value !== undefined;
  };

  const tables = [...docs.matchAll(/<table data-returns="(\w+)">([\s\S]*?)<\/table>/g)];
  test('every calculator has a field table', () => {
    assert.deepEqual(tables.map(t => t[1]).sort(), Object.keys(results).sort());
  });
  for (const [, fn, table] of tables) {
    test(`${fn} returns the listed fields`, () => {
      const cells = [...table.matchAll(/<tr><td>(.*?)<\/td>/g)].map(m => m[1]);
      const fields = cells.flatMap(c => [...c.matchAll(/<code>(.*?)<\/code>/g)].map(m => m[1]));
      assert.ok(fields.length > 0);
      assert.deepEqual(fields.filter(f => !has(results[fn], f)), []);
    });
  }

  test('every export is mentioned', () => {
    assert.deepEqual(Object.keys(engine).filter(name => !new RegExp(`\\b${name}\\b`).test(docs)), []);
  });

  test('the page names the current version', () => {
    assert.match(docs, new RegExp(`natalengine ${JSON.parse(read('package.json')).version.replaceAll('.', '\\.')}\\b`));
  });
});

test('mcp.html and the README list exactly the tools the server offers', async () => {
  const init = { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } };
  const input = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: init },
    { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }
  ].map(r => JSON.stringify(r) + '\n').join('');
  const session = run(process.execPath, [path.join(ROOT, 'src/mcp/index.js')]);
  session.child.stdin.end(input);
  const { stdout } = await session;
  const offered = JSON.parse(stdout.trim().split('\n').at(-1)).result.tools.map(t => t.name).sort();

  const table = PAGES['site/mcp.html'].match(/<table data-tools>([\s\S]*?)<\/table>/)[1];
  assert.deepEqual([...table.matchAll(/<tr><td><code>(\w+)/g)].map(m => m[1]).sort(), offered);
  const readme = PAGES['README.md'].split('### Tools')[1].split('\n## ')[0];
  assert.deepEqual([...readme.matchAll(/^\| `(\w+)`/gm)].map(m => m[1]).sort(), offered);
});
