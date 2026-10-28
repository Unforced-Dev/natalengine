# PROGRESS — natalengine accuracy (branch `accuracy`)

## Done
1. `tests/reference-charts.test.js` (pre-rewrite): red 101/104 before any fix.
2. Osculating true node + seconds kept (pre-rewrite). `tests/data/swiss-reference.json` from pyswisseph (throwaway venv /tmp/ne-swe).
3. Design solver `findSolarArcInstant` + `tests/accuracy-properties.test.js` (pre-rewrite). Property test red on pre-rewrite.
4. 1.6.1 + CHANGELOG (pre-rewrite).
5. OHD check in /home/uni/Code/wt/ohd-ne161 (throwaway): npm test 37/37; accuracy-check 104/104.
6. ACCURACY.md.

7. Code review (medium): fixes in pre-rewrite (host-TZ child-process test, arc guard, provenance notes).
8. Video: ~/.local/share/uni/videos/natalengine-accuracy.mp4 (63 s; script /tmp/ne-scripts/make_video.py).

## Next
- Maintainer: review branch, npm publish 1.6.1, bump natalengine in Open HD.

## Open questions
- About 4% of charts still have an arrow that differs from Swiss (node within 17″ of a tone edge). A fuller Moon theory would be needed.
