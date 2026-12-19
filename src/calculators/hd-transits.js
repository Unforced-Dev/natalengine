/**
 * Human Design Transit Overlay Calculator
 *
 * Calculates current planetary gate activations and overlays them
 * on a natal chart to find:
 * - Which natal hanging gates get completed by transits
 * - Which centers get temporarily defined
 * - Temporary channels formed
 * - Overall transit weather for the person
 */

import { calculateBirthPositions } from './astronomy.js';
import { GATES, CHANNELS, CENTERS, longitudeToGate, longitudeToLine, getCodonRing } from './humandesign.js';
import { resolveFrame, toFrame, transitFrameOptions } from './ayanamsa.js';

/**
 * Calculate current transit gate activations
 * @param {Date|string} transitDate - Date to calculate transits for (default: now)
 * @param {number} timezone - UTC offset (default: 0)
 * @returns {Object} Transit gate activations
 */
export function calculateTransitGates(transitDate, timezone = 0, options = {}) {
  let year, month, day, hour;

  if (!transitDate) {
    const now = new Date();
    year = now.getUTCFullYear();
    month = now.getUTCMonth() + 1;
    day = now.getUTCDate();
    hour = now.getUTCHours() + now.getUTCMinutes() / 60;
  } else if (transitDate instanceof Date) {
    year = transitDate.getUTCFullYear();
    month = transitDate.getUTCMonth() + 1;
    day = transitDate.getUTCDate();
    hour = transitDate.getUTCHours() + transitDate.getUTCMinutes() / 60;
  } else {
    const [y, m, d] = transitDate.split('-').map(Number);
    year = y; month = m; day = d; hour = 12;
  }

  // A Date (or "now") is an absolute instant read in UTC above; only date strings use `timezone`.
  const tz = transitDate && !(transitDate instanceof Date) ? timezone : 0;
  const positions = calculateBirthPositions(year, month, day, hour, tz);
  const resolvedFrame = resolveFrame(options, positions.julianDay, { offsetAt: 'transit' });
  const offsetDeg = resolvedFrame.offsetDeg;

  const makeGate = (tropicalLon) => {
    const longitude = toFrame(tropicalLon, offsetDeg);
    const gate = longitudeToGate(longitude);
    const line = longitudeToLine(longitude);
    return {
      gate,
      line,
      keyLine: `${gate}.${line}`,
      longitude,
      tropicalLongitude: tropicalLon,
      gateName: GATES[gate]?.name || `Gate ${gate}`,
      center: GATES[gate]?.center,
      codonRing: getCodonRing(gate, { labels: false })
    };
  };

  const transitGates = {};
  const planets = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];

  for (const planet of planets) {
    if (positions[planet]) {
      transitGates[planet] = makeGate(positions[planet].longitude);
    }
  }

  // Add Earth (opposite Sun)
  if (positions.sun) {
    transitGates.earth = makeGate((positions.sun.longitude + 180) % 360);
  }

  // Add Nodes
  if (positions.northNode) {
    transitGates.northNode = makeGate(positions.northNode.longitude);
    transitGates.southNode = makeGate((positions.northNode.longitude + 180) % 360);
  }

  const activeGates = new Set(Object.values(transitGates).map(t => t.gate));

  return {
    date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    meta: { frame: resolvedFrame.meta },
    gates: transitGates,
    activeGates: Array.from(activeGates),
    activeGateCount: activeGates.size
  };
}

/**
 * Overlay transit gates on a natal chart
 * @param {Object} natalChart - Human Design chart from calculateHumanDesign()
 * @param {Date|string} transitDate - Date to calculate transits for
 * @param {number} timezone - UTC offset
 * @param {Object} [options={}] - Optional frame/ayanamsa (defaults to natalChart.meta.frame)
 * @returns {Object} Transit overlay analysis
 */
export function calculateHDTransits(natalChart, transitDate, timezone = 0, options = {}) {
  const effectiveFrameOpt = transitFrameOptions(natalChart?.meta?.frame, options);
  const transits = calculateTransitGates(transitDate, timezone, effectiveFrameOpt);
  const natalGates = new Set(natalChart.gates?.all || []);
  const natalChannels = new Set((natalChart.channels || []).map(c => c.name));
  const natalDefinedCenters = new Set(natalChart.centers?.definedNames || []);

  // Find channel completions: natal hanging gate + transit gate = complete channel
  const channelCompletions = [];
  const allGatesCombined = new Set([...natalGates, ...transits.activeGates]);

  for (const channel of CHANNELS) {
    const [gate1, gate2] = channel.gates;
    const combinedHasChannel = allGatesCombined.has(gate1) && allGatesCombined.has(gate2);
    const natalHasChannel = natalGates.has(gate1) && natalGates.has(gate2);

    if (combinedHasChannel && !natalHasChannel) {
      // This channel is completed by the transit
      const natalGate = natalGates.has(gate1) ? gate1 : (natalGates.has(gate2) ? gate2 : null);
      const transitGate = !natalGates.has(gate1) && transits.activeGates.includes(gate1) ? gate1 :
                          (!natalGates.has(gate2) && transits.activeGates.includes(gate2) ? gate2 : null);

      // Find which planet provides the transit gate
      const transitPlanet = Object.entries(transits.gates)
        .find(([, g]) => g.gate === transitGate)?.[0];

      channelCompletions.push({
        channel: channel.name,
        gates: channel.gates,
        centers: channel.centers,
        theme: channel.theme,
        circuit: channel.circuit,
        natalGate,
        transitGate,
        transitPlanet,
        type: natalGate ? 'hanging_gate_completion' : 'pure_transit',
        significance: natalGate ? 'high' : 'moderate'
      });
    }
  }

  // Find temporarily defined centers
  const combinedChannels = CHANNELS.filter(ch =>
    allGatesCombined.has(ch.gates[0]) && allGatesCombined.has(ch.gates[1])
  );
  const combinedCenters = new Set();
  combinedChannels.forEach(ch => ch.centers.forEach(c => combinedCenters.add(c)));

  const temporarilyDefinedCenters = [];
  for (const center of combinedCenters) {
    if (!natalDefinedCenters.has(center)) {
      temporarilyDefinedCenters.push({
        center,
        centerName: CENTERS[center]?.name,
        theme: CENTERS[center]?.theme,
        notSelfTheme: CENTERS[center]?.notSelfTheme
      });
    }
  }

  // Identify transit gates that activate natal gates (same gate, different activation)
  const reinforcedGates = [];
  for (const transitGate of transits.activeGates) {
    if (natalGates.has(transitGate)) {
      const transitPlanet = Object.entries(transits.gates)
        .find(([, g]) => g.gate === transitGate)?.[0];
      reinforcedGates.push({
        gate: transitGate,
        gateName: GATES[transitGate]?.name,
        center: GATES[transitGate]?.center,
        transitPlanet,
        meaning: `Transit ${transitPlanet} reinforces your natal Gate ${transitGate} (${GATES[transitGate]?.name}) — this energy is amplified today.`
      });
    }
  }

  // Key transits: Sun gate (changes every ~6 days) and Moon gate (changes every ~10 hours)
  const sunGate = transits.gates.sun;
  const moonGate = transits.gates.moon;

  return {
    transitDate: transits.date,
    meta: transits.meta,
    transitGates: transits.gates,
    channelCompletions,
    temporarilyDefinedCenters,
    reinforcedGates,
    highlights: {
      sun: {
        ...sunGate,
        completesChannel: channelCompletions.some(c => c.transitGate === sunGate.gate),
        reinforcesNatal: natalGates.has(sunGate.gate)
      },
      moon: {
        ...moonGate,
        completesChannel: channelCompletions.some(c => c.transitGate === moonGate.gate),
        reinforcesNatal: natalGates.has(moonGate.gate)
      }
    },
    stats: {
      channelCompletions: channelCompletions.length,
      hangingGateCompletions: channelCompletions.filter(c => c.type === 'hanging_gate_completion').length,
      temporarilyDefinedCenters: temporarilyDefinedCenters.length,
      reinforcedGates: reinforcedGates.length,
      totalTransitGates: transits.activeGateCount
    }
  };
}

export default calculateHDTransits;
