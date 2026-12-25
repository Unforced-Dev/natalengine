# NatalEngine

Birth chart calculation engine for Western Astrology, Human Design, and Gene Keys.

Returns clean, structured data for apps and AI integrations. No interpretation, just the facts.

[Open Birth Chart](https://openbirthchart.com) is an app built on natalengine.

## Install

```bash
npm install natalengine
```

## Quick Start

```javascript
import {
  calculateAstrology,
  calculateHumanDesign,
  calculateGeneKeys
} from 'natalengine';

// Western Astrology
const astro = calculateAstrology('1990-06-15', 14.5, -5, 40.7128, -74.0060);
console.log(astro.sun.sign.name);        // "Gemini"
console.log(astro.moon.sign.name);       // "Pisces"
console.log(astro.rising.sign.name);     // "Libra"
console.log(astro.planets.venus.degree); // "19°08'41\""

// Human Design
const hd = calculateHumanDesign('1990-06-15', 14.5, -5);
console.log(hd.type.name);               // "Manifestor"
console.log(hd.authority.name);          // "Emotional Authority"
console.log(hd.profile.numbers);         // "2/5"
console.log(hd.channels);                // [{ gates: [12, 22], name: "..." }]

// Gene Keys (structural by default; pass { labels: true } for optional credited spectrum labels)
const gk = calculateGeneKeys(hd);
console.log(gk.activationSequence.lifeWork.keyLine);            // "12.2"
console.log(gk.activationSequence.lifeWork.programmingPartner); // 11
console.log(gk.activationSequence.lifeWork.codonRing.aminoAcid);// "Stop (terminator)"
console.log(gk.pathways.length, gk.spokes.length);              // 11, 3

// Optional credited Gene Keys labels (© Richard Rudd / Gene Keys Publishing Ltd — see NOTICE)
const gkLabeled = calculateGeneKeys(hd, { labels: true });
console.log(gkLabeled.activationSequence.lifeWork.gift);        // "Discrimination"
```

## API

### calculateAstrology(birthDate, birthHour, timezone, latitude?, longitude?, options?)

Returns Western natal chart data, including Whole Sign or Placidus house cusps and planet-in-house placements when location is provided.

| Parameter | Type | Description |
|-----------|------|-------------|
| birthDate | string | `YYYY-MM-DD` format |
| birthHour | number | Decimal hours (14.5 = 2:30 PM) |
| timezone | number | UTC offset (-5 for EST) |
| latitude | number | Optional. Required for accurate Rising sign & houses |
| longitude | number | Optional. Required for accurate Rising sign & houses |
| options | object | Optional `{ houseSystem: 'whole-sign' \| 'placidus' }` (defaults to `'whole-sign'`; polar latitudes fall back cleanly to `'whole-sign'` with `fallbackReason: 'polar-latitude'`, or `'no-convergence'` if the solver ever fails) |

**Returns:**

```javascript
{
  sun: { sign, degree, longitude },
  moon: { sign, degree, longitude },
  rising: { sign, degree, longitude, accurate },
  planets: {
    mercury: { sign, degree, longitude },
    venus: { sign, degree, longitude },
    mars: { sign, degree, longitude },
    jupiter: { sign, degree, longitude },
    saturn: { sign, degree, longitude },
    uranus: { sign, degree, longitude },
    neptune: { sign, degree, longitude },
    pluto: { sign, degree, longitude }
  },
  nodes: {
    north: { sign, degree, longitude },
    south: { sign, degree, longitude }
  },
  midheaven: { sign, degree, longitude },
  houses: {
    system: "whole-sign" | "placidus",
    ascendant: { longitude, sign, degree },
    midheaven: { longitude, sign, degree },
    descendant: { longitude, sign, degree },
    imumCoeli: { longitude, sign, degree },
    cusps: [{ house: 1, longitude, sign, degree }, /* ... 12 items */]
  },
  aspects: [
    { planet1, planet2, aspect, orb, applying }
  ],
  balance: {
    elements: { fire, earth, air, water },
    modalities: { cardinal, fixed, mutable },
    dominantElement,
    dominantModality
  }
}
```

### calculateHumanDesign(birthDate, birthHour, timezone, options?)

Returns Human Design chart data. `options.nodeType` selects `'true'` (default,
the dominant HD convention) or `'mean'` lunar nodes.

Every activation includes the full substructure — `gate`, `line`, `color`,
`tone`, `base`, and the raw `longitude` — so apps can build Variable/PHS
features or re-derive anything.

**Returns:**

```javascript
{
  type: { name, strategy, authority, notSelf, signature },
  authority: { name, description },
  profile: { numbers, name, theme },
  definition: "No Definition" | "Single Definition" | "Split Definition" | "Triple Split Definition" | "Quadruple Split Definition",
  incarnationCross: { name, gates, theme },
  centers: {
    defined: [{ name, theme, biological }],
    undefined: [{ name, theme, biological }],
    definedNames: ["Sacral", "Throat", ...],
    undefinedNames: ["Head", "Ajna", ...]
  },
  gates: {
    personality: { sun, earth, moon, northNode, southNode, mercury, venus, mars, jupiter, saturn, uranus, neptune, pluto },
    design: { sun, earth, moon, northNode, southNode, mercury, venus, mars, jupiter, saturn, uranus, neptune, pluto },
    all: [1, 2, 3, ...]
  },
  channels: [{ gates, name, centers, circuit, subcircuit }],
  circuitAnalysis: { individual, tribal, collective, integration, dominant },
  variable: {
    determination: { arrow, color, tone, name, description, cognition },
    environment:   { arrow, color, tone, name, description },
    motivation:    { arrow, color, tone, name, description },
    perspective:   { arrow, color, tone, name, description },
    notation: "RR LR"  // [Determination, Environment | Motivation, Perspective]
  },
  meta: { birthDate, birthHour, timezone, nodeType, ephemeris, designSolarArc },
  positions: {
    personality: { date, sun, earth, moon, ... },     // Raw planetary data at birth
    design: { date, dateTime, sun, earth, moon, ... } // Raw data at exactly 88° solar arc before
  }
}
```

### calculateGeneKeys(humanDesignData, options?)

Returns a structural Gene Keys profile across the three sequences (credited to Gene Keys® by Richard Rudd, https://genekeys.com).

By default (`{ labels: false }`), returns only structural data: key numbers, lines, wheel-opposite `programmingPartner`, biochemical amino-acid `codonRing` (`{ id, aminoAcid, gates }`), all 11 `pathways`, 3 dashed Pearl `spokes`, `spheres` map, `aliases: { core: 'vocation', brand: 'lifeWork' }`, and `url` links to `https://genekeys.com/gene-key-N/`.

Pass `{ labels: true }` to opt into Richard Rudd's 192 Shadow/Gift/Siddhi keywords and 21 Codon Ring names (excluded from MIT relicensing — see `NOTICE`).

**Returns:**

```javascript
{
  activationSequence: {
    lifeWork: { key, line, keyLine, sphere, programmingPartner, codonRing, url /* + shadow, gift, siddhi, spectrum when labels: true */ },
    evolution: { ... },
    radiance: { ... },
    purpose: { ... }
  },
  venusSequence: { attraction, iq, eq, sq },
  pearlSequence: { vocation, culture, pearl },
  core: { ... },       // Same key as vocation (Design Mars)
  brand: { ... },      // Same key as lifeWork (Personality Sun)
  spheres: { ... },    // All 13 sphere ids
  aliases: { core: "vocation", brand: "lifeWork" },
  pathways: [ /* 11 pathway objects with id, sequence, from, to, fromKey, toKey, style, via? */ ],
  spokes: [ /* 3 Pearl dashed spokes */ ],
  allKeys: [ /* 11 spheres */ ],
  meta: { frame, labels: false },
  summary: "Life's Work: 12.2, Evolution: ..."
}
```

### Timezone & geocoding (accurate birth data)

The largest real-world error source in birth charts is timezone handling —
historical DST, wartime time, half-hour zones. Never estimate offsets from
longitude. NatalEngine ships the accurate path:

```javascript
import { searchPlaces, resolveUtcOffset, formatUtcOffset } from 'natalengine';

const places = await searchPlaces('Denver');     // Open-Meteo geocoding, no key
// → [{ name, label, latitude, longitude, timezone: 'America/Denver', ... }]

const offset = resolveUtcOffset('1944-06-15', '12:00', 'Europe/London');
// → 2 (British Double Summer Time — full IANA history via the Intl API)

const hd = calculateHumanDesign('1944-06-15', 12, offset);
```

### Multi-System Woven Profile & Astrological Transits (1.7.0+)

```javascript
import {
  calculateFullProfile,
  calculateAstrology,
  calculateAstrologyTransits,
  calculateHouses,
  getHouseForLongitude
} from 'natalengine';

// Unified woven profile across Human Design, Gene Keys, Tropical, Sidereal, Astrocartography
const profile = calculateFullProfile('1961-08-04', 19.4, -10, 21.3069, -157.8583, {
  houseSystem: 'placidus'
});
console.log(profile.woven.summary);
console.log(profile.woven.planets.sun);

// Western astrological transits (Tropical + optional Lahiri Sidereal)
const natal = calculateAstrology('1961-08-04', 19.4, -10, 21.3069, -157.8583, { houseSystem: 'whole-sign' });
const transits = calculateAstrologyTransits(natal, '2026-08-04', 0, { includeSidereal: true });
console.log(transits.aspects[0]);
```

### Human Design extras

```javascript
import { calculateHDTransits, compareHumanDesign, analyzePenta } from 'natalengine';

const transits = calculateHDTransits(hd, '2026-06-04'); // transit overlay + channel completions
const connection = compareHumanDesign(hdA, hdB);        // electromagnetic/dominance/compromise/companionship
const team = analyzePenta([hdA, hdB, hdC], names);      // group/Penta analysis
```

## MCP Server (AI Integration)

NatalEngine includes an MCP server for Claude and other AI assistants.

### Usage with Claude Code

Add to your Claude Code settings (`~/.claude/settings.json`):

```json
{
  "mcpServers": {
    "natalengine": {
      "command": "npx",
      "args": ["natalengine-mcp"]
    }
  }
}
```

Then ask Claude:
> "Calculate my birth chart for June 15, 1990 at 2:30 PM in New York"

### Sidereal Frames, Timing Cycles & Cross-System Bonds (1.8.0+)

```javascript
import {
  calculateHumanDesign,
  calculateFullProfile,
  calculateTimingWindows,
  compareVedic
} from 'natalengine';

// Sidereal Human Design / Astrology (explicit ayanamsa required when frame === 'sidereal')
const sidHD = calculateHumanDesign('1985-06-15', 14.5, -6, {
  frame: 'sidereal',
  ayanamsa: 'true-sidereal-midpoint' // 'lahiri' | 'fagan-bradley' | 'true-sidereal-midpoint' | number | { valueAtEpochDeg, ratePerYearArcsec }
});
console.log(sidHD.meta.frame); // { zodiac: 'sidereal', ayanamsa: 'true-sidereal-midpoint', offsetDeg: 31.0784, ... }

// Timing Cycles Engine (transit arcs with retrograde multi-hits + Maha/Antar/Pratyantar Dasha + HD transits + convergence)
const timing = calculateTimingWindows('1990-06-15', 14.5, -5, 40.7128, -74.006, {
  targetDate: '2026-06-15',
  windowDaysBefore: 45, // 0 to 730
  windowDaysAfter: 90,  // 0 to 730
  orb: 2.0
});
console.log(timing.summary, timing.transitArcs[0], timing.dasha, timing.convergence);
```

The scan stops 365 days outside the window. An arc still in orb there is open-ended: `startDate` or `endDate` is `null`, `startOpen` or `endOpen` is `true`, and `durationDays` is `null`. `exactDates` and `orbDeg` then cover only the scanned part. If no exact hit was found in it, `peakDate` is `null`, `phase` is never `'peak'`, and `transitHouse` is the house on the target date (`null` if the arc is not active then).

### Available Tools

| Tool | Description |
|------|-------------|
| `calculate_full_profile` | Unified woven multi-system profile (`detail`: `'compact' \| 'standard' \| 'full'`, `frame`/`ayanamsa`, `gene_keys_labels` opt-in) |
| `get_timing_windows` | Multi-month transit arcs (entry/peak/retrograde/exit), Maha/Antar/Pratyantar Dasha, HD sky/electromagnetic transits, convergence (`detail` supported; `window_days_before`/`window_days_after` 0 to 730) |
| `compare_bonds` | Cross-system relationship bond comparison (HD composite + electromagnetic, GK programming partners & rings, Astrology synastry, Vedic Ashtakoota 36-pt; `detail` supported) |
| `calculate_natal_chart` | Complete profile (Astrology, Vedic, Human Design, Gene Keys) with `frame`/`ayanamsa` |
| `calculate_astrology` | Natal astrology chart (Tropical or Sidereal frame) with Whole Sign or Placidus houses |
| `calculate_astrology_transits` | Tropical (+ optional Sidereal) transit aspects, orbs, exactness, applying/separating, transit houses |
| `calculate_vedic` | Sidereal / Vedic (Jyotish) chart with Lahiri ayanamsa, Nakshatras, Vimshottari Dasha |
| `calculate_human_design` | Human Design chart (`frame`/`ayanamsa`) |
| `calculate_gene_keys` | Structural Gene Keys profile across the three sequences (`frame`/`ayanamsa`, `labels: false` default) |
| `calculate_astro_cartography` | Global MC/IC/ASC/DSC planetary lines (frame-independent) and their exact crossings (parans) |
| `get_location_astro_report` | Active astrocartography lines & parans for a specific place |
| `calculate_hd_transits` | Human Design gate/channel transit overlay |
| `analyze_team` | Human Design Penta / group analysis |
| `get_planetary_positions` | Raw planetary longitudes |

## Accuracy

- Planetary positions: VSOP87 via [astronomy-engine](https://github.com/cosinekitty/astronomy)
- Accuracy: ±1 arcminute
- Ascendant: Calculated from local sidereal time
- Human Design: 88° solar arc for design calculation

## What's Included

| System | Data |
|--------|------|
| **Astrology** | Sun, Moon, Rising, all planets, nodes, midheaven, aspects, elements, modalities |
| **Human Design** | Type, Strategy, Authority, Profile, Definition, Centers, Gates (13 planets × 2 with line/color/tone/base), Channels with circuitry, Incarnation Cross (192 named), Variable (4 arrows / PHS), Transits, Connection charts, Penta |
| **Gene Keys** | Three sequences (11 pathways, 3 Pearl spokes, wheel-derived programming partners, 21 amino-acid codon rings); optional credited spectrum labels via `{ labels: true }` |

## License & Notice

MIT for all code, astronomy, and structural math. Optional Gene Keys terminology (`src/data/gene-key-labels.js`) is credited to Richard Rudd / Gene Keys Publishing Ltd and excluded from MIT relicensing — see [NOTICE](./NOTICE). Bodygraph geometry comes from [hdkit](https://github.com/jdempcy/hdkit) (MIT, © 2023 Jonah Dempcy).
