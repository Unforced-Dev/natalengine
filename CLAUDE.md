# CLAUDE.md - NatalEngine Project Guide

## Project Overview

NatalEngine is a birth chart calculation engine for Western Astrology, Vedic (Jyotish) Astrology, Human Design, Gene Keys, and Astro Cartography. It returns structured data for apps and AI integrations. It is a library: people who want a chart go to openbirthchart.com, and natalengine.com (`site/`) is its docs site.

## Key Commands

```bash
# Development
npm run dev          # Docs site dev server (usually localhost:5173)
npm run build        # Build the docs site to dist/
npm run preview      # Preview the built docs site

# Testing
npm test             # Library, MCP server and docs examples (node --test tests/*.test.js)

# MCP Server
npm run mcp          # Start MCP server directly
```

## Architecture

```
src/
├── index.js              # Main exports (calculateAstrology, calculateHouses, calculateVedic, calculateHumanDesign, calculateGeneKeys, calculateAstroCartography, calculateHDTransits, calculateAstrologyTransits, calculateFullProfile, analyzePenta)
├── geocode.js            # Place lookup for the MCP server (Nominatim, estimated offset)
├── timezone.js           # searchPlaces, resolveUtcOffset: the accurate path for apps
├── calculators/
│   ├── astrology.js      # Western natal chart calculations + Whole Sign / Placidus houses
│   ├── astrology-transits.js # Transit-to-natal aspects, orbs, applying, transit houses
│   ├── ayanamsa.js       # Ayanamsa registry (lahiri, fagan-bradley, true-sidereal-midpoint), toFrame, meta.frame
│   ├── timing.js         # calculateTimingWindows: transit arcs, Vimshottari periods, HD sky transits, convergence
│   ├── profile.js        # calculateFullProfile: woven cross-system profile
│   ├── vedic.js          # Vedic (Jyotish) astrology with Lahiri ayanamsa
│   ├── humandesign.js    # Human Design chart calculations
│   ├── astrocartography.js # Locational astrology / planetary lines on map
│   └── astronomy.js      # Planetary position calculations (VSOP87)
├── render/bodygraph-svg.js # Bodygraph and share cards as SVG strings, no DOM
├── storage/profiles.js   # Birth details in localStorage (browser only)
├── data/                 # Static data files
│   ├── gate-descriptions.js     # Descriptions for all 64 HD gates
│   ├── channel-descriptions.js  # Descriptions for all 36 HD channels
│   ├── bodygraph-svg-data.js    # Gate SVG paths + center shapes
│   └── incarnation-crosses.js   # 192 cross definitions
├── lib/                  # Utility functions
└── mcp/
    └── index.js          # MCP server for Claude/AI integration

site/                     # natalengine.com: index.html, docs.html, mcp.html, style.css (static, no JS)
```

## Core Calculators

### Astrology (`src/calculators/astrology.js`)
- Uses astronomy-engine for planetary positions (±1 arcminute accuracy)
- Calculates: Sun, Moon, Rising, all planets, nodes, midheaven, aspects
- Returns element/modality balance
- Houses (`options.houseSystem`: `'whole-sign'` default or `'placidus'`) when latitude/longitude given; Placidus falls back to Whole Sign above the polar circles
- Angles use true obliquity of date and apparent sidereal time; cusps match Swiss Ephemeris within 1″ (`tests/houses.test.js`)

### Vedic (`src/calculators/vedic.js`)
- Sidereal zodiac using Lahiri (Chitrapaksha) ayanamsa
- All 27 Nakshatras with padas and ruling lords
- Vimshottari Dasha system (120-year planetary periods)
- Whole sign houses (Rashi-based)
- Calculates: Rashis, Nakshatras, Dasha timeline

### Human Design (`src/calculators/humandesign.js`)
- Calculates both Personality (birth) and Design (88° before) positions
- Determines: Type, Strategy, Authority, Profile, Centers, Gates, Channels
- Gate calculation from planetary positions mapped to I Ching hexagrams
- **Circuit analysis**: All 36 channels tagged with circuit (Individual/Tribal/Collective/Integration)
- **Variable / Four Arrows**: Determination, Environment, Perspective, Motivation with Color and Tone
- **Open vs Undefined centers**: Distinguished by gate activation (undefined = has gates, open = no gates)
- **Not-Self themes**: Each center has not-self question, theme, and meaning for defined/undefined/open
- **Definition type**: Accurate graph-based connectivity analysis (Single/Split/Triple/Quadruple)

### HD Transits (`src/calculators/hd-transits.js`)
- Calculates current planetary gate activations overlaid on natal chart
- Finds hanging gate completions from transits (highest significance)
- Identifies temporarily defined centers
- Sun and Moon transit highlights

### Penta / Team Analysis (`src/calculators/penta.js`)
- Group dynamics for 2-9 people (optimal Penta: 3-5)
- Group type and career type from combined definition
- Role coverage analysis (9 center-based roles)
- Group electromagnetic connections between members
- Circuit balance and career type distribution
- Team composition recommendations

### Gene Keys (`src/calculators/genekeys.js`)
- Derives from Human Design gate data
- Three sequences: Activation, Venus, Pearl
- Each key has shadow, gift, and siddhi expressions

### Astro Cartography (`src/calculators/astrocartography.js`)
- Locational astrology showing where planets are angular globally
- Calculates MC/IC lines (meridians) and ASC/DSC lines (curves)
- Finds parans (line crossings) for powerful locations
- Location reports show active lines at any place on Earth
- Includes interpretations for each planet-angle combination

## Docs Site (`site/`)

Three static pages built by Vite and deployed to GitHub Pages on push to main. No chart-making UI here.

- `tests/docs.test.js` runs every `<pre><code class="js">` block on the pages and every `js` block in the README. The comment after a `console.log` (or the comment lines under it) must be exactly what it prints.
- Tables with `data-returns="fn"` list real return fields; the first column is checked against a real result.
- A new export must be mentioned in `docs.html`; a new MCP tool must be in the table in `mcp.html` and in the README.
- `vite.config.js` draws the home page bodygraph with the library at build time.

## MCP Server

The project includes an MCP server for AI integration:

```bash
claude mcp add natalengine -- npx -y -p natalengine natalengine-mcp
```

Tools: `calculate_natal_chart`, `calculate_astrology`, `calculate_vedic`, `calculate_human_design`, `calculate_gene_keys`, `get_planetary_positions`, `calculate_astro_cartography`, `get_location_astro_report`, `calculate_hd_transits`, `calculate_astrology_transits`, `calculate_full_profile`, `get_timing_windows`, `compare_bonds`, `analyze_team`, plus `compare_*` tools. `frame`/`ayanamsa` on chart tools; `detail: compact|standard|full` on profile, timing and bonds; Gene Keys labels off unless `labels: true`.

## Development Notes

- **Module type**: ESM (`"type": "module"`)
- **No external chart libraries**: SVG output is plain strings
- **astronomy-engine**: Core dependency for planetary calculations

## Common Tasks

### Updating Human Design data
- Gate/channel definitions in `src/data/`
- Type/authority mappings in `humandesign.js`
