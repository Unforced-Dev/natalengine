#!/usr/bin/env node
/**
 * NatalEngine MCP Server
 *
 * Provides birth chart calculation tools for AI assistants via Model Context Protocol.
 *
 * Chart Calculation Tools:
 * - calculate_natal_chart: Complete cosmic profile (all 4 systems)
 * - calculate_astrology: Western natal chart
 * - calculate_vedic: Vedic (Jyotish) astrology chart
 * - calculate_human_design: Human Design chart
 * - calculate_gene_keys: Gene Keys profile
 * - get_planetary_positions: Raw astronomical data
 *
 * Compatibility Comparison Tools:
 * - compare_charts: Full compatibility across all systems
 * - compare_astrology: Synastry aspects and element harmony
 * - compare_human_design: Type dynamics, electromagnetic connections
 * - compare_gene_keys: Shared keys and programming partners
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

// Import calculators from main library
import {
  calculateAstrology,
  calculateAstrologyTransits,
  calculateTimingWindows,
  calculateVedic,
  calculateHumanDesign,
  calculateGeneKeys,
  calculateFullProfile,
  calculateBirthPositions,
  compareAstrology,
  compareHumanDesign,
  compareGeneKeys,
  compareVedic,
  calculateAstroCartography,
  getLinesAtLocation,
  getLocationReport,
  calculateHDTransits,
  analyzePenta
} from '../index.js';

import {
  FRAME_SCHEMA_PROPERTIES,
  DETAIL_SCHEMA_PROPERTY,
  validateDetailArg,
  extractFrameOptions,
  formatFullProfileDetail,
  formatTimingWindowsDetail,
  buildBondComparison
} from './formatters.js';
import { isLabelsOptIn } from '../calculators/utils.js';

// Import geocoding
import { parseLocation } from '../geocode.js';

// Tool definitions
const TOOLS = [
  {
    name: "calculate_natal_chart",
    description: "Calculate a complete cosmic profile including Western Astrology, Human Design, and Gene Keys. Returns comprehensive birth chart data from all three wisdom systems.",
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
        location: {
          type: "string",
          description: "Birth location as city/place name (e.g., 'New York City', 'Los Angeles, CA', 'London, UK'). Will be geocoded to coordinates."
        },
        latitude: {
          type: "number",
          description: "Birth location latitude in decimal degrees. Use this OR location, not both."
        },
        longitude: {
          type: "number",
          description: "Birth location longitude in decimal degrees. Use this OR location, not both."
        },
        timezone: {
          type: "number",
          description: "UTC timezone offset in hours. If not provided, estimated from location."
        },
        house_system: {
          type: "string",
          enum: ["whole-sign", "placidus"],
          description: "Astrological house system when location is provided: 'whole-sign' (default) or 'placidus'."
        },
        ...FRAME_SCHEMA_PROPERTIES,
        labels: {
          type: "boolean",
          description: "Opt into Gene Keys descriptive terminology (Shadow/Gift/Siddhi & Codon Ring names; credited to Richard Rudd / Gene Keys Publishing Ltd). Defaults to false."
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
        location: {
          type: "string",
          description: "Birth location as city/place name (e.g., 'New York City', 'Los Angeles, CA')"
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
          description: "UTC timezone offset in hours"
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
    description: "Calculate Western astrological transits for a natal chart at a target date/time. Returns current planetary positions (Tropical + optional Sidereal via Lahiri), major transit-to-natal aspects (conjunction, opposition, trine, square, sextile) with exact orb, exactness (0-1), applying/separating status, and transit houses when birth location is provided.",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
        birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour. Defaults to '12:00'." },
        location: { type: "string", description: "Birth location as city/place name" },
        latitude: { type: "number", description: "Birth location latitude in decimal degrees" },
        longitude: { type: "number", description: "Birth location longitude in decimal degrees" },
        timezone: { type: "number", description: "UTC timezone offset in hours" },
        house_system: {
          type: "string",
          enum: ["whole-sign", "placidus"],
          description: "Natal house system for transit house placements: 'whole-sign' (default) or 'placidus'."
        },
        transit_date: {
          type: "string",
          description: "Target transit date: YYYY-MM-DD (local noon), YYYY-MM-DDTHH:MM (local time), or an ISO instant with Z/±HH:MM. Defaults to now."
        },
        transit_timezone: {
          type: "number",
          description: "UTC offset in hours at the transit place and date, used for transit_date without an offset. Defaults to the birth timezone, which can be off by an hour across daylight-saving changes."
        },
        include_sidereal: {
          type: "boolean",
          description: "Include Lahiri Sidereal positions (Rashi, Nakshatra, pada) alongside Tropical. Defaults to false."
        }
      },
      required: ["birth_date"]
    }
  },
  {
    name: "calculate_full_profile",
    description: "Calculate a unified woven multi-system profile across Human Design, Gene Keys (structural keys/lines/pathways by default; labels opt-in), Astrology (Tropical or Sidereal frame, Whole Sign or Placidus houses), Sidereal/Vedic Astrology, and Astrocartography. Supports detail: 'compact' | 'standard' | 'full'.",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
        birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour. Defaults to '12:00'." },
        location: { type: "string", description: "Birth location as city/place name" },
        latitude: { type: "number", description: "Birth location latitude in decimal degrees" },
        longitude: { type: "number", description: "Birth location longitude in decimal degrees" },
        timezone: { type: "number", description: "UTC timezone offset in hours" },
        house_system: {
          type: "string",
          enum: ["whole-sign", "placidus"],
          description: "House system for Astrology: 'whole-sign' (default) or 'placidus'."
        },
        systems: {
          type: "array",
          items: {
            type: "string",
            enum: ["human_design", "gene_keys", "tropical", "sidereal", "astrocartography"]
          },
          description: "Which systems to compute. Defaults to all five."
        },
        ...FRAME_SCHEMA_PROPERTIES,
        gene_keys_labels: {
          type: "boolean",
          description: "Opt into Gene Keys descriptive terminology (Shadow/Gift/Siddhi & Codon Ring names; credited to Richard Rudd / Gene Keys Publishing Ltd). Defaults to false."
        },
        detail: DETAIL_SCHEMA_PROPERTY
      },
      required: ["birth_date"]
    }
  },
  {
    name: "get_timing_windows",
    description: "Calculate multi-day/multi-month Timing Cycles across three systems: refined astronomical transit arcs (entry, exact peak(s) including retrograde passes, exit, orb, phase; an arc whose entry or exit lies more than 365 days outside the window has a null date and startOpen/endOpen true, and a null peak if no exact hit was scanned), active Vimshottari Dasha (Mahadasha/Antardasha/Pratyantardasha + window transitions), Human Design sky & electromagnetic transit channels, and cross-system convergence. Supports detail: 'compact' | 'standard' | 'full'.",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
        birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour. Defaults to '12:00'." },
        location: { type: "string", description: "Birth location as city/place name" },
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
    name: "calculate_vedic",
    description: "Calculate Vedic (Jyotish) astrology chart using sidereal zodiac with Lahiri Ayanamsa. Returns planetary positions in Rashis (signs), Nakshatras (lunar mansions) with padas, Vimshottari Dasha periods, and whole-sign houses.",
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
        location: {
          type: "string",
          description: "Birth location as city/place name (e.g., 'New York City', 'Mumbai, India')"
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
          description: "UTC timezone offset in hours"
        }
      },
      required: ["birth_date"]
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
          description: "UTC timezone offset in hours"
        },
        ...FRAME_SCHEMA_PROPERTIES
      },
      required: ["birth_date"]
    }
  },
  {
    name: "calculate_gene_keys",
    description: "Calculate Gene Keys structural profile across the three sequences (credited to Gene Keys® by Richard Rudd). Returns key numbers, lines, wheel-opposite programming partners, biochemical amino-acid codon rings, all 11 pathways, 3 Pearl spokes, and genekeys.com reference links. Optional descriptive spectrum/ring labels require labels: true (defaults to false).",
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
          description: "UTC timezone offset in hours"
        },
        ...FRAME_SCHEMA_PROPERTIES,
        labels: {
          type: "boolean",
          description: "Opt into Shadow/Gift/Siddhi keywords and Codon Ring names (credited to Richard Rudd / Gene Keys Publishing Ltd). Defaults to false."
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
          description: "UTC timezone offset in hours"
        }
      },
      required: ["birth_date"]
    }
  },
  {
    name: "compare_bonds",
    description: "Cross-system relationship bond comparison uniting Human Design (composite type, electromagnetic channels & bridges), Gene Keys (shared keys, wheel-derived programming partners & amino-acid codon rings; labels: false by default), Astrology synastry (aspects, element harmony, score), and Vedic Ashtakoota (36-point Gun Milan). Supports detail: 'compact' | 'standard' | 'full'.",
    inputSchema: {
      type: "object",
      properties: {
        person_a: {
          type: "object",
          description: "First person's birth data",
          properties: {
            name: { type: "string", description: "Person's name (optional)" },
            birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
            birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour" },
            location: { type: "string", description: "Birth location as city/place name" },
            latitude: { type: "number", description: "Birth latitude" },
            longitude: { type: "number", description: "Birth longitude" },
            timezone: { type: "number", description: "UTC timezone offset in hours (-12 to +14)" }
          },
          required: ["birth_date"]
        },
        person_b: {
          type: "object",
          description: "Second person's birth data",
          properties: {
            name: { type: "string", description: "Person's name (optional)" },
            birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
            birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour" },
            location: { type: "string", description: "Birth location as city/place name" },
            latitude: { type: "number", description: "Birth latitude" },
            longitude: { type: "number", description: "Birth longitude" },
            timezone: { type: "number", description: "UTC timezone offset in hours (-12 to +14)" }
          },
          required: ["birth_date"]
        },
        house_system: {
          type: "string",
          enum: ["whole-sign", "placidus"],
          description: "House system for Astrology synastry charts: 'whole-sign' (default) or 'placidus'."
        },
        ...FRAME_SCHEMA_PROPERTIES,
        labels: {
          type: "boolean",
          description: "Opt into Gene Keys descriptive spectrum & ring name labels. Defaults to false."
        },
        detail: DETAIL_SCHEMA_PROPERTY
      },
      required: ["person_a", "person_b"]
    }
  },
  // Compatibility/Comparison Tools
  {
    name: "compare_charts",
    description: "Compare two birth charts for compatibility across all three systems (Astrology, Human Design, Gene Keys). Returns synastry aspects, electromagnetic connections, shared Gene Keys, and compatibility analysis.",
    inputSchema: {
      type: "object",
      properties: {
        person_a: {
          type: "object",
          description: "First person's birth data",
          properties: {
            name: { type: "string", description: "Person's name (optional)" },
            birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
            birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour" },
            location: { type: "string", description: "Birth location as city/place name" },
            timezone: { type: "number", description: "UTC timezone offset in hours" }
          },
          required: ["birth_date"]
        },
        person_b: {
          type: "object",
          description: "Second person's birth data",
          properties: {
            name: { type: "string", description: "Person's name (optional)" },
            birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
            birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour" },
            location: { type: "string", description: "Birth location as city/place name" },
            timezone: { type: "number", description: "UTC timezone offset in hours" }
          },
          required: ["birth_date"]
        },
        systems: {
          type: "array",
          items: { type: "string", enum: ["astrology", "humandesign", "genekeys"] },
          description: "Which systems to include in comparison. Defaults to all three."
        },
        labels: {
          type: "boolean",
          description: "Opt into Gene Keys descriptive spectrum & ring name labels. Defaults to false."
        }
      },
      required: ["person_a", "person_b"]
    }
  },
  {
    name: "compare_astrology",
    description: "Calculate astrological synastry between two birth charts. Returns cross-chart aspects, element harmony, key connections (Sun-Moon, Venus-Mars), and overall compatibility score.",
    inputSchema: {
      type: "object",
      properties: {
        person_a: {
          type: "object",
          properties: {
            birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
            birth_time: { type: "string", description: "Birth time in HH:MM format" },
            location: { type: "string", description: "Birth location" },
            timezone: { type: "number" }
          },
          required: ["birth_date"]
        },
        person_b: {
          type: "object",
          properties: {
            birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
            birth_time: { type: "string", description: "Birth time in HH:MM format" },
            location: { type: "string", description: "Birth location" },
            timezone: { type: "number" }
          },
          required: ["birth_date"]
        }
      },
      required: ["person_a", "person_b"]
    }
  },
  {
    name: "compare_human_design",
    description: "Calculate Human Design compatibility between two charts. Returns type interaction dynamics, electromagnetic pairs (channel completions), shared gates/channels, and center conditioning analysis.",
    inputSchema: {
      type: "object",
      properties: {
        person_a: {
          type: "object",
          properties: {
            birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
            birth_time: { type: "string", description: "Birth time in HH:MM format" },
            timezone: { type: "number" }
          },
          required: ["birth_date"]
        },
        person_b: {
          type: "object",
          properties: {
            birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
            birth_time: { type: "string", description: "Birth time in HH:MM format" },
            timezone: { type: "number" }
          },
          required: ["birth_date"]
        }
      },
      required: ["person_a", "person_b"]
    }
  },
  {
    name: "compare_gene_keys",
    description: "Calculate Gene Keys compatibility between two profiles. Returns shared keys, programming partner pairs, sequence alignment, and emotional/vocational synergy analysis.",
    inputSchema: {
      type: "object",
      properties: {
        person_a: {
          type: "object",
          properties: {
            birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
            birth_time: { type: "string", description: "Birth time in HH:MM format" },
            timezone: { type: "number" }
          },
          required: ["birth_date"]
        },
        person_b: {
          type: "object",
          properties: {
            birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
            birth_time: { type: "string", description: "Birth time in HH:MM format" },
            timezone: { type: "number" }
          },
          required: ["birth_date"]
        },
        labels: {
          type: "boolean",
          description: "Opt into Gene Keys descriptive spectrum & ring name labels. Defaults to false."
        }
      },
      required: ["person_a", "person_b"]
    }
  },
  // Astro Cartography Tools
  {
    name: "calculate_astro_cartography",
    description: "Calculate astro cartography (locational astrology) lines for a birth chart. Returns planetary lines showing where each planet is angular (on ASC, DSC, MC, or IC) across the globe. Use this for relocation astrology and finding powerful locations.",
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
          description: "UTC timezone offset in hours"
        },
        planets: {
          type: "array",
          items: { type: "string" },
          description: "Which planets to include (default: all). Options: sun, moon, mercury, venus, mars, jupiter, saturn, uranus, neptune, pluto"
        },
        angles: {
          type: "array",
          items: { type: "string" },
          description: "Which angles to include (default: all). Options: MC, IC, ASC, DSC"
        }
      },
      required: ["birth_date"]
    }
  },
  {
    name: "get_location_astro_report",
    description: "Get an astro cartography analysis for a specific location. Shows which planetary lines pass through or near the location and their meanings.",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: {
          type: "string",
          description: "Birth date in YYYY-MM-DD format"
        },
        birth_time: {
          type: "string",
          description: "Birth time in HH:MM format, 24-hour"
        },
        timezone: {
          type: "number",
          description: "UTC timezone offset in hours"
        },
        location: {
          type: "string",
          description: "Location to analyze (e.g., 'Tokyo, Japan', 'New York City')"
        },
        latitude: {
          type: "number",
          description: "Latitude of location to analyze (use this OR location)"
        },
        longitude: {
          type: "number",
          description: "Longitude of location to analyze (use this OR location)"
        },
        orb: {
          type: "number",
          description: "Orb in degrees for considering a line active (default: 3)"
        }
      },
      required: ["birth_date"]
    }
  },
  // HD Transit and Team Tools
  {
    name: "calculate_hd_transits",
    description: "Calculate Human Design transit overlay for a natal chart. Shows which gates are currently activated by planetary transits, which hanging gates get completed, and which centers are temporarily defined.",
    inputSchema: {
      type: "object",
      properties: {
        birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
        birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour. Defaults to '12:00'." },
        timezone: { type: "number", description: "UTC timezone offset in hours" },
        transit_date: { type: "string", description: "Date to calculate transits for (YYYY-MM-DD). Defaults to today." }
      },
      required: ["birth_date"]
    }
  },
  {
    name: "analyze_team",
    description: "Analyze a group of 2-9 people using Human Design Penta dynamics. Shows group type, role coverage, missing energies, electromagnetic connections between members, circuit balance, and team composition recommendations.",
    inputSchema: {
      type: "object",
      properties: {
        members: {
          type: "array",
          description: "Array of team members, each with birth_date, birth_time (optional), timezone (optional), and name (optional)",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Person's name" },
              birth_date: { type: "string", description: "Birth date in YYYY-MM-DD format" },
              birth_time: { type: "string", description: "Birth time in HH:MM format, 24-hour" },
              timezone: { type: "number", description: "UTC timezone offset" }
            },
            required: ["birth_date"]
          }
        }
      },
      required: ["members"]
    }
  }
];

// Validate birth input arguments
function validateBirthInput(args) {
  const errors = [];

  // Validate birth_date format and ranges
  if (!args.birth_date || typeof args.birth_date !== 'string') {
    errors.push('birth_date is required and must be a string in YYYY-MM-DD format');
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(args.birth_date)) {
    errors.push('birth_date must be in YYYY-MM-DD format');
  } else {
    const [year, month, day] = args.birth_date.split('-').map(Number);
    if (month < 1 || month > 12) errors.push(`Invalid month: ${month} (must be 1-12)`);
    if (day < 1 || day > 31) errors.push(`Invalid day: ${day} (must be 1-31)`);
    if (year < 1 || year > 9999) errors.push(`Invalid year: ${year}`);
    // Check days in month
    if (month && day) {
      const daysInMonth = new Date(year, month, 0).getDate();
      if (day > daysInMonth) errors.push(`Invalid day ${day} for month ${month} (max ${daysInMonth})`);
    }
  }

  // Validate birth_time format and ranges
  if (args.birth_time != null) {
    if (typeof args.birth_time !== 'string' || !/^\d{1,2}:\d{2}$/.test(args.birth_time)) {
      errors.push('birth_time must be in HH:MM format (24-hour)');
    } else {
      const [hours, minutes] = args.birth_time.split(':').map(Number);
      if (hours < 0 || hours > 23) errors.push(`Invalid hour: ${hours} (must be 0-23)`);
      if (minutes < 0 || minutes > 59) errors.push(`Invalid minutes: ${minutes} (must be 0-59)`);
    }
  }

  // Validate coordinates
  if (args.latitude != null && (typeof args.latitude !== 'number' || args.latitude < -90 || args.latitude > 90)) {
    errors.push('latitude must be a number between -90 and 90');
  }
  if (args.longitude != null && (typeof args.longitude !== 'number' || args.longitude < -180 || args.longitude > 180)) {
    errors.push('longitude must be a number between -180 and 180');
  }

  // Validate timezone
  if (args.timezone != null && (typeof args.timezone !== 'number' || args.timezone < -12 || args.timezone > 14)) {
    errors.push('timezone must be a number between -12 and 14');
  }

  // Validate house_system
  if (args.house_system != null && args.house_system !== 'whole-sign' && args.house_system !== 'placidus') {
    errors.push("house_system must be 'whole-sign' or 'placidus'");
  }

  if (errors.length > 0) {
    throw new Error(`Invalid input: ${errors.join('; ')}`);
  }
}

// Validate comparison person input
function validatePersonInput(person, label) {
  if (!person || typeof person !== 'object') {
    throw new Error(`${label} is required and must be an object with birth_date`);
  }
  validateBirthInput(person);
}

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

// Resolve location from args (supports both location string and lat/lon)
async function resolveLocation(args) {
  // If location string provided, geocode it
  if (args.location) {
    const geo = await parseLocation(args.location);
    if (geo) {
      return {
        latitude: geo.lat,
        longitude: geo.lon,
        timezone: args.timezone ?? geo.timezone,
        locationName: args.location
      };
    }
  }

  // Fall back to explicit coordinates
  if (args.latitude !== undefined && args.longitude !== undefined) {
    return {
      latitude: args.latitude,
      longitude: args.longitude,
      timezone: args.timezone ?? estimateTimezone(args.longitude),
      locationName: `${args.latitude}, ${args.longitude}`
    };
  }

  // No location
  return {
    latitude: null,
    longitude: null,
    timezone: args.timezone ?? 0,
    locationName: null
  };
}

// Tool handlers
async function handleCalculateNatalChart(args) {
  validateBirthInput(args);
  const birthHour = parseTime(args.birth_time);
  const loc = await resolveLocation(args);
  const frameOpts = extractFrameOptions(args);
  const gkLabels = isLabelsOptIn(args.labels ?? args.gene_keys_labels);

  const astrology = calculateAstrology(
    args.birth_date,
    birthHour,
    loc.timezone,
    loc.latitude,
    loc.longitude,
    { houseSystem: args.house_system || 'whole-sign', ...frameOpts }
  );

  const vedic = calculateVedic(
    args.birth_date,
    birthHour,
    loc.timezone,
    loc.latitude,
    loc.longitude
  );

  const humanDesign = calculateHumanDesign(args.birth_date, birthHour, loc.timezone, frameOpts);
  const geneKeys = calculateGeneKeys(humanDesign, { labels: gkLabels });

  return {
    birth_info: {
      date: args.birth_date,
      time: args.birth_time || '12:00',
      location: loc.locationName,
      latitude: loc.latitude,
      longitude: loc.longitude,
      timezone: loc.timezone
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
      aspects: astrology.aspects,
      balance: astrology.balance,
      bigThree: astrology.bigThree,
      meta: astrology.meta
    },
    vedic: {
      ayanamsa: vedic.ayanamsa,
      meta: vedic.meta,
      moon_sign: vedic.moonSign,
      positions: vedic.positions,
      dasha: {
        birth_lord: vedic.dasha.birthLord,
        current: vedic.dasha.current,
        dashas: vedic.dasha.dashas
      },
      houses: vedic.houses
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
  validateBirthInput(args);
  const birthHour = parseTime(args.birth_time);
  const loc = await resolveLocation(args);
  const frameOpts = extractFrameOptions(args);

  return calculateAstrology(
    args.birth_date,
    birthHour,
    loc.timezone,
    loc.latitude,
    loc.longitude,
    { houseSystem: args.house_system || 'whole-sign', ...frameOpts }
  );
}

async function handleCalculateAstrologyTransits(args) {
  validateBirthInput(args);
  const birthHour = parseTime(args.birth_time);
  const loc = await resolveLocation(args);

  const natal = calculateAstrology(
    args.birth_date,
    birthHour,
    loc.timezone,
    loc.latitude,
    loc.longitude,
    { houseSystem: args.house_system || 'whole-sign' }
  );

  return calculateAstrologyTransits(
    natal,
    args.transit_date ?? new Date(),
    args.transit_timezone ?? loc.timezone,
    { includeSidereal: !!args.include_sidereal }
  );
}

async function handleCalculateFullProfile(args) {
  validateBirthInput(args);
  const birthHour = parseTime(args.birth_time);
  const loc = await resolveLocation(args);
  const frameOpts = extractFrameOptions(args);
  const detail = validateDetailArg(args.detail);
  const gkLabels = isLabelsOptIn(args.gene_keys_labels ?? args.labels);

  const profile = calculateFullProfile(
    args.birth_date,
    birthHour,
    loc.timezone,
    loc.latitude,
    loc.longitude,
    {
      systems: args.systems,
      houseSystem: args.house_system || 'whole-sign',
      location: loc.locationName,
      geneKeysLabels: gkLabels,
      ...frameOpts
    }
  );

  return formatFullProfileDetail(profile, detail);
}

async function handleGetTimingWindows(args) {
  validateBirthInput(args);
  const birthHour = parseTime(args.birth_time);
  const loc = await resolveLocation(args);
  const frameOpts = extractFrameOptions(args);
  const detail = validateDetailArg(args.detail);

  const timing = calculateTimingWindows(
    args.birth_date,
    birthHour,
    loc.timezone,
    loc.latitude,
    loc.longitude,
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

async function handleCalculateVedic(args) {
  validateBirthInput(args);
  const birthHour = parseTime(args.birth_time);
  const loc = await resolveLocation(args);

  return calculateVedic(
    args.birth_date,
    birthHour,
    loc.timezone,
    loc.latitude,
    loc.longitude
  );
}

async function handleCalculateHumanDesign(args) {
  validateBirthInput(args);
  const birthHour = parseTime(args.birth_time);
  const timezone = args.timezone ?? 0;
  const frameOpts = extractFrameOptions(args);

  return calculateHumanDesign(args.birth_date, birthHour, timezone, frameOpts);
}

async function handleCalculateGeneKeys(args) {
  validateBirthInput(args);
  const birthHour = parseTime(args.birth_time);
  const timezone = args.timezone ?? 0;
  const frameOpts = extractFrameOptions(args);
  const gkLabels = isLabelsOptIn(args.labels);

  const humanDesign = calculateHumanDesign(args.birth_date, birthHour, timezone, frameOpts);
  return calculateGeneKeys(humanDesign, { labels: gkLabels });
}

async function handleGetPlanetaryPositions(args) {
  validateBirthInput(args);
  const { year, month, day } = parseDate(args.birth_date);
  const birthHour = parseTime(args.birth_time);
  const timezone = args.timezone ?? estimateTimezone(args.longitude);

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

// Helper to calculate all charts for a person (MCP defaults Gene Keys labels: false)
async function calculateAllCharts(personArgs, labels = false) {
  const birthHour = parseTime(personArgs.birth_time);
  const loc = await resolveLocation(personArgs);

  const astrology = calculateAstrology(
    personArgs.birth_date,
    birthHour,
    loc.timezone,
    loc.latitude,
    loc.longitude
  );

  const humanDesign = calculateHumanDesign(personArgs.birth_date, birthHour, loc.timezone);
  const geneKeys = calculateGeneKeys(humanDesign, { labels: isLabelsOptIn(labels) });

  return { astrology, humanDesign, geneKeys, name: personArgs.name };
}

async function handleCompareBonds(args) {
  validatePersonInput(args.person_a, 'person_a');
  validatePersonInput(args.person_b, 'person_b');
  const frameOpts = extractFrameOptions(args);
  const detail = validateDetailArg(args.detail);
  const gkLabels = isLabelsOptIn(args.labels);

  const locA = await resolveLocation(args.person_a);
  const locB = await resolveLocation(args.person_b);

  const personA = {
    name: args.person_a.name,
    birthDate: args.person_a.birth_date,
    birthHour: parseTime(args.person_a.birth_time),
    timezone: locA.timezone,
    latitude: locA.latitude,
    longitude: locA.longitude
  };
  const personB = {
    name: args.person_b.name,
    birthDate: args.person_b.birth_date,
    birthHour: parseTime(args.person_b.birth_time),
    timezone: locB.timezone,
    latitude: locB.latitude,
    longitude: locB.longitude
  };

  return buildBondComparison(personA, personB, {
    frameOptions: frameOpts,
    houseSystem: args.house_system || 'whole-sign',
    labels: gkLabels,
    detail
  });
}

async function handleCompareCharts(args) {
  validatePersonInput(args.person_a, 'person_a');
  validatePersonInput(args.person_b, 'person_b');
  const systems = args.systems || ['astrology', 'humandesign', 'genekeys'];
  const gkLabels = isLabelsOptIn(args.labels);

  const personA = await calculateAllCharts(args.person_a, gkLabels);
  const personB = await calculateAllCharts(args.person_b, gkLabels);

  const result = {
    person_a: {
      name: personA.name || 'Person A',
      birth_date: args.person_a.birth_date,
      birth_time: args.person_a.birth_time || '12:00'
    },
    person_b: {
      name: personB.name || 'Person B',
      birth_date: args.person_b.birth_date,
      birth_time: args.person_b.birth_time || '12:00'
    },
    comparisons: {}
  };

  if (systems.includes('astrology')) {
    result.comparisons.astrology = compareAstrology(personA.astrology, personB.astrology);
  }

  if (systems.includes('humandesign')) {
    result.comparisons.humanDesign = compareHumanDesign(personA.humanDesign, personB.humanDesign);
  }

  if (systems.includes('genekeys')) {
    result.comparisons.geneKeys = compareGeneKeys(personA.geneKeys, personB.geneKeys, { labels: gkLabels });
  }

  return result;
}

async function handleCompareAstrology(args) {
  validatePersonInput(args.person_a, 'person_a');
  validatePersonInput(args.person_b, 'person_b');
  const personA = await calculateAllCharts(args.person_a, false);
  const personB = await calculateAllCharts(args.person_b, false);

  return compareAstrology(personA.astrology, personB.astrology);
}

async function handleCompareHumanDesign(args) {
  validatePersonInput(args.person_a, 'person_a');
  validatePersonInput(args.person_b, 'person_b');
  const personA = await calculateAllCharts(args.person_a, false);
  const personB = await calculateAllCharts(args.person_b, false);

  return compareHumanDesign(personA.humanDesign, personB.humanDesign);
}

async function handleCompareGeneKeys(args) {
  validatePersonInput(args.person_a, 'person_a');
  validatePersonInput(args.person_b, 'person_b');
  const gkLabels = isLabelsOptIn(args.labels);
  const personA = await calculateAllCharts(args.person_a, gkLabels);
  const personB = await calculateAllCharts(args.person_b, gkLabels);

  return compareGeneKeys(personA.geneKeys, personB.geneKeys, { labels: gkLabels });
}

// Astro Cartography handlers
async function handleCalculateAstroCartography(args) {
  validateBirthInput(args);
  const birthHour = parseTime(args.birth_time);
  const timezone = args.timezone ?? 0;

  const options = {};
  if (args.planets) options.planets = args.planets;
  if (args.angles) options.angles = args.angles;

  const result = calculateAstroCartography(args.birth_date, birthHour, timezone, options);

  // Simplify the response for the MCP output (lines can be very verbose)
  return {
    birthInfo: result.birthInfo,
    lineCount: result.lineCount,
    lines: result.lines.map(line => ({
      planet: line.planetName,
      symbol: line.planetSymbol,
      angle: line.angle,
      type: line.type,
      longitude: line.longitude, // For MC/IC lines
      interpretation: line.interpretation,
      pointCount: line.points?.length || 0
    })),
    parans: result.parans.map(p => ({
      crossing: `${p.planet1Name} ${p.angle1} × ${p.planet2Name} ${p.angle2}`,
      location: { lat: Math.round(p.lat * 10) / 10, lon: Math.round(p.lon * 10) / 10 },
      interpretation: p.interpretation
    })),
    note: result.note
  };
}

async function handleGetLocationAstroReport(args) {
  validateBirthInput(args);
  const birthHour = parseTime(args.birth_time);
  const timezone = args.timezone ?? 0;

  // Resolve target location
  let targetLat, targetLon, locationName;

  if (args.location) {
    const geo = await parseLocation(args.location);
    if (geo) {
      targetLat = geo.lat;
      targetLon = geo.lon;
      locationName = args.location;
    } else {
      throw new Error(`Could not geocode location: ${args.location}`);
    }
  } else if (args.latitude !== undefined && args.longitude !== undefined) {
    targetLat = args.latitude;
    targetLon = args.longitude;
    locationName = `${args.latitude}, ${args.longitude}`;
  } else {
    throw new Error('Either location or latitude/longitude must be provided');
  }

  // Calculate astro cartography
  const acgData = calculateAstroCartography(args.birth_date, birthHour, timezone);

  // Get location report
  const report = getLocationReport(acgData, targetLat, targetLon, locationName);

  return report;
}

// HD Transit handler
async function handleCalculateHDTransits(args) {
  validateBirthInput(args);
  const birthHour = parseTime(args.birth_time);
  const timezone = args.timezone ?? 0;

  const chart = calculateHumanDesign(args.birth_date, birthHour, timezone);
  const transits = calculateHDTransits(chart, args.transit_date, timezone);

  return transits;
}

// Team/Penta analysis handler
async function handleAnalyzeTeam(args) {
  if (!args.members || !Array.isArray(args.members) || args.members.length < 2) {
    throw new Error('At least 2 members are required for team analysis');
  }

  const charts = [];
  const names = [];

  for (const member of args.members) {
    validateBirthInput(member);
    const birthHour = parseTime(member.birth_time);
    const timezone = member.timezone ?? 0;
    charts.push(calculateHumanDesign(member.birth_date, birthHour, timezone));
    names.push(member.name || `Member ${charts.length}`);
  }

  return analyzePenta(charts, names);
}

// Create and configure server
const server = new Server(
  {
    name: "natalengine",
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
      case "calculate_natal_chart":
        result = await handleCalculateNatalChart(args);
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
      case "calculate_vedic":
        result = await handleCalculateVedic(args);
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
      case "compare_charts":
        result = await handleCompareCharts(args);
        break;
      case "compare_astrology":
        result = await handleCompareAstrology(args);
        break;
      case "compare_human_design":
        result = await handleCompareHumanDesign(args);
        break;
      case "compare_gene_keys":
        result = await handleCompareGeneKeys(args);
        break;
      case "calculate_astro_cartography":
        result = await handleCalculateAstroCartography(args);
        break;
      case "get_location_astro_report":
        result = await handleGetLocationAstroReport(args);
        break;
      case "calculate_hd_transits":
        result = await handleCalculateHDTransits(args);
        break;
      case "analyze_team":
        result = await handleAnalyzeTeam(args);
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
    }
  }
});

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("NatalEngine MCP Server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
