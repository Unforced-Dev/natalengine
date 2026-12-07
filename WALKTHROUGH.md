# Walkthrough: natalengine 1.7.0

Run: `npm test` (354 tests), then `npm run mcp` and call the two new tools from any MCP client.

1. **Channel 10-34 now connects (issue #15).** Show `walkthrough/01-bodygraph-10-34.png`: left is 1.6.1, right is
   this branch. "On main, channel 10-34 stopped halfway. The missing middle stretch is drawn now, split into the
   Personality and Design colours."
2. **Houses.** `calculateAstrology('1961-08-04', 19.4, -10, 21.3069, -157.8583, { houseSystem: 'placidus' }).houses`.
   "Whole Sign or Placidus. The cusps match Swiss Ephemeris to within a second of arc on 300 test charts."
3. **Transits.** MCP `calculate_astrology_transits` with a birth and `transit_date: '2026-07-01'`. "Each aspect has its
   orb, whether it's applying, and which natal house the transiting planet is in."
4. **Woven profile.** MCP `calculate_full_profile`, look at `woven.planets.earth`. "One row per planet: tropical sign
   and house, sidereal nakshatra, HD gate and line, Gene Key. Here Earth is 19.6, the other half of the 33/19 Sun-Earth pair."
