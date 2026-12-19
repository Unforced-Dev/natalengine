# Walkthrough: natalengine 1.8.0

Run: `npm test` (397 tests), then `npm run mcp` and call the tools from any MCP client. Test birth: 1985-06-15
14:30, UTC−6, Denver (39.74, −104.99). Nothing here is a screen change, so there are no screenshots; show the JSON.

1. **True Sidereal.** `calculateHumanDesign('1985-06-15', 14.5, -6, { frame: 'sidereal', ayanamsa: 'true-sidereal-midpoint' }).meta.frame`.
   "Sidereal Human Design, with the ayanamsa named. The offset is 31.0784°, the same as Chimenti's own calculator.
   Profile 6/2, cross of Dedication. Leave out the ayanamsa and it refuses rather than guess."
2. **Gene Keys, clean by default.** MCP `calculate_gene_keys`. "Keys, lines, programming partners from the wheel, the
   21 amino-acid rings and all 11 pathways. No Shadow, Gift or Siddhi words unless you pass `labels: true`; NOTICE credits them."
3. **Timing.** MCP `get_timing_windows` with `target_date: '2026-12-16'`, `detail: 'compact'`. "Each transit arc has
   its entry, exact dates (three for a retrograde pass), exit and phase. Beside it the running Vimshottari periods and
   today's HD transit channels. Under 3 KB, and it runs in under 100 ms."
4. **Bonds.** MCP `compare_bonds` with two people, `detail: 'compact'`. "One answer across the four systems: HD
   channels, Gene Keys partners and rings, synastry aspects, and the 36-point Ashtakoota score."
