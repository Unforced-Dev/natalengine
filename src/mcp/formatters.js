/**
 * Shared Agent-First MCP Formatting & Bond Comparison Helpers
 *
 * Used by both `src/mcp/index.js` and `mcp-server/src/index.js` so both MCP
 * servers stay in sync on:
 * - `detail: 'compact' | 'standard' | 'full'` token-efficient shaping
 * - `frame` & `ayanamsa` schemas and validation
 * - Cross-system `compare_bonds` (HD + GK + Tropical/Frame Synastry + Vedic Ashtakoota)
 * - Strict `labels: false` default on all MCP Gene Keys outputs
 */

import calculateAstrology from '../calculators/astrology.js';
import calculateHumanDesign, { calculateGeneKeys } from '../calculators/humandesign.js';
import calculateVedic from '../calculators/vedic.js';
import {
  compareAstrology,
  compareHumanDesign,
  compareGeneKeys,
  compareVedic
} from '../calculators/compatibility/index.js';
import { VALID_AYANAMSA_IDS } from '../calculators/ayanamsa.js';
import { isLabelsOptIn } from '../calculators/utils.js';

export const FRAME_SCHEMA_PROPERTIES = {
  frame: {
    type: 'string',
    enum: ['tropical', 'sidereal'],
    description: "Zodiac reference frame: 'tropical' (default) or 'sidereal'. When 'sidereal', ayanamsa is required. Giving ayanamsa without frame implies 'sidereal'."
  },
  ayanamsa: {
    anyOf: [
      { type: 'string', enum: VALID_AYANAMSA_IDS },
      { type: 'number' }
    ],
    description: "Ayanamsa for 'sidereal' frame: 'lahiri', 'fagan-bradley', 'true-sidereal-midpoint', or a fixed degree number. Required when frame is 'sidereal'; given alone, it implies frame 'sidereal'."
  }
};

export const DETAIL_SCHEMA_PROPERTY = {
  type: 'string',
  enum: ['compact', 'standard', 'full'],
  description: "Response detail level for token efficiency: 'compact' (< ~4 KB high-signal summary for LLM context), 'standard' (balanced default), or 'full' (complete positions, cusps, lines, crossings, all pathways)."
};

export function validateDetailArg(detail) {
  if (detail == null) return 'standard';
  if (detail !== 'compact' && detail !== 'standard' && detail !== 'full') {
    throw new Error(`Invalid detail "${detail}": must be 'compact', 'standard', or 'full'`);
  }
  return detail;
}

export function extractFrameOptions(args) {
  // An ayanamsa alone implies sidereal, as transitFrameOptions (ayanamsa.js) does.
  const frame = args?.frame ?? (args?.ayanamsa != null ? 'sidereal' : 'tropical');
  if (frame !== 'tropical' && frame !== 'sidereal') {
    throw new Error(`Invalid frame "${frame}": must be 'tropical' or 'sidereal'`);
  }
  const opts = { frame };
  if (args?.ayanamsa !== undefined) {
    opts.ayanamsa = args.ayanamsa;
  }
  return opts;
}

/**
 * Format `calculateFullProfile` result according to `detail` level.
 */
export function formatFullProfileDetail(profile, detail = 'standard') {
  const level = validateDetailArg(detail);

  if (level === 'full') {
    return profile;
  }

  if (level === 'compact') {
    const t = profile.tropical;
    const hd = profile.humanDesign;
    const gk = profile.geneKeys;
    const v = profile.sidereal;

    const compactSphere = (s) => {
      if (!s) return null;
      return {
        keyLine: s.keyLine,
        partner: s.programmingPartner,
        aminoAcid: s.codonRing?.aminoAcid,
        ...(s.gift ? { shadow: s.shadow, gift: s.gift, siddhi: s.siddhi } : {})
      };
    };

    const compactSummary = {
      ...profile.woven.summary,
      ...(profile.woven.summary.lifesWorkGeneKey ? {
        lifesWorkGeneKey: {
          keyLine: profile.woven.summary.lifesWorkGeneKey.keyLine,
          partner: profile.woven.summary.lifesWorkGeneKey.programmingPartner,
          aminoAcid: profile.woven.summary.lifesWorkGeneKey.codonRing?.aminoAcid,
          ...(profile.woven.summary.lifesWorkGeneKey.gift ? {
            shadow: profile.woven.summary.lifesWorkGeneKey.shadow,
            gift: profile.woven.summary.lifesWorkGeneKey.gift,
            siddhi: profile.woven.summary.lifesWorkGeneKey.siddhi
          } : {})
        }
      } : {})
    };

    return {
      detail: 'compact',
      meta: {
        birthDate: profile.meta.birthDate,
        birthHour: profile.meta.birthHour,
        timezone: profile.meta.timezone,
        location: profile.meta.location,
        houseSystem: profile.meta.houseSystem,
        frame: profile.meta.frame,
        systems: profile.meta.systems,
        geneKeysLabels: profile.meta.geneKeysLabels
      },
      summary: compactSummary,
      astrology: t ? {
        bigThree: t.bigThree,
        sun: { sign: t.sun.sign.name, degree: t.sun.degree, ...(t.sun.house ? { house: t.sun.house } : {}) },
        moon: { sign: t.moon.sign.name, degree: t.moon.degree, ...(t.moon.house ? { house: t.moon.house } : {}) },
        rising: t.rising?.sign ? { sign: t.rising.sign.name, degree: t.rising.degree, accurate: t.rising.accurate } : null,
        midheaven: t.midheaven?.sign ? { sign: t.midheaven.sign.name, degree: t.midheaven.degree } : null,
        dominantElement: t.balance?.dominantElement?.name,
        dominantModality: t.balance?.dominantModality?.name,
        topAspects: (t.aspects || []).slice(0, 5).map(a => `${a.planet1} ${a.aspect} ${a.planet2} (${a.orb}°)`)
      } : null,
      humanDesign: hd ? {
        type: hd.type.name,
        strategy: hd.type.strategy,
        authority: hd.authority.name,
        profile: hd.profile.numbers,
        definition: hd.definition,
        incarnationCross: hd.incarnationCross?.fullName || hd.incarnationCross?.name,
        definedCenters: hd.centers.definedNames,
        channels: hd.channels.map(c => `${c.gates.join('-')} ${c.name}`),
        variable: hd.variable?.notation
      } : null,
      geneKeys: gk ? {
        lifeWork: compactSphere(gk.activationSequence.lifeWork),
        evolution: compactSphere(gk.activationSequence.evolution),
        radiance: compactSphere(gk.activationSequence.radiance),
        purpose: compactSphere(gk.activationSequence.purpose),
        attraction: compactSphere(gk.venusSequence.attraction),
        vocation: compactSphere(gk.pearlSequence.vocation),
        pearl: compactSphere(gk.pearlSequence.pearl),
        pathwayCount: gk.pathways.length
      } : null,
      vedic: v ? {
        ayanamsa: v.ayanamsa.value,
        moonRashi: v.moonSign.rashi.name,
        moonNakshatra: `${v.moonSign.nakshatra.name} (Pada ${v.moonSign.nakshatra.pada})`,
        ascendantRashi: v.positions.ascendant?.rashi?.name ?? null,
        currentDasha: v.dasha?.current?.lord ?? null
      } : null,
      astrocartography: profile.locationReport ? {
        location: profile.locationReport.location,
        activeLines: profile.locationReport.activeLines.slice(0, 3),
        nearbyParans: profile.locationReport.nearbyParans.slice(0, 3)
      } : (profile.astrocartography ? {
        lineCount: profile.astrocartography.lineCount,
        paranCount: profile.astrocartography.parans.length,
        frame: profile.astrocartography.meta?.frame
      } : null)
    };
  }

  // 'standard': preserve complete woven profile while omitting dense ACG polyline point arrays
  const copy = { ...profile };
  if (copy.astrocartography) {
    copy.astrocartography = {
      birthInfo: copy.astrocartography.birthInfo,
      lineCount: copy.astrocartography.lineCount,
      meta: copy.astrocartography.meta,
      referenceFrame: copy.astrocartography.referenceFrame,
      lines: copy.astrocartography.lines.map(line => ({
        planet: line.planetName,
        symbol: line.planetSymbol,
        angle: line.angle,
        type: line.type,
        longitude: line.longitude,
        interpretation: line.interpretation,
        pointCount: line.points?.length || 0
      })),
      parans: copy.astrocartography.parans.map(p => ({
        crossing: `${p.planet1Name} ${p.angle1} × ${p.planet2Name} ${p.angle2}`,
        location: { lat: Math.round(p.lat * 10) / 10, lon: Math.round(p.lon * 10) / 10 },
        interpretation: p.interpretation
      })),
      note: copy.astrocartography.note
    };
  }
  return copy;
}

/**
 * Format `calculateTimingWindows` result according to `detail` level.
 */
export function formatTimingWindowsDetail(timing, detail = 'standard') {
  const level = validateDetailArg(detail);

  if (level === 'full') {
    return timing;
  }

  if (level === 'compact') {
    const compactPeriod = (p) => p ? {
      lord: p.lord,
      end: p.endDate.slice(0, 10),
      daysLeft: p.remainingDays
    } : null;

    return {
      detail: 'compact',
      meta: {
        birthDate: timing.meta.birthDate,
        targetDate: timing.meta.targetDate,
        window: `-${timing.meta.windowDaysBefore}d/+${timing.meta.windowDaysAfter}d`,
        orb: timing.meta.orb,
        frame: timing.meta.frame.ayanamsa || timing.meta.frame.zodiac
      },
      summary: timing.summary,
      topTransitArcs: timing.transitArcs.slice(0, 5).map(a => ({
        transit: `${a.transitPlanet} ${a.aspect} ${a.natalPoint}`,
        phase: a.phase,
        activeOnTarget: a.activeOnTarget,
        orb: a.currentOrbDeg,
        sig: a.significance,
        span: `${a.startDate?.slice(0, 10) ?? 'open'}..${a.endDate?.slice(0, 10) ?? 'open'}`,
        peak: a.peakDate?.slice(0, 10) ?? null,
        hits: a.exactDates.length,
        ...(a.transitHouse != null ? { house: a.transitHouse } : {})
      })),
      dasha: {
        mahadasha: compactPeriod(timing.dasha.mahadasha),
        antardasha: compactPeriod(timing.dasha.antardasha),
        pratyantardasha: compactPeriod(timing.dasha.pratyantardasha),
        transitions: timing.dasha.transitions.slice(0, 3).map(t =>
          `${t.date.slice(0, 10)} ${t.level}: ${t.fromLord}->${t.toLord}`
        )
      },
      hdTransits: {
        sun: timing.hdTransits.skyGates.sun?.keyLine,
        earth: timing.hdTransits.skyGates.earth?.keyLine,
        electromagneticChannels: timing.hdTransits.electromagneticChannels.slice(0, 5).map(c =>
          `${c.gates.join('-')} ${c.channel} (${c.transitPlanet})`
        ),
        temporarilyDefinedCenters: timing.hdTransits.temporarilyDefinedCenters.map(c => c.centerName)
      },
      convergence: timing.convergence.slice(0, 5).map(c =>
        `${c.subject} [${c.systems.join('+')}] (${c.signals.length})`
      )
    };
  }

  // 'standard'
  const conciseSkyGates = {};
  for (const [k, g] of Object.entries(timing.hdTransits.skyGates || {})) {
    conciseSkyGates[k] = {
      gate: g.gate,
      line: g.line,
      keyLine: g.keyLine,
      gateName: g.gateName,
      center: g.center
    };
  }

  return {
    meta: timing.meta,
    summary: timing.summary,
    transitArcs: timing.transitArcs,
    dasha: timing.dasha,
    hdTransits: {
      date: timing.hdTransits.date,
      skyGates: conciseSkyGates,
      electromagneticChannels: timing.hdTransits.electromagneticChannels,
      pureTransitChannels: timing.hdTransits.pureTransitChannels,
      temporarilyDefinedCenters: timing.hdTransits.temporarilyDefinedCenters,
      reinforcedGates: timing.hdTransits.reinforcedGates.map(r => ({
        gate: r.gate,
        gateName: r.gateName,
        transitPlanet: r.transitPlanet
      }))
    },
    convergence: timing.convergence
  };
}

/**
 * Compute and format a cross-system `compare_bonds` comparison across
 * Human Design, Gene Keys (labels: false default), Tropical/Frame Synastry,
 * and Vedic Ashtakoota (Gun Milan).
 */
export function buildBondComparison(personA, personB, options = {}) {
  const {
    frameOptions = { frame: 'tropical' },
    houseSystem = 'whole-sign',
    labels = false,
    detail = 'standard'
  } = options;

  const level = validateDetailArg(detail);
  const useLabels = isLabelsOptIn(labels);

  const astroA = calculateAstrology(
    personA.birthDate, personA.birthHour, personA.timezone,
    personA.latitude, personA.longitude,
    { houseSystem, ...frameOptions }
  );
  const astroB = calculateAstrology(
    personB.birthDate, personB.birthHour, personB.timezone,
    personB.latitude, personB.longitude,
    { houseSystem, ...frameOptions }
  );

  const hdA = calculateHumanDesign(personA.birthDate, personA.birthHour, personA.timezone, frameOptions);
  const hdB = calculateHumanDesign(personB.birthDate, personB.birthHour, personB.timezone, frameOptions);

  const gkA = calculateGeneKeys(hdA, { labels: useLabels });
  const gkB = calculateGeneKeys(hdB, { labels: useLabels });

  const vedicA = calculateVedic(
    personA.birthDate, personA.birthHour, personA.timezone,
    personA.latitude, personA.longitude
  );
  const vedicB = calculateVedic(
    personB.birthDate, personB.birthHour, personB.timezone,
    personB.latitude, personB.longitude
  );

  const hd = compareHumanDesign(hdA, hdB);
  const gk = compareGeneKeys(gkA, gkB, { labels: useLabels });
  const astrology = compareAstrology(astroA, astroB);
  const vedic = compareVedic(vedicA, vedicB);

  const highlights = [
    `HD: ${hd.typeInteraction.typeA} + ${hd.typeInteraction.typeB} (Composite: ${hd.connectionChart.compositeType}, ${hd.electromagneticPairs.length} electromagnetic channels, ${hd.connectionChart.summary.companionship} companionship)`,
    `Gene Keys: ${gk.sharedKeys.length} shared keys, ${gk.complementaryPairs.length} programming partner pairs, ${gk.sharedCodonRings.length} shared amino-acid codon rings`,
    `Synastry: ${astrology.overallScore}/100 (${astrology.scoreLabel}), ${astrology.aspectSummary.harmonious} harmonious / ${astrology.aspectSummary.challenging} challenging aspects`,
    `Vedic Ashtakoota: ${vedic.totalPoints}/${vedic.maxPoints} (${vedic.percentage}%, ${vedic.verdict})`
  ];

  const header = {
    meta: {
      frame: astroA.meta.frame,
      geneKeysLabels: useLabels,
      detail: level
    },
    personA: {
      name: personA.name || 'Person A',
      birthDate: personA.birthDate,
      hdType: hdA.type.name,
      hdProfile: hdA.profile.numbers,
      sunSign: astroA.sun.sign.name,
      moonRashi: vedicA.moonSign.rashi.name
    },
    personB: {
      name: personB.name || 'Person B',
      birthDate: personB.birthDate,
      hdType: hdB.type.name,
      hdProfile: hdB.profile.numbers,
      sunSign: astroB.sun.sign.name,
      moonRashi: vedicB.moonSign.rashi.name
    },
    highlights
  };

  if (level === 'compact') {
    return {
      ...header,
      humanDesign: {
        typeDynamic: hd.typeInteraction.dynamic,
        compositeType: hd.connectionChart.compositeType,
        channelCounts: hd.connectionChart.summary,
        topElectromagnetic: hd.electromagneticPairs.slice(0, 4).map(e => `${e.channel} (${e.gateA}-${e.gateB})`),
        profileHarmony: hd.profileHarmony.description
      },
      geneKeys: {
        sharedKeys: gk.sharedKeys.map(k => k.key),
        programmingPartners: gk.complementaryPairs.map(p => `${p.keyA}↔${p.keyB}`),
        sharedCodonRings: gk.sharedCodonRings.map(r => r.name ? `${r.aminoAcid} (${r.name})` : r.aminoAcid),
        activationDynamic: gk.activationAlignment.description,
        venusDynamic: gk.venusAlignment.attractionDynamic
      },
      astrology: {
        overallScore: astrology.overallScore,
        scoreLabel: astrology.scoreLabel,
        elementHarmony: astrology.elementHarmony.description,
        aspectSummary: astrology.aspectSummary,
        topAspects: astrology.synastryAspects.slice(0, 5).map(
          a => `${a.personA} ${a.aspect} ${a.personB} (${a.orb}°)`
        )
      },
      vedic: {
        totalPoints: vedic.totalPoints,
        maxPoints: vedic.maxPoints,
        percentage: vedic.percentage,
        verdict: vedic.verdict,
        moonComparison: vedic.moonComparison
      }
    };
  }

  if (level === 'standard') {
    return {
      ...header,
      humanDesign: {
        typeInteraction: hd.typeInteraction,
        authorityDynamic: hd.authorityDynamic,
        profileHarmony: hd.profileHarmony,
        compositeType: hd.connectionChart.compositeType,
        compositeChannelCount: hd.connectionChart.compositeChannelCount,
        compositeCenters: hd.connectionChart.compositeCenters,
        electromagneticPairs: hd.electromagneticPairs,
        bridging: hd.bridging,
        connectionSummary: hd.connectionChart.summary,
        sharedChannels: hd.sharedChannels.map(c => ({ name: c.name, gates: c.gates })),
        stats: hd.stats
      },
      geneKeys: gk,
      astrology: {
        overallScore: astrology.overallScore,
        scoreLabel: astrology.scoreLabel,
        elementHarmony: astrology.elementHarmony,
        keyConnections: astrology.keyConnections,
        aspectSummary: astrology.aspectSummary,
        synastryAspects: astrology.synastryAspects.slice(0, 15),
        summary: astrology.summary
      },
      vedic
    };
  }

  // 'full'
  return {
    ...header,
    humanDesign: hd,
    geneKeys: gk,
    astrology,
    vedic
  };
}

export default {
  FRAME_SCHEMA_PROPERTIES,
  DETAIL_SCHEMA_PROPERTY,
  validateDetailArg,
  extractFrameOptions,
  formatFullProfileDetail,
  formatTimingWindowsDetail,
  buildBondComparison
};
