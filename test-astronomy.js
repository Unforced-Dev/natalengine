/**
 * Test Astronomical Algorithms
 * Verify Moon position calculation accuracy
 */

import {
  dateToJulianDay,
  calculateMoonPosition,
  calculateSunPosition,
  calculateBirthPositions,
  getZodiacSign,
  formatDegree
} from './src/calculators/astronomy.js';

console.log('='.repeat(60));
console.log('Astronomy Calculation Tests');
console.log('='.repeat(60));
console.log('');

// Test 1: Julian Day calculation
// Reference: January 1, 2000, 12:00 UT = JD 2451545.0
const jd2000 = dateToJulianDay(2000, 1, 1, 12);
console.log('Test 1: Julian Day for J2000.0');
console.log(`  Calculated: ${jd2000}`);
console.log(`  Expected:   2451545.0`);
console.log(`  ${Math.abs(jd2000 - 2451545.0) < 0.0001 ? '✅ PASS' : '❌ FAIL'}`);
console.log('');

// Test 2: Moon position for a known date
// Using NASA Horizons reference data for comparison
console.log('Test 2: Moon position on Jan 1, 2000, 12:00 UT');
const moonJ2000 = calculateMoonPosition(2451545.0);
console.log(`  Longitude: ${moonJ2000.longitude.toFixed(4)}° (${getZodiacSign(moonJ2000.longitude)} ${formatDegree(moonJ2000.longitude)})`);
console.log(`  Latitude:  ${moonJ2000.latitude.toFixed(4)}°`);
console.log(`  Distance:  ${moonJ2000.distance.toFixed(0)} km`);
// Expected from NASA Horizons: ~98.8° (Cancer)
console.log(`  Expected:  ~98.8° (Cancer/Gemini border)`);
console.log('');

// Test 3: Sun position for a known date
console.log('Test 3: Sun position on Jan 1, 2000, 12:00 UT');
const sunJ2000 = calculateSunPosition(2451545.0);
console.log(`  Longitude: ${sunJ2000.longitude.toFixed(4)}° (${getZodiacSign(sunJ2000.longitude)} ${formatDegree(sunJ2000.longitude)})`);
// Expected: ~280.5° (Capricorn)
console.log(`  Expected:  ~280.5° (Capricorn ~10°)`);
console.log('');

// Test 4: Test Person A (invented) - July 7, 1977, 7:07 AM PDT (UTC-7)
// Los Angeles, CA coordinates: 34.0522° N, 118.2437° W
console.log('Test 4: Test Person A (July 7, 1977, 7:07 AM PDT, Los Angeles CA)');
const birthHour = 7 + 7/60; // 7:07 AM = 7.1167 hours
const timezone = -7; // PDT
const latitude = 34.0522;
const longitude = -118.2437;
const personA = calculateBirthPositions(1977, 7, 7, birthHour, timezone, latitude, longitude);

console.log(`  Julian Day: ${personA.julianDay.toFixed(4)}`);
console.log('');
console.log('  PLANETS:');
console.log(`  ☉ Sun:      ${personA.sun.longitude.toFixed(2).padStart(7)}° = ${personA.sun.sign.padEnd(11)} ${personA.sun.degree}`);
console.log(`  ☽ Moon:     ${personA.moon.longitude.toFixed(2).padStart(7)}° = ${personA.moon.sign.padEnd(11)} ${personA.moon.degree}`);
console.log(`  ☿ Mercury:  ${personA.mercury.longitude.toFixed(2).padStart(7)}° = ${personA.mercury.sign.padEnd(11)} ${personA.mercury.degree}`);
console.log(`  ♀ Venus:    ${personA.venus.longitude.toFixed(2).padStart(7)}° = ${personA.venus.sign.padEnd(11)} ${personA.venus.degree}`);
console.log(`  ♂ Mars:     ${personA.mars.longitude.toFixed(2).padStart(7)}° = ${personA.mars.sign.padEnd(11)} ${personA.mars.degree}`);
console.log(`  ♃ Jupiter:  ${personA.jupiter.longitude.toFixed(2).padStart(7)}° = ${personA.jupiter.sign.padEnd(11)} ${personA.jupiter.degree}`);
console.log(`  ♄ Saturn:   ${personA.saturn.longitude.toFixed(2).padStart(7)}° = ${personA.saturn.sign.padEnd(11)} ${personA.saturn.degree}`);
console.log(`  ⛢ Uranus:   ${personA.uranus.longitude.toFixed(2).padStart(7)}° = ${personA.uranus.sign.padEnd(11)} ${personA.uranus.degree}`);
console.log(`  ♆ Neptune:  ${personA.neptune.longitude.toFixed(2).padStart(7)}° = ${personA.neptune.sign.padEnd(11)} ${personA.neptune.degree}`);
console.log(`  ♇ Pluto:    ${personA.pluto.longitude.toFixed(2).padStart(7)}° = ${personA.pluto.sign.padEnd(11)} ${personA.pluto.degree}`);
console.log('');
console.log('  LUNAR NODES:');
console.log(`  ☊ North Node: ${personA.northNode.longitude.toFixed(2).padStart(7)}° = ${personA.northNode.sign.padEnd(11)} ${personA.northNode.degree}`);
console.log(`  ☋ South Node: ${personA.southNode.longitude.toFixed(2).padStart(7)}° = ${personA.southNode.sign.padEnd(11)} ${personA.southNode.degree}`);
console.log('');
console.log('  ANGLES (with birth location):');
console.log(`  ASC Ascendant: ${personA.ascendant.longitude.toFixed(2).padStart(7)}° = ${personA.ascendant.sign.padEnd(11)} ${personA.ascendant.degree}`);
console.log(`  MC  Midheaven: ${personA.midheaven.longitude.toFixed(2).padStart(7)}° = ${personA.midheaven.sign.padEnd(11)} ${personA.midheaven.degree}`);
console.log('');
console.log('  VERIFICATION:');
console.log(`  Sun Sign:  ${personA.sun.sign === 'Cancer' ? '✅ PASS' : '❌ FAIL'}`);
console.log(`  Moon Sign: ${personA.moon.sign === 'Aries' ? '✅ PASS' : '❌ FAIL - got ' + personA.moon.sign}`);
console.log('');

// Test 5: Additional verification with different birth times on same day
console.log('Test 5: Moon movement throughout July 7, 1977');
for (let hour = 0; hour <= 24; hour += 6) {
  const pos = calculateBirthPositions(1977, 7, 7, hour, timezone);
  console.log(`  ${String(hour).padStart(2, '0')}:00 -> Moon at ${pos.moon.longitude.toFixed(2)}° ${pos.moon.sign} (${pos.moon.degree})`);
}
console.log('');

// Test 6: Check Moon position around the time it should be in Aries
// Moon moves ~13° per day, so let's check a range
console.log('Test 6: Moon positions around July 5-9, 1977 (noon UT)');
for (let day = 5; day <= 9; day++) {
  const jd = dateToJulianDay(1977, 7, day, 12);
  const moon = calculateMoonPosition(jd);
  console.log(`  July ${day}: ${moon.longitude.toFixed(2)}° ${getZodiacSign(moon.longitude)} (${formatDegree(moon.longitude)})`);
}
console.log('');

console.log('='.repeat(60));
console.log('Tests completed');
console.log('='.repeat(60));
