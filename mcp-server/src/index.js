#!/usr/bin/env node
/**
 * StarChart MCP Server
 *
 * Provides birth chart calculation tools for AI assistants via Model Context Protocol.
 * Stays in sync with `src/mcp/index.js` on frame/ayanamsa, timing cycles,
 * cross-system bond comparison, detail levels, and strict `labels: false` default
 * on Gene Keys outputs.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

// Import calculators from parent directory
import calculateAstrology from '../../src/calculators/astrology.js';
import calculateAstrologyTransits from '../../src/calculators/astrology-transits.js';
import calculateTimingWindows from '../../src/calculators/timing.js';
import calculateHumanDesign, { calculateGeneKeys } from '../../src/calculators/humandesign.js';
import calculateFullProfile from '../../src/calculators/profile.js';
import { calculateBirthPositions } from '../../src/calculators/astronomy.js';
import { validateUtcOffset, isLabelsOptIn } from '../../src/calculators/utils.js';
import {
  FRAME_SCHEMA_PROPERTIES,
  DETAIL_SCHEMA_PROPERTY,
  validateDetailArg,
  extractFrameOptions,
  formatFullProfileDetail,
  formatTimingWindowsDetail,
  buildBondComparison
} from '../../src/mcp/formatters.js';

// Tool definitions
const TOOLS = [
  {
    name: "calculate_starchart",
    description: "Calculate a complete cosmic profile including Astrology (Tropical or Sidereal frame), Human Design, and Gene Keys (structural keys/lines/pathways by default; labels opt-in).",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: {
          type: "string",
          description: "Birth date in YYYY-MM-DD format (e.g., '1990-06-15')"
        },
        birth_time: {
          type: "string",
          description: "Birth time in HH:MM format, 24-hour (e.g., '14:30' for 2:30 PM). Defaults to '12:00' if not provided."
        },
        latitude: {
          type: "number",
          description: "Birth location latitude in decimal degrees (e.g., 40.7128 for New York)"
        },
        longitude: {
          type: "number",
          description: "Birth location longitude in decimal degrees (e.g., -74.0060 for New York)"
        },
        timezone: {
          type: "number",
          description: "UTC timezone offset in hours (-12 to +14). If not provided, estimated from longitude."
        },
        house_system: {
          type: "string",
          enum: ["whole-sign", "placidus"],
          description: "House system when location is provided: 'whole-sign' (default) or 'placidus'."
        },
        ...FRAME_SCHEMA_PROPERTIES,
        labels: {
          type: "boolean",
          description: "Opt into Gene Keys descriptive terminology (Shadow/Gift/Siddhi & Codon Ring names). Defaults to false."
        }
      },
      required: ["birth_date"]
    }
  },
  {
    name: "calculate_astrology",
    description: "Calculate natal astrology chart (Tropical or Sidereal frame) including Sun, Moon, Rising signs, Whole Sign or Placidus houses, all planetary positions with house placements, aspects, elements, and modalities.",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: {
          type: "string",
          description: "Birth date in YYYY-MM-DD format"
        },
        birth_time: {
          type: "string",
          description: "Birth time in HH:MM format, 24-hour. Defaults to '12:00'."
        },
        latitude: {
          type: "number",
          description: "Birth location latitude in decimal degrees"
        },
        longitude: {
          type: "number",
          description: "Birth location longitude in decimal degrees"
        },
        timezone: {
          type: "number",
          description: "UTC timezone offset in hours (-12 to +14)"
        },
        house_system: {
          type: "string",
          enum: ["whole-sign", "placidus"],
          description: "House system when location is provided: 'whole-sign' (default) or 'placidus'."
        },
        ...FRAME_SCHEMA_PROPERTIES
      },
      required: ["birth_date"]
    }
  },
  {
    name: "calculate_astrology_transits",
    description: "Calculate Western astrological transits for a natal chart at a target date/time, including Tropical (and optional Sidereal) positions, major transit-to-natal aspects with orb/exactness/applying status, and transit houses.",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
        birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour. Defaults to '12:00'." },
        latitude: { type: "number", description: "Birth location latitude in decimal degrees" },
        longitude: { type: "number", description: "Birth location longitude in decimal degrees" },
        timezone: { type: "number", description: "UTC timezone offset in hours (-12 to +14)" },
        house_system: {
          type: "string",
          enum: ["whole-sign", "placidus"],
          description: "Natal house system for transit house placements: 'whole-sign' (default) or 'placidus'."
        },
        transit_date: { type: "string", description: "Target transit date: YYYY-MM-DD (local noon), YYYY-MM-DDTHH:MM (local time), or an ISO instant with Z/±HH:MM. Defaults to now." },
        transit_timezone: { type: "number", description: "UTC offset in hours at the transit place and date, used for transit_date without an offset. Defaults to the birth timezone." },
        include_sidereal: { type: "boolean", description: "Include Lahiri Sidereal positions alongside Tropical." }
      },
      required: ["birth_date"]
    }
  },
  {
    name: "calculate_full_profile",
    description: "Calculate a woven multi-system profile across Human Design, Gene Keys (labels: false default), Astrology (Tropical or Sidereal frame, Whole Sign or Placidus houses), Sidereal/Vedic Astrology, and Astrocartography. Supports detail: 'compact' | 'standard' | 'full'.",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
        birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour. Defaults to '12:00'." },
        latitude: { type: "number", description: "Birth location latitude in decimal degrees" },
        longitude: { type: "number", description: "Birth location longitude in decimal degrees" },
        timezone: { type: "number", description: "UTC timezone offset in hours (-12 to +14)" },
        house_system: {
          type: "string",
          enum: ["whole-sign", "placidus"],
          description: "House system: 'whole-sign' (default) or 'placidus'."
        },
        systems: {
          type: "array",
          items: {
            type: "string",
            enum: ["human_design", "gene_keys", "tropical", "sidereal", "astrocartography"]
          },
          description: "Systems to include. Defaults to all five."
        },
        ...FRAME_SCHEMA_PROPERTIES,
        gene_keys_labels: {
          type: "boolean",
          description: "Opt into Gene Keys descriptive terminology (Shadow/Gift/Siddhi & Codon Ring names). Defaults to false."
        },
        detail: DETAIL_SCHEMA_PROPERTY
      },
      required: ["birth_date"]
    }
  },
  {
    name: "get_timing_windows",
    description: "Calculate multi-day/multi-month Timing Cycles: refined transit arcs (entry, exact peak(s) including retrograde passes, exit, orb; an arc whose entry or exit lies more than 365 days outside the window has a null date and startOpen/endOpen true, and a null peak if no exact hit was scanned), active Vimshottari Dasha (Maha/Antar/Pratyantar + transitions), Human Design sky & electromagnetic transit channels, and cross-system convergence. Supports detail: 'compact' | 'standard' | 'full'.",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
        birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour. Defaults to '12:00'." },
        latitude: { type: "number", description: "Birth location latitude in decimal degrees" },
        longitude: { type: "number", description: "Birth location longitude in decimal degrees" },
        timezone: { type: "number", description: "UTC timezone offset in hours (-12 to +14)" },
        target_date: { type: "string", description: "Target date (YYYY-MM-DD or ISO-8601). Defaults to today." },
        window_days_before: { type: "number", minimum: 0, maximum: 730, description: "Days before target_date to scan, 0 to 730 (default: 45)" },
        window_days_after: { type: "number", minimum: 0, maximum: 730, description: "Days after target_date to scan, 0 to 730 (default: 90)" },
        orb: { type: "number", description: "Transit aspect orb in degrees (default: 2.0)" },
        house_system: {
          type: "string",
          enum: ["whole-sign", "placidus"],
          description: "Natal house system for transit houses: 'whole-sign' (default) or 'placidus'."
        },
        ...FRAME_SCHEMA_PROPERTIES,
        detail: DETAIL_SCHEMA_PROPERTY
      },
      required: ["birth_date"]
    }
  },
  {
    name: "compare_bonds",
    description: "Cross-system relationship bond comparison uniting Human Design (composite type, electromagnetic channels & bridges), Gene Keys (shared keys, wheel-derived programming partners & amino-acid codon rings; labels: false by default), Astrology synastry, and Vedic Ashtakoota (36-point Gun Milan). Supports detail: 'compact' | 'standard' | 'full'.",
    inputSchema: {
      type: "object",
      properties: {
        person_a: {
          type: "object",
          properties: {
            name: { type: "string" },
            birth_date: { type: "string", description: "YYYY-MM-DD" },
            birth_time: { type: "string", description: "HH:MM (24-hour)" },
            latitude: { type: "number" },
            longitude: { type: "number" },
            timezone: { type: "number" }
          },
          required: ["birth_date"]
        },
        person_b: {
          type: "object",
          properties: {
            name: { type: "string" },
            birth_date: { type: "string", description: "YYYY-MM-DD" },
            birth_time: { type: "string", description: "HH:MM (24-hour)" },
            latitude: { type: "number" },
            longitude: { type: "number" },
            timezone: { type: "number" }
          },
          required: ["birth_date"]
        },
        house_system: {
          type: "string",
          enum: ["whole-sign", "placidus"]
        },
        ...FRAME_SCHEMA_PROPERTIES,
        labels: {
          type: "boolean",
          description: "Opt into Gene Keys descriptive labels. Defaults to false."
        },
        detail: DETAIL_SCHEMA_PROPERTY
      },
      required: ["person_a", "person_b"]
    }
  },
  {
    name: "calculate_human_design",
    description: "Calculate Human Design chart (Tropical or Sidereal frame) including Type, Strategy, Authority, Profile, defined/undefined Centers, Gates (with amino-acid Codon Rings), Channels, Variable, and Incarnation Cross.",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: {
          type: "string",
          description: "Birth date in YYYY-MM-DD format"
        },
        birth_time: {
          type: "string",
          description: "Birth time in HH:MM format, 24-hour. Defaults to '12:00'."
        },
        timezone: {
          type: "number",
          description: "UTC timezone offset in hours (-12 to +14)"
        },
        ...FRAME_SCHEMA_PROPERTIES
      },
      required: ["birth_date"]
    }
  },
  {
    name: "calculate_gene_keys",
    description: "Calculate Gene Keys structural profile across the three sequences (credited to Gene Keys® by Richard Rudd). Returns key numbers, lines, wheel-opposite programming partners, biochemical amino-acid codon rings, all 11 pathways, 3 Pearl spokes, and genekeys.com links. Optional spectrum/ring labels require labels: true (defaults to false).",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: {
          type: "string",
          description: "Birth date in YYYY-MM-DD format"
        },
        birth_time: {
          type: "string",
          description: "Birth time in HH:MM format, 24-hour. Defaults to '12:00'."
        },
        timezone: {
          type: "number",
          description: "UTC timezone offset in hours (-12 to +14)"
        },
        ...FRAME_SCHEMA_PROPERTIES,
        labels: {
          type: "boolean",
          description: "Opt into Shadow/Gift/Siddhi keywords and Codon Ring names. Defaults to false."
        }
      },
      required: ["birth_date"]
    }
  },
  {
    name: "get_planetary_positions",
    description: "Get raw astronomical planetary positions for a given birth time and location. Returns ecliptic longitudes for Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, Pluto, and Lunar Nodes.",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: {
          type: "string",
          description: "Birth date in YYYY-MM-DD format"
        },
        birth_time: {
          type: "string",
          description: "Birth time in HH:MM format, 24-hour. Defaults to '12:00'."
        },
        latitude: {
          type: "number",
          description: "Birth location latitude in decimal degrees"
        },
        longitude: {
          type: "number",
          description: "Birth location longitude in decimal degrees"
        },
        timezone: {
          type: "number",
          description: "UTC timezone offset in hours (-12 to +14)"
        }
      },
      required: ["birth_date"]
    }
  }
];

// Parse birth time to decimal hour
function parseTime(timeStr) {
  if (!timeStr) return 12;
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours + (minutes || 0) / 60;
}

// Parse birth date to components
function parseDate(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year, month, day };
}

// Estimate timezone from longitude if not provided
function estimateTimezone(longitude) {
  if (longitude === undefined || longitude === null) return 0;
  return Math.round(longitude / 15);
}

// Tool handlers
async function handleCalculateStarchart(args) {
  const birthHour = parseTime(args.birth_time);
  const timezone = validateUtcOffset(args.timezone ?? estimateTimezone(args.longitude));
  const frameOpts = extractFrameOptions(args);
  const gkLabels = isLabelsOptIn(args.labels ?? args.gene_keys_labels);

  const astrology = calculateAstrology(
    args.birth_date,
    birthHour,
    timezone,
    args.latitude,
    args.longitude,
    { houseSystem: args.house_system || 'whole-sign', ...frameOpts }
  );

  const humanDesign = calculateHumanDesign(args.birth_date, birthHour, timezone, frameOpts);
  const geneKeys = calculateGeneKeys(humanDesign, { labels: gkLabels });

  return {
    birth_info: {
      date: args.birth_date,
      time: args.birth_time || '12:00',
      latitude: args.latitude,
      longitude: args.longitude,
      timezone
    },
    meta: {
      frame: astrology.meta.frame,
      geneKeysLabels: gkLabels
    },
    astrology: {
      sun: astrology.sun,
      moon: astrology.moon,
      rising: astrology.rising,
      planets: astrology.planets,
      nodes: astrology.nodes,
      midheaven: astrology.midheaven,
      houses: astrology.houses,
      balance: astrology.balance,
      bigThree: astrology.bigThree,
      meta: astrology.meta
    },
    human_design: {
      type: humanDesign.type,
      authority: humanDesign.authority,
      profile: humanDesign.profile,
      definition: humanDesign.definition,
      incarnation_cross: humanDesign.incarnationCross,
      centers: humanDesign.centers,
      channels: humanDesign.channels,
      gates: humanDesign.gates,
      meta: humanDesign.meta
    },
    gene_keys: {
      activation_sequence: geneKeys.activationSequence,
      venus_sequence: geneKeys.venusSequence,
      pearl_sequence: geneKeys.pearlSequence,
      pathways: geneKeys.pathways,
      spokes: geneKeys.spokes,
      aliases: geneKeys.aliases,
      meta: geneKeys.meta,
      ...(gkLabels ? { prime_gifts: geneKeys.primeGifts, labels_credit: geneKeys.labelsCredit } : {})
    }
  };
}

async function handleCalculateAstrology(args) {
  const birthHour = parseTime(args.birth_time);
  const timezone = validateUtcOffset(args.timezone ?? estimateTimezone(args.longitude));
  const frameOpts = extractFrameOptions(args);

  return calculateAstrology(
    args.birth_date,
    birthHour,
    timezone,
    args.latitude,
    args.longitude,
    { houseSystem: args.house_system || 'whole-sign', ...frameOpts }
  );
}

async function handleCalculateAstrologyTransits(args) {
  const birthHour = parseTime(args.birth_time);
  const timezone = validateUtcOffset(args.timezone ?? estimateTimezone(args.longitude));

  const natal = calculateAstrology(
    args.birth_date,
    birthHour,
    timezone,
    args.latitude,
    args.longitude,
    { houseSystem: args.house_system || 'whole-sign' }
  );

  return calculateAstrologyTransits(
    natal,
    args.transit_date ?? new Date(),
    args.transit_timezone ?? timezone,
    { includeSidereal: !!args.include_sidereal }
  );
}

async function handleCalculateFullProfile(args) {
  const birthHour = parseTime(args.birth_time);
  const timezone = validateUtcOffset(args.timezone ?? estimateTimezone(args.longitude));
  const frameOpts = extractFrameOptions(args);
  const detail = validateDetailArg(args.detail);
  const gkLabels = isLabelsOptIn(args.gene_keys_labels ?? args.labels);

  const profile = calculateFullProfile(
    args.birth_date,
    birthHour,
    timezone,
    args.latitude ?? null,
    args.longitude ?? null,
    {
      systems: args.systems,
      houseSystem: args.house_system || 'whole-sign',
      geneKeysLabels: gkLabels,
      ...frameOpts
    }
  );

  return formatFullProfileDetail(profile, detail);
}

async function handleGetTimingWindows(args) {
  const birthHour = parseTime(args.birth_time);
  const timezone = validateUtcOffset(args.timezone ?? estimateTimezone(args.longitude));
  const frameOpts = extractFrameOptions(args);
  const detail = validateDetailArg(args.detail);

  const timing = calculateTimingWindows(
    args.birth_date,
    birthHour,
    timezone,
    args.latitude ?? null,
    args.longitude ?? null,
    {
      targetDate: args.target_date ?? new Date(),
      windowDaysBefore: args.window_days_before ?? 45,
      windowDaysAfter: args.window_days_after ?? 90,
      orb: args.orb ?? 2.0,
      houseSystem: args.house_system || 'whole-sign',
      ...frameOpts
    }
  );

  return formatTimingWindowsDetail(timing, detail);
}

async function handleCompareBonds(args) {
  const frameOpts = extractFrameOptions(args);
  const detail = validateDetailArg(args.detail);
  const gkLabels = isLabelsOptIn(args.labels);

  const toPerson = (p) => ({
    name: p.name,
    birthDate: p.birth_date,
    birthHour: parseTime(p.birth_time),
    timezone: validateUtcOffset(p.timezone ?? estimateTimezone(p.longitude)),
    latitude: p.latitude ?? null,
    longitude: p.longitude ?? null
  });

  return buildBondComparison(toPerson(args.person_a), toPerson(args.person_b), {
    frameOptions: frameOpts,
    houseSystem: args.house_system || 'whole-sign',
    labels: gkLabels,
    detail
  });
}

async function handleCalculateHumanDesign(args) {
  const birthHour = parseTime(args.birth_time);
  const timezone = validateUtcOffset(args.timezone ?? 0);
  const frameOpts = extractFrameOptions(args);

  return calculateHumanDesign(args.birth_date, birthHour, timezone, frameOpts);
}

async function handleCalculateGeneKeys(args) {
  const birthHour = parseTime(args.birth_time);
  const timezone = validateUtcOffset(args.timezone ?? 0);
  const frameOpts = extractFrameOptions(args);
  const gkLabels = isLabelsOptIn(args.labels);

  const humanDesign = calculateHumanDesign(args.birth_date, birthHour, timezone, frameOpts);
  return calculateGeneKeys(humanDesign, { labels: gkLabels });
}

async function handleGetPlanetaryPositions(args) {
  const { year, month, day } = parseDate(args.birth_date);
  const birthHour = parseTime(args.birth_time);
  const timezone = validateUtcOffset(args.timezone ?? estimateTimezone(args.longitude));

  return calculateBirthPositions(
    year,
    month,
    day,
    birthHour,
    timezone,
    args.latitude,
    args.longitude
  );
}

// Create and configure server
const server = new Server(
  {
    name: "starchart",
    version: "1.8.3"
  },
  {
    capabilities: {
      tools: {}
    }
  }
);

// Register tool list handler
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools: TOOLS };
});

// Register tool call handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result;

    switch (name) {
      case "calculate_starchart":
        result = await handleCalculateStarchart(args);
        break;
      case "calculate_astrology":
        result = await handleCalculateAstrology(args);
        break;
      case "calculate_astrology_transits":
        result = await handleCalculateAstrologyTransits(args);
        break;
      case "calculate_full_profile":
        result = await handleCalculateFullProfile(args);
        break;
      case "get_timing_windows":
        result = await handleGetTimingWindows(args);
        break;
      case "compare_bonds":
        result = await handleCompareBonds(args);
        break;
      case "calculate_human_design":
        result = await handleCalculateHumanDesign(args);
        break;
      case "calculate_gene_keys":
        result = await handleCalculateGeneKeys(args);
        break;
      case "get_planetary_positions":
        result = await handleGetPlanetaryPositions(args);
        break;
      default:
        throw new Error(`Unknown tool: ${name}`);
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2)
        }
      ]
    };
  } catch (error) {
    return {
      content: [
        {
          type: "text",
          text: `Error: ${error.message}`
        }
      ],
      isError: true
    };
  }
});

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("StarChart MCP Server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
