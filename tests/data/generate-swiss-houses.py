"""Generate tests/data/swiss-houses.json (Swiss Ephemeris Placidus cusps for random charts).

Not run by the test suite. House cusps need no ephemeris files:
  uv venv /tmp/swe && uv pip install -p /tmp/swe/bin/python pyswisseph
  /tmp/swe/bin/python -I tests/data/generate-swiss-houses.py tests/data/swiss-houses.json
"""
import json, random, sys
import swisseph as swe

random.seed(596)
rows = []
for _ in range(300):
    jd = 2415020.5 + random.random() * (2469807.5 - 2415020.5)  # 1900-2050, UT
    lat = round(random.uniform(-66, 66), 4)
    lon = round(random.uniform(-180, 180), 4)
    cusps, ascmc = swe.houses(jd, lat, lon, b'P')
    rows.append({'jd': jd, 'lat': lat, 'lon': lon, 'cusps': [round(c, 6) for c in cusps]})

json.dump({'source': f'Swiss Ephemeris {swe.version} swe.houses(jd_ut, lat, lon, "P")', 'charts': rows},
          open(sys.argv[1], 'w'), indent=0)
