# PROGRESS — natalengine 1.8.2 (T-1446)

- Done: exact line crossings, steep-curve sampling, regression tests, version 1.8.2, changelog.
- Next (coordinator): approve, then `npm pack` this branch and re-vendor into `natal`. Not pushed, merged or published.

# Earlier: 1.8.1 release prep (T-1434)

- Done: version 1.8.1 (package, lockfile, both MCP servers), changelog, equinox regression test.
- Next (coordinator): approve, then `npm pack` this branch and re-vendor the 1.8.1 tarball into `natal`. Not pushed, merged or published.

# Earlier: 1.8.0 review fixes (T-1198)

## Done
1. Applied verified prototype `pre-rewrite` (natal-180 + T-1182 math edge fixes) onto `pre-rewrite` with `git diff | git apply`.
2. **N1**: `calculateTimingWindows` rejects `windowDaysBefore`/`windowDaysAfter` outside 0–730 (`MAX_WINDOW_DAYS`) with a `RangeError`; both MCP schemas carry `minimum: 0, maximum: 730` and say so in the description.
3. **N2**: `extractFrameOptions` infers `frame: 'sidereal'` when `ayanamsa` is given without `frame`, matching `transitFrameOptions`. Schema descriptions updated.
4. Tests in `tests/review-fixes-t1198.test.js` (unit + stdio MCP for both servers); each goes red when its fix is reverted.
5. CHANGELOG and README note the cap and the inference.

## Open questions
- `tests/timing-180.test.js` "135-day window in < 150 ms" is load-sensitive: it fails on this box under load ~45 for both the prototype and this branch.
