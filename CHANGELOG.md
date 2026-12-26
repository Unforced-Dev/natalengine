# Changelog

## Unreleased

Docs and website only. The library and MCP server code are unchanged.

### Changed

- **natalengine.com is now a docs site** (`site/`): an overview, an API reference and MCP setup. To get a chart without code, use [openbirthchart.com](https://openbirthchart.com).
- **README and docs rewritten and checked.** `tests/docs.test.js` runs every example and compares its output, checks the return fields in each table's first column against a real result, and checks that every export and MCP tool is covered.
- **Corrected in the docs**:
  - `npx natalengine-mcp` only worked with the package already installed. The command is `npx -y -p natalengine natalengine-mcp`.
  - Claude Code reads MCP servers from `claude mcp add` or `.mcp.json`, not `~/.claude/settings.json`.
  - The New York example used UTC-5 for a June birth. It is UTC-4 (daylight saving).
  - The MCP page said no birth data leaves your machine. A `location` name is sent to OpenStreetMap's Nominatim.

### Removed

- The chart-making web page: `src/main.js`, `src/styles.css` and `src/components/`. They are not in the npm package. Charts saved in the old page stay in that browser's `localStorage` but no longer have a screen, and old chart links (`/?date=…`) open the docs home page.

## [1.8.3] - 2026-12-24

Six fixes from an independent review of 1.8.2.

### Fixed

- **Unknown ayanamsa ids**: inherited property names such as `'constructor'` passed the registry check and produced `NaN`. They now throw `RangeError` like any other unknown id.
- **Quadratic precession term**: `secondOrderArcsecPerCentury2` was divided by 100 twice. 3600″/cy² now gives 1° after a century, not 0.01°. Built-in Lahiri had the same slip: it moves by up to 1.1″ for births from 1900 to 2100 (under 0.1″ in 2026). A coefficient that is not a finite number now throws `RangeError`; this includes numeric strings, which used to be converted.
- **Open-ended transit arcs**: `calculateTimingWindows` reported its 365-day scan limit as a real entry or exit. See Changed.
- **One dasha calculation**: `calculateVimshottariDasha` rounded the birth balance to whole months in the computer's own time zone, so `calculateVedic` and `calculateTimingWindows` could name different Mahadashas. Both now use 365.25-day years from the birth instant in UT, with boundaries on whole milliseconds, so they switch at exactly the published date.
- **Gene Keys labels**: the string `"false"` turned labels on. Only `true` or `"true"` does now, in both MCP servers, `calculateGeneKeys`, `compareGeneKeys`, `calculateFullProfile` and `getCodonRing`. `compareGeneKeys` without a `labels` option applies the same rule to the profile's `meta.labels`.
- **docs.html**: shows the default Gene Keys output and the `labels` option. Quick-start and Vedic examples match what the engine returns.

### Changed

- `transitArcs[]` gains `startOpen` and `endOpen`. When one is `true`, that side's `startDate` or `endDate` is `null`, `durationDays` is `null`, and an arc with no entry has `open` in place of the date in its `id`. `exactDates` and `orbDeg` then cover only the scanned part. If no exact hit was found in it, `peakDate` is `null`, `phase` is never `'peak'`, and `transitHouse` is the house on the target date (`null` if the arc is not active then). Compact MCP output writes `open` in `span`.
- `calculateVedic().dasha`: period dates move by up to about 18 days (month rounding) plus the old time-zone error. `current` is `null` for a birth in the future, and stays right after the nine listed periods end. `getCurrentDasha` returns `null` outside the list it is given, not the last period.
- Birth and transit instants are rounded to a whole millisecond, so a `utc` string may read `10:00:00.000Z` where it read `09:59:59.999Z`, and `julianDay` may differ in its last digits.
- Truthy label values other than `true` and `"true"` (such as `1`) no longer turn labels on.

## [1.8.2] - 2026-12-21

Astrocartography lines and crossings (`src/calculators/astrocartography.js`) now come straight from the line equations.

### Fixed

- **Holes in steep rising and setting lines**: every ASC/DSC curve gets extra points by latitude wherever it is steep, so neighbouring points are at most 2° apart. Venus ASC for 1931-09-23 12:00 UTC-7 read 3,575 km from its own equator crossing; it is now on it.
- **Lost and mislabelled crossings**: `parans` are solved exactly instead of matched on a 2° longitude grid. Near-vertical lines no longer lose crossings (1933-03-21 06:00 UT: Mercury ASC × Uranus ASC at 66.5, 1.7), and crossings are no longer listed on the rising line where the planet is setting, or the reverse.

### Changed

- ASC/DSC `points` run west to east along the curve, so a curve that passes the date line starts mid-map, ends at 180 and resumes at -180. Steep curves have more points (up to about 160, was 91).
- NOTICE credits hdkit (MIT, © 2023 Jonah Dempcy) for the bodygraph geometry.
- `options.orb` only decides when two MC/IC meridians count as running together. Other crossings are exact.

## [1.8.1] - 2026-12-21

Astrocartography curve fixes and a new version number. A 1.8.0 build with the old curves is already vendored in an app, so this release gets its own version: provenance, cache keys and diagnostics can now tell old curves from fixed ones.

### Fixed

- **Rising and setting lines near the equinox points (`src/calculators/astrocartography.js`)**: when a body sits close to 0° or 180° its ASC/DSC curve runs almost along a meridian, and the 2° longitude scan lost most of it. These curves are now sampled by latitude. For a birth on 1943-09-23 at 12:00 UTC at 40, 90, the birth place itself now shows Mercury DSC (21 km), Neptune DSC (39 km) and Sun DSC (145 km); 1.8.0 drew no line within 300 km.
- **ASC/DSC no longer swap or mirror**: points where the body is setting are not drawn on the ASC line (or the reverse) at polar latitudes, and are no longer flipped into the wrong hemisphere. High-latitude stretches are restored.
- **Natal astrology**: aspect `applying` now comes from both bodies' real speeds (it compared longitudes before). Sun, Moon, planets and nodes gain `speedDegPerDay` and `retrograde`.
- **Edge cases**: Human Design Tone and Base use exact divisors; `getNakshatra` handles 360° and negative longitudes; the first Pratyantardasha of a Mahadasha names its previous lord.

### Changed

- **Timing window cap**: `calculateTimingWindows` accepts 0 to 730 days each way and throws `RangeError` beyond that, so one call cannot hang the MCP server.
- **MCP `ayanamsa` alone implies sidereal**: giving `ayanamsa` without `frame` now computes in the sidereal frame. The Vedic plate in `calculate_natal_chart` stays Lahiri.

The last two are also listed under 1.8.0 below, but the vendored 1.8.0 build does not have them.

## 1.8.0 — 2026-12-16

Sidereal HD/GK/Astrology frames, Gene Keys structural completeness & IP hygiene, deduplicated astrocartography crossings, strict UTC offset validation, Timing Cycles engine, and Agent-First MCP ergonomics.

### Added

- **Ayanamsa Registry & Zodiac `frame` Support (`src/calculators/ayanamsa.js`)**:
  - New module exporting `AYANAMSAS`, `VALID_AYANAMSA_IDS`, `ayanamsaOffset(ayanamsa, jdUt)`, `toFrame(tropicalLon, offsetDeg)`, `resolveFrame`, and `calculateLahiriAyanamsa` (re-exported by `vedic.js` for backward compatibility).
  - Built-in precessed ayanamsas: `lahiri` (`23.856944°` J2000 + `50.291″/yr` + `1.11161″/cy²`), `fagan-bradley` (`24.740300°` J2000 + `50.291″/yr`), and `true-sidereal-midpoint` (`31.2816°` J2000 + `50.291″/yr`, verified against Athen Chimenti's Mastering the Zodiac calculator). Also supports fixed numeric offsets and custom `{ valueAtEpochDeg, ratePerYearArcsec, epoch?: 'J2000' }` objects. Unknown ids throw `RangeError` listing valid ids.
  - Added `{ frame: 'tropical' | 'sidereal', ayanamsa }` across `calculateHumanDesign`, `calculateAstrology`, `calculateFullProfile`, `calculateTimingWindows`, `calculateHDTransits`, and MCP tools. `frame: 'sidereal'` requires an explicit `ayanamsa` (no silent default; throws `RangeError` if omitted).
  - In `calculateHumanDesign`, position objects are shifted once at the birth instant for both Personality and Design (keeping the Design instant at the tropical 88° solar arc) so gates, lines, and Variable (Color/Tone/Base) shift consistently; both `longitude` and `tropicalLongitude` are preserved.
  - Standardized `meta.frame` attached to every calculator result (`calculateAstroCartography` emits `{ zodiac: 'n/a', reason: 'angles are frame-independent' }`). `systems: ['sidereal']` in `calculateFullProfile` remains the Vedic plate (Lahiri by default), orthogonal to `frame`.
- **Gene Keys Structural Completeness (`src/calculators/humandesign.js`, `src/data/gene-key-labels.js`, `NOTICE`)**:
  - Added all 11 Golden Path pathways (`pathways` array with `id`, `sequence`, `from`, `to`, `fromKey`, `toKey`, `style`, optional `via`), 3 dashed Pearl spokes (`spokes`), `spheres` lookup map (all 13 sphere ids), and `aliases: { core: 'vocation', brand: 'lifeWork' }`.
  - Added `CODON_RINGS` (21 biochemical amino-acid groups covering all 64 gates once each, matching standard genetic-code codon counts) and `getCodonRing(gate, { labels })`, attached to every HD gate activation and Gene Keys sphere.
  - Added wheel-derived `PROGRAMMING_PARTNERS` and `getProgrammingPartner(gate)` (`gateAt(lon + 180°)`).
  - Added `NOTICE` carving out optional Richard Rudd / Gene Keys Publishing Ltd terminology from the MIT license grant.
- **Timing Cycles Engine (`src/calculators/timing.js`)**:
  - New export `calculateTimingWindows(birthDate, birthHour, timezone, lat, lon, options)` combining:
    - Multi-day/multi-month `transitArcs` with sub-hour refined `startDate`, `exactDates` (handling 1-hit and 3-hit retrograde passes), `peakDate`, `endDate`, `phase`, `activeOnTarget`, `currentOrbDeg`, `durationDays`, and `significance`.
    - Active Vimshottari `dasha` (Mahadasha, Antardasha, Pratyantardasha + transitions inside the window via new `calculateVimshottariSubPeriods` in `vedic.js`).
    - Human Design `hdTransits` (sky gates, electromagnetic channel completions bridging natal hanging gates, temporarily defined centers).
    - Structured cross-system `convergence` summary (zero horoscope prose).
- **Vedic Ashtakoota Compatibility (`src/calculators/compatibility/vedic.js`)**:
  - New export `compareVedic(vedicA, vedicB)` computing the classical 8 Kutas (36-point Gun Milan) from Moon Rashi and Nakshatra.
- **Agent-First MCP Ergonomics (`src/mcp/index.js`, `mcp-server/src/index.js`, `src/mcp/formatters.js`)**:
  - Added `get_timing_windows` and `compare_bonds` (uniting HD composite + electromagnetic channels, Gene Keys programming partners & shared codon rings, Astrology synastry, and Vedic Ashtakoota).
  - Added `detail: 'compact' | 'standard' | 'full'` to `calculate_full_profile`, `get_timing_windows`, and `compare_bonds` (`compact` stays < 4 KB JSON for LLM context windows).
  - Added `frame` and `ayanamsa` parameters across chart tools.
  - New subpath exports: `./ayanamsa`, `./timing`, `./gene-key-labels`.

### Fixed & Changed (Breaking / IP Hygiene Notes)

- **Transits follow the natal chart's frame.** `calculateAstrologyTransits` and `calculateHDTransits` take the frame from `natalChart.meta.frame` (built-in id, numeric or custom object). An explicit `frame`/`ayanamsa` that differs from the natal chart now throws `RangeError` instead of comparing points in two zodiacs. `applying` uses tropical speed, so it is right for retrograde bodies in a sidereal run.
- **`calculateTransitGates(date: Date, timezone)`** treats a `Date` as an absolute instant; `timezone` applies only to date strings (it was applied twice before).
- **Ashtakoota Gana**: Deva + Rakshasa scores 1, Manushya + Rakshasa 0 (they were swapped). Result carries `method` naming the symmetric variant.
- **Timing window cap**: `windowDaysBefore` and `windowDaysAfter` in `calculateTimingWindows` (MCP `window_days_before`/`window_days_after`) must be 0 to 730 days (`MAX_WINDOW_DAYS`); larger values throw `RangeError` instead of hanging the MCP server.
- **MCP `ayanamsa` alone implies sidereal**: a tool call with `ayanamsa` and no `frame` now computes in the sidereal frame (it was silently tropical), matching `transitFrameOptions` in the library. The Vedic plate in `calculate_natal_chart` stays Lahiri, as before.
- **Timing arcs**: Moon and other fast bodies that jump across the orb between samples get their real entry/exit times; `transitHouse` is the house at `peakDate`.

- **Gene Keys IP Hygiene (`genekeys.com` Terms §22 compliance)**:
  - Removed the 64 AI-generated Gene Keys prose paragraphs from `src/data/gene-key-descriptions.js` (now exports neutral structural metadata: `key`, `hexagram`, `programmingPartner`, `codonRingId`, `aminoAcid`, `url`).
  - Moved Rudd's 192 Shadow/Gift/Siddhi keywords and 21 Codon Ring names into `src/data/gene-key-labels.js` behind an explicit opt-in `{ labels: true }` option on `calculateGeneKeys` (`{ geneKeysLabels: true }` on `calculateFullProfile`). Defaults to `labels: false` in both the JS API and all MCP tools so AI/MCP outputs never emit Gene Keys vocabulary unless explicitly opted in.
  - Replaced the legacy 3-string `pathways` object in `calculateGeneKeys` with the complete 11-item `pathways` array + 3-item `spokes` array.
- **Gene Keys Programming Partners bug (`src/calculators/compatibility/genekeys.js`)**:
  - Replaced the hand-coded table that was wrong on 17 of 64 keys (e.g., `3↔60` instead of `3↔50`) with the wheel-derived `PROGRAMMING_PARTNERS` involution; also fixed `findSharedKeys` copying `lifeWork`'s triad onto every shared key and added `sharedCodonRings`.
- **Astrocartography duplicate crossings/parans (`src/calculators/astrocartography.js`)**:
  - Deduplicated meridian-curve and curve-curve crossings using wrapped longitude matching and sign-change interpolation so the same planet+angle pair never emits duplicate crossing records.
- **Strict UTC offset validation (`src/calculators/utils.js`, `astronomy.js`, `astrology-transits.js`, MCP)**:
  - Rejected UTC offsets outside `[-12, +14]` hours (e.g. `+14.5`, `-13`) with `RangeError` across all calculators and ISO transit timestamps.

## 1.7.0 — 2026-12-06

Multi-system expansion: astrological house systems, planetary transits, woven cross-system profile helper, MCP sync, and fixes/verifications for open issues #1, #15, and #16.

### Added

- **House systems in Western Astrology (`src/calculators/astrology.js`)**:
  - `calculateAstrology` accepts optional 6th argument `options = { houseSystem: 'whole-sign' | 'placidus' }` (defaults to `'whole-sign'`).
  - Returns `houses: { system, ascendant, midheaven, descendant, imumCoeli, cusps }` when birth latitude and longitude are provided, and attaches `house` (1–12) to `sun`, `moon`, each planet in `planets`, and `nodes.north` / `nodes.south`.
  - Placidus falls back cleanly to Whole Sign with `fallbackReason: 'polar-latitude'` at polar latitudes (`|latitude| >= 66.56°`) rather than producing `NaN` (`'no-convergence'` if the solver fails below the polar circle).
  - Placidus cusps match Swiss Ephemeris within 1″ on 300 charts (1900–2050, ±66°); see `ACCURACY.md`.
  - New exports: `calculateHouses(jd, latitude, longitude, system)` and `getHouseForLongitude(longitude, cusps)`.
- **Astrological Transits (`src/calculators/astrology-transits.js`)**:
  - New export `calculateAstrologyTransits(natalAstrologyChart, transitDate, timezone, options)`: computes Tropical planetary positions (plus optional Lahiri Sidereal longitude/Rashi/Nakshatra), retrograde status, all major transit-to-natal aspects (`conjunction`, `opposition`, `trine`, `square`, `sextile`) with exact `orb`, `exactness` (0–1), `applying` boolean (whether the orb is shrinking now, from the body's signed speed, so retrograde and fast bodies near exact are right), and `transitHouse` when natal houses exist.
- **Woven Cross-System Profile (`src/calculators/profile.js`)**:
  - New export `calculateFullProfile(birthDate, birthHour, timezone, latitude, longitude, options)`: computes requested systems (`human_design`, `gene_keys`, `tropical`, `sidereal`, `astrocartography`) once cleanly and builds a `woven` cross-reference (`woven.summary` and `woven.planets` joining Tropical, Sidereal, Human Design, and Gene Keys across Sun, Earth, Moon, the planets and both nodes). `options.systems` must be a non-empty list of known names.
- **Astrocartography zodiac-invariance metadata (`src/calculators/astrocartography.js`)**:
  - Documented in JSDoc and added `referenceFrame: { zodiacInvariant: true, explanation }` noting that MC/IC/ASC/DSC lines are physical horizon/meridian curves invariant to Tropical vs Sidereal labels.
- **MCP servers (`src/mcp/index.js` & `mcp-server/src/index.js`)**:
  - Added optional `house_system` parameter to `calculate_astrology`, `calculate_natal_chart`, and `calculate_starchart`.
  - Added `calculate_astrology_transits` (with optional `transit_timezone`) and `calculate_full_profile` tools without breaking existing tool names.
  - Added `definition` to `calculate_natal_chart` / `calculate_starchart` Human Design outputs.
- **Subpath exports**: `./astrology-transits`, `./profile`, `./vedic`, `./astrocartography`, plus `determineDefinitionType` export from `src/index.js`.

### Fixed & Verified

- **BodyGraph SVG Channel 10–34 disconnect (Issue #15)**: Added `INTEGRATION_BRIDGE_PATHS` (upper/lower halves + 10/34 mitered elbows) in `src/data/bodygraph-svg-data.js` and rendered it in `src/render/bodygraph-svg.js` and `src/components/bodygraph.js` so all four cross-junction Integration channels (`10-34`, `10-57`, `20-34`, `20-57`) connect visually across the shared bridge while keeping hanging gates and same-junction channels (`10-20`, `34-57`) clean.
- **Human Design Definition audit (Issue #1)**: Audited `determineDefinitionType` BFS connected-components graph logic across all 5 definition types and Integration edge cases; verified 100% accuracy across synthetic graphs and real birth charts (the old channel-count heuristic was already replaced in 1.2.0). Added explicit regression tests covering No Definition, Single, Split, Triple Split, Quadruple Split, visual crossings, and Integration channels.
- **True Lunar Node precision verification (Issue #16)**: Verified the 1.6.1 osculating true node (`trueNodeLongitude`) directly against Swiss Ephemeris 2.10.03 `SE_TRUE_NODE` over 2,000 instants (1900–2050): median **3.77″**, mean **4.28″**, RMS **5.27″**, p99 **13.14″**, max **16.79″** (`0.0047°`). Added explicit regression test and documented evidence in `ACCURACY.md`.
- **Chart angles use the true obliquity of date and apparent sidereal time** (was a fixed J2000 obliquity and mean sidereal time). Ascendant, MC and house cusps now match Swiss Ephemeris within 1″; before, old high-latitude charts were off by up to 6.8′. Astrocartography lines use the same frame (`birthInfo` gains `gast` and `obliquity`). New export `obliquityOfDate(jd)` from `astronomy.js`.
- `calculateAstrologyTransits` reads a `YYYY-MM-DDTHH:MM` date without an offset as local time at `timezone` (it used the host's zone) and rejects malformed or impossible dates with a `RangeError` (it rolled `2026-02-31` over to March).
- Guarded `latitude != null && longitude != null` in `calculatePositionsAtUtc` so `undefined` coordinates never compute `NaN` angles.

## 1.6.1 — 2026-10-28

Accuracy release. Checked against four official Jovian Archive charts (104
activations) and 1,000 Swiss Ephemeris reference births; see `ACCURACY.md`.

### Fixed

- **Design instant**: solved for exactly 88° of solar arc (residual under
  0.001″) in UT milliseconds. The old search stopped at 0.001°, a fallback
  could overwrite the converged hour, and it used host-local dates; it was up
  to 0.26° (about 6 hours) off and changed with the host time zone. Design
  lines (mostly the Moon, sometimes the Sun line and so the profile) were
  wrong in about 8% of charts.
- **True node**: now the osculating node of the Moon's orbit, the Swiss
  Ephemeris definition (within 17″ of Swiss, 1900–2050). The old 5-term
  Meeus correction was up to 17′ off (one tone is 1.56′), so Variable arrows
  and some node lines were wrong. Every calculator that reports the node
  (Western, Vedic Rahu/Ketu, HD transits, astro cartography, MCP) gets the
  new value; all already defaulted to the true node.
- **Seconds dropped**: `calculateBirthPositions` truncated fractional minutes,
  up to 59 s (half an arcminute of Moon).
- `positions.design.dateTime` could show the wrong day when rounding 23:59.7
  up to midnight.

### Added

- `positions.personality.utc` / `positions.design.utc` (ISO instants).
- `calculatePositionsAtUtc`, `findSolarArcInstant`, `localToUtcMs`,
  `trueNodeLongitude`, `meanNodeLongitude`, `sunLongitudeAtUtc` exports in
  `natalengine/astronomy`.
- Reference regression tests: `tests/reference-charts.test.js` (Jovian, 104/104)
  and `tests/accuracy-properties.test.js` (Swiss Ephemeris, 1,000 births).

### Performance

- About 4× faster per Human Design chart (1.34 → 0.31 ms), because the solver
  only computes the Sun while it searches.

## 1.2.0 — 2026-06-04

Accuracy release. The Human Design calculator was audited against five
fully-documented reference charts (Ra Uru Hu, Albert Einstein, Marilyn
Monroe, Madonna, Amy Winehouse) — **all five pass on every element**: type,
profile, authority, definition, incarnation cross gates, channels, centers.
The gate wheel was verified exact (Δ = 0.000000°) against the canonical Rave
Mandala for all 64 gates.

### Fixed

- **Variable (Four Arrows) — two bugs**:
  - Arrow direction now derives from **Tone** (1-3 left / 4-6 right), not
    Color, per the canonical PHS spec.
  - Motivation now reads from the **Personality Sun** and Perspective/View
    from the **Personality Nodes** (these two inputs were swapped).
- **Six incarnation cross names** corrected (gate names had been used as
  cross names): Juxtaposition 14 → *Empowering*, 19 → *Need*, 33 →
  *Retreat*, 59 → *Strategy*; Left Angle 25/46 → *Healing*.
- **Cross `fullName`** now uses the canonical format with gates quartet:
  `Right Angle Cross of the Sphinx (1/2 | 7/13)`.
- **Channel subcircuits**: 12-22 Openness → Individual *Knowing*;
  19-49 Synthesis → Tribal *Ego*.
- `positions.personality.earth` / `positions.design.earth` were `undefined`;
  Earth (Sun + 180°) is now included in all position outputs.
- Stale comments claiming "Meeus algorithms" / "mean node" — calculations
  use astronomy-engine (VSOP87) with a true-node default.

### Added

- **Full substructure on every activation**: each planet now carries
  `color`, `tone`, `base` (the 6/6/6/5 subdivision) and raw `longitude`,
  plus new `longitudeToBase()` export.
- **`options.nodeType`** on `calculateHumanDesign` / `calculateBirthPositions`:
  `'true'` (default) or `'mean'` lunar nodes, for QA against charts produced
  with either convention.
- **Timezone module** (`searchPlaces`, `resolveUtcOffset`, `formatUtcOffset`):
  Open-Meteo geocoding (returns IANA zone, no key needed) + historical UTC
  offset resolution via the Intl API — handles wartime DST, half-hour zones,
  pre-1970 oddities. This replaces longitude-based offset estimation as the
  recommended path for birth-data entry.
- **`meta` reproducibility block** on chart output: birth inputs, node type,
  ephemeris, design solar arc.
- **`positions.design.dateTime`** — the exact solved 88°-solar-arc moment
  including time of day.
- Profile storage now preserves `location.iana` (IANA zone name).
- 15 new regression tests covering all of the above (200 total).

### Changed

- npm package no longer ships the demo app (`src/main.js`, `src/styles.css`).

## 1.1.2 and earlier

- 1.1.x: Vedic (Jyotish) astrology system, Western/Sanskrit name toggle.
- 1.0.x: Western astrology, Human Design, Gene Keys, compatibility,
  MCP server, accuracy test suite, true-node fix, exact 88° solar-arc
  design calculation.
