# natalengine

Birth charts for JavaScript. Give it a birth date, time and place; it returns Western and Vedic astrology, Human Design, Gene Keys and astrocartography as plain objects. It calculates on your machine, in Node or the browser. An MCP server for AI assistants is included.

**Want your chart?** [openbirthchart.com](https://openbirthchart.com) makes it for you, no code needed.

**Docs:** [natalengine.com](https://natalengine.com) · [API reference](https://natalengine.com/docs.html) · [MCP server](https://natalengine.com/mcp.html)

## Install

```bash
npm install natalengine
```

ES modules only. Node 20 or later, or a browser bundler.

## Quick start

Someone born in New York on June 15, 1990 at 2:30 in the afternoon, when the clocks were on UTC-4:

```js
import {
  calculateAstrology,
  calculateVedic,
  calculateHumanDesign,
  calculateGeneKeys
} from 'natalengine';

// date, decimal hour, UTC offset, latitude, longitude
const birth = ['1990-06-15', 14.5, -4, 40.7128, -74.0060];

const astro = calculateAstrology(...birth);
console.log(astro.bigThree);
// ♊ Gemini Sun, ♓ Pisces Moon, ♎ Libra Rising

const vedic = calculateVedic(...birth);
console.log(vedic.moonSign.summary);
// Moon in Kumbha (Aquarius), Purva Bhadrapada Nakshatra

const hd = calculateHumanDesign('1990-06-15', 14.5, -4);
console.log(hd.type.name, hd.profile.numbers); // Manifestor 2/5

const gk = calculateGeneKeys(hd);
console.log(gk.activationSequence.lifeWork.keyLine); // 12.2
```

### Get the UTC offset right

A wrong offset is the most common cause of a wrong chart. Use the one in force at the birth, daylight saving included. Look it up from the place's time zone; don't work it out from longitude.

```js
import { searchPlaces, resolveUtcOffset } from 'natalengine';

const [place] = await searchPlaces('Denver'); // Open-Meteo, no key
console.log(place.latitude, place.longitude, place.timezone);
// 39.73915 -104.9847 America/Denver
console.log(resolveUtcOffset('1990-06-15', '14:30', place.timezone)); // -6
```

Offsets outside -12 to +14 throw `RangeError`. Dates, hours and coordinates are not checked, and a bad one can quietly return the wrong chart, so check user input first.

## What it calculates

| System | Functions | What you get |
|---|---|---|
| Western astrology | `calculateAstrology`, `calculateHouses` | Signs, degrees, Whole Sign or Placidus houses, aspects, element and modality balance |
| Vedic (Jyotish) | `calculateVedic` | Rashis, nakshatras and padas, whole-sign houses, Vimshottari dasha, Lahiri ayanamsa |
| Human Design | `calculateHumanDesign` | Type, strategy, authority, profile, centers, gates down to base, channels, variable, incarnation cross |
| Gene Keys | `calculateGeneKeys` | Activation, Venus and Pearl sequences: keys, lines, pathways, codon rings |
| Astrocartography | `calculateAstroCartography`, `getLocationReport` | Planet lines around the world, where they cross, and which are near a place |
| All of them | `calculateFullProfile` | Every system in one call, with each planet read across them |
| Transits and timing | `calculateAstrologyTransits`, `calculateHDTransits`, `calculateTimingWindows` | Transits to a birth chart, and windows with entry, exact and exit dates |
| Two people or a team | `compareAstrology`, `compareVedic`, `compareHumanDesign`, `compareGeneKeys`, `compareCharts`, `analyzePenta` | Synastry, Ashtakoota, connection charts, Penta |
| Drawing | `renderBodygraphSVG`, `renderChartCardSVG`, `renderStoryCardSVG` | SVG strings, no DOM needed |

Astrology and Human Design are tropical by default. For a sidereal zodiac pass `{ frame: 'sidereal', ayanamsa: 'lahiri' }` (or `'fagan-bradley'`, `'true-sidereal-midpoint'`, or your own).

Arguments, options and return fields are in the [API reference](https://natalengine.com/docs.html) (source: [`site/docs.html`](./site/docs.html)).

## MCP server

In Claude Code:

```bash
claude mcp add natalengine -- npx -y -p natalengine natalengine-mcp
```

For Claude Desktop, a project's `.mcp.json`, and most other MCP clients:

```json
{
  "mcpServers": {
    "natalengine": {
      "command": "npx",
      "args": ["-y", "-p", "natalengine", "natalengine-mcp"]
    }
  }
}
```

Then ask: "Calculate a birth chart for June 15, 1990 at 2:30 pm in New York, UTC-4."

Always give the UTC offset (`timezone`). Without it the server estimates one that ignores daylight saving, or assumes UTC. A `location` name is sent to OpenStreetMap's Nominatim to find coordinates; everything else is calculated locally.

### Tools

| Tool | What it does |
|---|---|
| `calculate_natal_chart` | Western, Vedic, Human Design and Gene Keys charts together |
| `calculate_full_profile` | The same plus astrocartography, with each planet read across all systems |
| `calculate_astrology` | Western chart with houses and aspects |
| `calculate_vedic` | Vedic chart with nakshatras and Vimshottari dasha |
| `calculate_human_design` | Type, authority, profile, centers, gates, channels and variable |
| `calculate_gene_keys` | Activation, Venus and Pearl sequences |
| `calculate_astro_cartography` | Planet lines around the world and where they cross |
| `get_location_astro_report` | Lines near one place |
| `calculate_astrology_transits` | Transits to a birth chart on a date |
| `calculate_hd_transits` | Gates and channels a date adds to a Human Design chart |
| `get_timing_windows` | Transit windows, dasha periods and Human Design transits around a date |
| `compare_bonds` | Two people across all four chart systems |
| `compare_charts` | Two people across astrology, Human Design and Gene Keys |
| `compare_astrology` | Synastry between two charts |
| `compare_human_design` | Human Design connection chart |
| `compare_gene_keys` | Shared keys and programming partners |
| `analyze_team` | Human Design for a group of 2 to 9 |
| `get_planetary_positions` | Raw longitudes |

`detail: 'compact'` keeps the output of `calculate_full_profile`, `get_timing_windows` and `compare_bonds` small.

## Accuracy

- Planets: [astronomy-engine](https://github.com/cosinekitty/astronomy) (VSOP87), about 1 arcminute.
- House cusps: within 1 arcsecond of Swiss Ephemeris on 300 charts, 1900 to 2050.
- True lunar node: within 17 arcseconds of Swiss Ephemeris at 2,000 moments, 1900 to 2050.
- Human Design: all 104 published activations match for four reference charts.

Methods and known limits: [ACCURACY.md](./ACCURACY.md).

## Development

```bash
npm test          # library, MCP server, and every example in the docs
npm run dev       # docs site (site/)
npm run build     # docs site to dist/
```

Changes are in the [changelog](./CHANGELOG.md).

## License

[MIT](./LICENSE) for the code, astronomy and structural math. The optional Gene Keys words (`src/data/gene-key-labels.js`, off unless you pass `{ labels: true }`) belong to Richard Rudd / Gene Keys Publishing Ltd and are not covered; see [NOTICE](./NOTICE). Bodygraph geometry comes from [hdkit](https://github.com/jdempcy/hdkit) (MIT, © 2023 Jonah Dempcy).
