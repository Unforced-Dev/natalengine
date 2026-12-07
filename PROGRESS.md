# PROGRESS — natalengine 1.7.0 (T-596)

## Done
1. **Issue #15 (BodyGraph SVG Channel 10–34 disconnect)**: Added `INTEGRATION_BRIDGE_PATHS` (upper/lower halves + mitered elbows) to `src/data/bodygraph-svg-data.js` and rendered it in `src/render/bodygraph-svg.js` and `src/components/bodygraph.js`. Red-to-green geometric connectivity tests added in `tests/render.test.js` covering 10-34, 10-57, 20-34, 20-57, and inactive bridge cases.
2. **Issue #1 (Human Design Definition audit)**: Audited `determineDefinitionType` (BFS connected components over defined centers). Verified 0 channel-center mismatches across all 36 channels, exported `determineDefinitionType`, and added comprehensive tests in `tests/hd-features.test.js` covering No Definition, Single, Split, Triple Split, Quadruple Split, visual crossings, and Integration channels (synthetic + real birth charts).
3. **Issue #16 (True Lunar Node precision)**: Verified `trueNodeLongitude` directly against Swiss Ephemeris 2.10.03 `SE_TRUE_NODE` across 2,000 instants (1900–2050): median 3.77″, mean 4.28″, RMS 5.27″, p99 13.14″, max 16.79″. Added explicit precision regression test in `tests/accuracy-properties.test.js` and documented evidence in `ACCURACY.md`.
4. **House Systems (`src/calculators/astrology.js`)**: Implemented `calculateHouses(jd, latitude, longitude, system)` (Whole Sign + Placidus with polar-latitude fallback `fallbackReason: 'polar-latitude'`), `getHouseForLongitude(longitude, cusps)`, optional 6th `options = { houseSystem }` arg on `calculateAstrology`, and `house` (1–12) on Sun, Moon, planets, and nodes. Verified in `tests/houses.test.js`.
5. **Astrological Transits (`src/calculators/astrology-transits.js`)**: Implemented `calculateAstrologyTransits(natalAstrologyChart, transitDate, timezone, options)` with Tropical + optional Lahiri Sidereal positions, retrograde flag, major aspects (`conjunction`, `opposition`, `trine`, `square`, `sextile`), exact `orb`, `exactness` (0–1), `+1h` `applying` check, and `transitHouse`. Verified in `tests/astrology-transits.test.js`.
6. **Woven Profile & Astrocartography invariance (`src/calculators/profile.js`, `src/calculators/astrocartography.js`)**: Implemented `calculateFullProfile` with `woven.summary` and `woven.planets` joining Tropical, Sidereal, Human Design, and Gene Keys across all 12 planets, plus zodiac-invariance JSDoc and `referenceFrame` metadata in `astrocartography.js`. Verified in `tests/profile.test.js`.
7. **MCP servers & Version/Docs**: Synced `src/mcp/index.js` and `mcp-server/src/index.js` with `house_system`, `calculate_astrology_transits`, and `calculate_full_profile` (end-to-end stdio tests in `tests/mcp.test.js`). Bumped `package.json` and `package-lock.json` to `1.7.0`, updated `CHANGELOG.md`, `ACCURACY.md`, and `README.md`.

## Next
- Reviewer checks uncommitted working tree changes.
- Coordinator creates/commits on `multi-system-170`, reviews/publishes `natalengine@1.7.0`, comments/closes GitHub issues #1, #15, and #16, and adopts 1.7.0 in `open-human-design`.

## Open questions
- None.
