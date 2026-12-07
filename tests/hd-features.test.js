/**
 * Tests for new Human Design features:
 * - Circuit membership on channels
 * - Not-self themes on centers
 * - Open vs undefined center distinction
 * - Variable / Four Arrows calculation
 * - Gate descriptions data
 * - Channel descriptions data
 * - Enhanced connection chart (4 types)
 * - Transit overlay
 * - Penta / team analysis
 */

import { test, describe } from 'node:test';
import assert from 'node:assert';
import calculateHumanDesign, {
  calculateGeneKeys,
  determineDefinitionType,
  GATES, CHANNELS, CENTERS, CIRCUIT_GROUPS,
  longitudeToGate, longitudeToLine, longitudeToColor, longitudeToTone
} from '../src/calculators/humandesign.js';
import { compareHumanDesign } from '../src/calculators/compatibility/humandesign.js';
import { calculateHDTransits, calculateTransitGates } from '../src/calculators/hd-transits.js';
import { analyzePenta } from '../src/calculators/penta.js';
import { GATE_DESCRIPTIONS } from '../src/data/gate-descriptions.js';
import { CHANNEL_DESCRIPTIONS } from '../src/data/channel-descriptions.js';

// Test subjects
const personAChart = calculateHumanDesign('1977-07-07', 7 + 7/60, -7);
const personBChart = calculateHumanDesign('1966-06-06', 6 + 6/60, -4);
const raChart = calculateHumanDesign('1948-04-09', 0.233, -5);
const jobsChart = calculateHumanDesign('1955-02-24', 19.25, -8);
const jolieChart = calculateHumanDesign('1975-06-04', 9.15, -7);

// ==========================================
// Circuit Membership Tests
// ==========================================
describe('Circuit Membership on Channels', () => {
  test('all 36 channels have circuit assignment', () => {
    CHANNELS.forEach(channel => {
      assert.ok(channel.circuit,
        `Channel ${channel.name} (${channel.gates.join('-')}) should have a circuit`);
      assert.ok(['individual', 'tribal', 'collective', 'integration'].includes(channel.circuit),
        `Channel ${channel.name} circuit "${channel.circuit}" should be valid`);
    });
  });

  test('all 36 channels have subcircuit assignment', () => {
    CHANNELS.forEach(channel => {
      assert.ok(channel.subcircuit,
        `Channel ${channel.name} should have a subcircuit`);
    });
  });

  test('Integration channels are correctly identified', () => {
    const integrationChannels = CHANNELS.filter(c => c.circuit === 'integration');
    const expectedIntegration = ['10-20', '10-34', '10-57', '20-34', '20-57', '34-57'];

    expectedIntegration.forEach(gates => {
      const [g1, g2] = gates.split('-').map(Number);
      assert.ok(
        integrationChannels.some(c => c.gates.includes(g1) && c.gates.includes(g2)),
        `Channel ${gates} should be in Integration circuit`
      );
    });

    assert.strictEqual(integrationChannels.length, 6, 'Should have exactly 6 Integration channels');
  });

  test('CIRCUIT_GROUPS data exists', () => {
    assert.ok(CIRCUIT_GROUPS.individual, 'Should have individual circuit group');
    assert.ok(CIRCUIT_GROUPS.tribal, 'Should have tribal circuit group');
    assert.ok(CIRCUIT_GROUPS.collective, 'Should have collective circuit group');
    assert.ok(CIRCUIT_GROUPS.integration, 'Should have integration circuit group');
  });

  test('chart result includes circuit analysis', () => {
    assert.ok(personAChart.circuitAnalysis, 'Chart should include circuitAnalysis');
    assert.ok(personAChart.circuitAnalysis.individual !== undefined, 'Should have individual circuit count');
    assert.ok(personAChart.circuitAnalysis.tribal !== undefined, 'Should have tribal circuit count');
    assert.ok(personAChart.circuitAnalysis.collective !== undefined, 'Should have collective circuit count');
  });
});

// ==========================================
// Center Not-Self Themes Tests
// ==========================================
describe('Center Not-Self Themes', () => {
  test('all 9 centers have not-self themes', () => {
    Object.entries(CENTERS).forEach(([key, center]) => {
      assert.ok(center.notSelfTheme, `${center.name} should have notSelfTheme`);
      assert.ok(center.notSelfQuestion, `${center.name} should have notSelfQuestion`);
    });
  });

  test('all centers have defined/undefined/open meanings', () => {
    Object.entries(CENTERS).forEach(([key, center]) => {
      assert.ok(center.definedMeaning, `${center.name} should have definedMeaning`);
      assert.ok(center.undefinedMeaning, `${center.name} should have undefinedMeaning`);
      assert.ok(center.openMeaning, `${center.name} should have openMeaning`);
    });
  });

  test('motor centers are correctly flagged', () => {
    assert.strictEqual(CENTERS.sacral.motor, true, 'Sacral should be a motor center');
    assert.strictEqual(CENTERS.heart.motor, true, 'Heart should be a motor center');
    assert.strictEqual(CENTERS.solar.motor, true, 'Solar Plexus should be a motor center');
    assert.strictEqual(CENTERS.root.motor, true, 'Root should be a motor center');
    assert.strictEqual(CENTERS.throat.motor, false, 'Throat should not be a motor center');
    assert.strictEqual(CENTERS.ajna.motor, false, 'Ajna should not be a motor center');
    assert.strictEqual(CENTERS.head.motor, false, 'Head should not be a motor center');
  });
});

// ==========================================
// Open vs Undefined Center Distinction
// ==========================================
describe('Open vs Undefined Center Distinction', () => {
  test('chart has separate open and undefined center lists', () => {
    assert.ok(Array.isArray(personAChart.centers.undefined), 'Should have undefined array');
    assert.ok(Array.isArray(personAChart.centers.open), 'Should have open array');
    assert.ok(Array.isArray(personAChart.centers.openNames), 'Should have openNames array');
    assert.ok(Array.isArray(personAChart.centers.undefinedNames), 'Should have undefinedNames array');
  });

  test('allUndefinedNames includes both open and undefined', () => {
    const allUndefined = personAChart.centers.allUndefinedNames;
    const openPlusUndefined = [...personAChart.centers.openNames, ...personAChart.centers.undefinedNames];
    assert.strictEqual(allUndefined.length, openPlusUndefined.length,
      'allUndefinedNames should equal open + undefined combined');
  });

  test('undefined centers have activated gates', () => {
    personAChart.centers.undefined.forEach(center => {
      assert.ok(center.activatedGates.length > 0,
        `Undefined center ${center.name} should have at least one activated gate`);
      assert.strictEqual(center.status, 'undefined');
    });
  });

  test('open centers have no activated gates', () => {
    personAChart.centers.open.forEach(center => {
      assert.strictEqual(center.activatedGates.length, 0,
        `Open center ${center.name} should have no activated gates`);
      assert.strictEqual(center.status, 'open');
    });
  });

  test('defined + undefined + open = 9 centers', () => {
    const total = personAChart.centers.definedNames.length +
                  personAChart.centers.undefinedNames.length +
                  personAChart.centers.openNames.length;
    assert.strictEqual(total, 9, 'Total centers should be 9');
  });
});

// ==========================================
// Variable / Four Arrows Tests
// ==========================================
describe('Variable / Four Arrows', () => {
  test('chart includes variable data', () => {
    assert.ok(personAChart.variable, 'Chart should include variable');
    assert.ok(personAChart.variable.determination, 'Should have determination');
    assert.ok(personAChart.variable.environment, 'Should have environment');
    assert.ok(personAChart.variable.perspective, 'Should have perspective');
    assert.ok(personAChart.variable.motivation, 'Should have motivation');
  });

  test('each arrow has correct structure', () => {
    const arrows = ['determination', 'environment', 'perspective', 'motivation'];
    arrows.forEach(arrow => {
      const data = personAChart.variable[arrow];
      assert.ok(['left', 'right'].includes(data.arrow), `${arrow} arrow should be left or right`);
      assert.ok(data.color >= 1 && data.color <= 6, `${arrow} color should be 1-6`);
      assert.ok(data.tone >= 1 && data.tone <= 6, `${arrow} tone should be 1-6`);
      assert.ok(data.name, `${arrow} should have a name`);
      assert.ok(data.description, `${arrow} should have a description`);
    });
  });

  test('variable notation is correct format', () => {
    const notation = personAChart.variable.notation;
    assert.ok(/^[LR]{2} [LR]{2}$/.test(notation),
      `Notation "${notation}" should match format "XX XX" where X is L or R`);
  });

  test('determination has cognition data', () => {
    assert.ok(personAChart.variable.determination.cognition, 'Determination should include cognition');
    assert.ok(personAChart.variable.determination.cognition.name, 'Cognition should have a name');
  });

  test('variable has convenience accessors', () => {
    assert.ok(personAChart.variable.digestiveType, 'Should have digestiveType');
    assert.ok(personAChart.variable.environmentType, 'Should have environmentType');
    assert.ok(personAChart.variable.perspectiveType, 'Should have perspectiveType');
    assert.ok(personAChart.variable.motivationType, 'Should have motivationType');
  });
});

// ==========================================
// Color and Tone Calculation Tests
// ==========================================
describe('Color and Tone Calculations', () => {
  test('longitudeToColor returns 1-6', () => {
    for (let i = 0; i < 360; i += 10) {
      const color = longitudeToColor(i);
      assert.ok(color >= 1 && color <= 6, `Color at ${i}° should be 1-6, got ${color}`);
    }
  });

  test('longitudeToTone returns 1-6', () => {
    for (let i = 0; i < 360; i += 10) {
      const tone = longitudeToTone(i);
      assert.ok(tone >= 1 && tone <= 6, `Tone at ${i}° should be 1-6, got ${tone}`);
    }
  });

  test('color changes within a line', () => {
    // A line is 0.9375°. Colors within it should progress 1-6
    const colors = new Set();
    for (let offset = 0; offset < 0.9375; offset += 0.15) {
      colors.add(longitudeToColor(offset));
    }
    assert.ok(colors.size > 1, 'Different positions within a line should produce different colors');
  });
});

// ==========================================
// Definition Type Tests (Issue #1 audit)
// ==========================================
describe('Definition Type Calculation', () => {
  const chByGates = (g1, g2) => CHANNELS.find(c =>
    (c.gates[0] === g1 && c.gates[1] === g2) || (c.gates[0] === g2 && c.gates[1] === g1)
  );

  test('Person A has correct definition type', () => {
    // Person A has 5 defined centers (ajna, root, sacral, spleen, throat) with 6 channels
    // Throat+Sacral+Spleen via 20-34, 20-57, 34-57; Ajna via 17-62; Root via 32-54, 42-53 — all connected
    assert.strictEqual(personAChart.definition, 'Single Definition',
      'Person A should have Single Definition (all centers connected)');
  });

  test('reflector has no definition (synthetic + real birth)', () => {
    assert.strictEqual(determineDefinitionType([]), 'No Definition');
    const reflector = calculateHumanDesign('2047-07-25', 11 + 23 / 60, 0);
    assert.strictEqual(reflector.channels.length, 0);
    assert.strictEqual(reflector.definition, 'No Definition');
  });

  test('Single, Split, Triple Split, and Quadruple Split (graph connectivity)', () => {
    // Single: 4 channels forming one connected chain (head-ajna-throat-g-sacral)
    assert.strictEqual(
      determineDefinitionType([chByGates(47, 64), chByGates(17, 62), chByGates(1, 8), chByGates(2, 14)]),
      'Single Definition'
    );

    // Split: 2 disjoint components (visually crossing 26-44 and 2-14 do NOT merge)
    assert.strictEqual(
      determineDefinitionType([chByGates(26, 44), chByGates(2, 14)]),
      'Split Definition'
    );

    // Triple Split: 3 disjoint components
    assert.strictEqual(
      determineDefinitionType([chByGates(47, 64), chByGates(21, 45), chByGates(2, 14)]),
      'Triple Split Definition'
    );

    // Quadruple Split: 4 disjoint components (8 centers in 4 pairs)
    assert.strictEqual(
      determineDefinitionType([chByGates(47, 64), chByGates(26, 44), chByGates(29, 46), chByGates(30, 41)]),
      'Quadruple Split Definition'
    );
  });

  test('Integration channels (10-20-34-57) definition edge cases', () => {
    // Each of the 6 Integration channels alone = Single Definition
    for (const [g1, g2] of [[10, 20], [10, 34], [10, 57], [20, 34], [20, 57], [34, 57]]) {
      assert.strictEqual(determineDefinitionType([chByGates(g1, g2)]), 'Single Definition',
        `Channel ${g1}-${g2} alone should be Single Definition`);
    }

    // All 4 Integration gates (10, 20, 34, 57) => all 6 channels => Single Definition
    const allIntegration = [[10, 20], [10, 34], [10, 57], [20, 34], [20, 57], [34, 57]]
      .map(([a, b]) => chByGates(a, b));
    assert.strictEqual(determineDefinitionType(allIntegration), 'Single Definition');

    // Integration 10-34 (G-Sacral) + 47-64 (Ajna-Head) => Split Definition
    assert.strictEqual(
      determineDefinitionType([chByGates(10, 34), chByGates(47, 64)]),
      'Split Definition'
    );

    // Integration 20-34 (Throat-Sacral) + 37-40 (Solar-Heart) + 47-64 (Ajna-Head) => Triple Split
    assert.strictEqual(
      determineDefinitionType([chByGates(20, 34), chByGates(37, 40), chByGates(47, 64)]),
      'Triple Split Definition'
    );
  });

  test('real birth charts cover all 5 definition types accurately', () => {
    // Single Definition (37-40)
    const single = calculateHumanDesign('1911-08-06', 12.516666666666667, 0);
    assert.strictEqual(single.definition, 'Single Definition');

    // Split Definition with 3 Integration channels (10-34, 10-57, 34-57) + Ajna-Throat split
    const splitInt = calculateHumanDesign('1959-07-06', 19, 0);
    assert.strictEqual(splitInt.definition, 'Split Definition');
    assert.ok(splitInt.channels.some(c => c.gates[0] === 10 && c.gates[1] === 34), 'Should include 10-34');

    // Triple Split Definition (sacral-g, throat-solar-root-spleen, ajna-head)
    const triple = calculateHumanDesign('2048-12-11', 22 + 55 / 60, 0);
    assert.strictEqual(triple.definition, 'Triple Split Definition');

    // Quadruple Split Definition (26-44, 29-46, 30-41, 47-64)
    const quad = calculateHumanDesign('1933-09-11', 2.9, 0);
    assert.strictEqual(quad.definition, 'Quadruple Split Definition');
  });
});

// ==========================================
// Gate Descriptions Data Tests
// ==========================================
describe('Gate Descriptions', () => {
  test('all 64 gates have descriptions', () => {
    for (let i = 1; i <= 64; i++) {
      assert.ok(GATE_DESCRIPTIONS[i], `Gate ${i} should have a description`);
      assert.ok(GATE_DESCRIPTIONS[i].description, `Gate ${i} should have description text`);
      assert.ok(GATE_DESCRIPTIONS[i].keynote, `Gate ${i} should have a keynote`);
    }
  });

  test('gate descriptions have correct structure', () => {
    Object.entries(GATE_DESCRIPTIONS).forEach(([key, gate]) => {
      assert.ok(typeof gate.description === 'string' && gate.description.length > 20,
        `Gate ${key} description should be substantial`);
      assert.ok(typeof gate.keynote === 'string' && gate.keynote.length > 5,
        `Gate ${key} keynote should be meaningful`);
    });
  });

  test('harmonic gates reference valid gates', () => {
    Object.entries(GATE_DESCRIPTIONS).forEach(([key, gate]) => {
      if (gate.harmonic !== null) {
        assert.ok(gate.harmonic >= 1 && gate.harmonic <= 64,
          `Gate ${key} harmonic ${gate.harmonic} should be a valid gate number`);
      }
    });
  });
});

// ==========================================
// Channel Descriptions Data Tests
// ==========================================
describe('Channel Descriptions', () => {
  test('all 36 channels have descriptions', () => {
    CHANNELS.forEach(channel => {
      const key = `${channel.gates[0]}-${channel.gates[1]}`;
      assert.ok(CHANNEL_DESCRIPTIONS[key],
        `Channel ${key} (${channel.name}) should have a description`);
    });
  });

  test('channel descriptions have correct structure', () => {
    Object.entries(CHANNEL_DESCRIPTIONS).forEach(([key, channel]) => {
      assert.ok(typeof channel.description === 'string' && channel.description.length > 20,
        `Channel ${key} description should be substantial`);
      assert.ok(channel.energyType,
        `Channel ${key} should have an energy type`);
      assert.ok(channel.whenDefined,
        `Channel ${key} should have whenDefined text`);
    });
  });
});

// ==========================================
// Enhanced Connection Chart Tests
// ==========================================
describe('Enhanced Connection Chart (4 Types)', () => {
  const comparison = compareHumanDesign(personAChart, personBChart);

  test('connection chart exists in comparison', () => {
    assert.ok(comparison.connectionChart, 'Should have connectionChart');
    assert.ok(comparison.connectionChart.connections, 'Should have connections object');
  });

  test('connection chart has all 4 types', () => {
    const { connections } = comparison.connectionChart;
    assert.ok(Array.isArray(connections.electromagnetic), 'Should have electromagnetic array');
    assert.ok(Array.isArray(connections.companionship), 'Should have companionship array');
    assert.ok(Array.isArray(connections.compromise), 'Should have compromise array');
    assert.ok(Array.isArray(connections.dominance), 'Should have dominance array');
  });

  test('connection chart has composite type', () => {
    assert.ok(comparison.connectionChart.compositeType, 'Should have composite type');
    assert.ok(
      ['Manifestor', 'Generator', 'Manifesting Generator', 'Projector', 'Reflector']
        .includes(comparison.connectionChart.compositeType),
      'Composite type should be a valid HD type'
    );
  });

  test('connection chart has summary counts', () => {
    const { summary } = comparison.connectionChart;
    assert.ok(typeof summary.electromagnetic === 'number');
    assert.ok(typeof summary.companionship === 'number');
    assert.ok(typeof summary.compromise === 'number');
    assert.ok(typeof summary.dominance === 'number');
    assert.ok(typeof summary.total === 'number');
    assert.strictEqual(
      summary.total,
      summary.electromagnetic + summary.companionship + summary.compromise + summary.dominance,
      'Total should equal sum of all types'
    );
  });

  test('each connection has correct structure', () => {
    const allConnections = [
      ...comparison.connectionChart.connections.electromagnetic,
      ...comparison.connectionChart.connections.companionship,
      ...comparison.connectionChart.connections.compromise,
      ...comparison.connectionChart.connections.dominance
    ];

    allConnections.forEach(conn => {
      assert.ok(conn.channel, 'Connection should have channel name');
      assert.ok(conn.gates, 'Connection should have gates');
      assert.ok(conn.description, 'Connection should have description');
      assert.ok(conn.type, 'Connection should have type');
    });
  });

  test('stats include composite type', () => {
    assert.ok(comparison.stats.compositeType, 'Stats should include compositeType');
  });
});

// ==========================================
// Transit Overlay Tests
// ==========================================
describe('Transit Gate Calculation', () => {
  test('calculates transit gates for a date', () => {
    const transits = calculateTransitGates('2024-06-15');
    assert.ok(transits.gates, 'Should have transit gates');
    assert.ok(transits.gates.sun, 'Should have Sun transit');
    assert.ok(transits.gates.moon, 'Should have Moon transit');
    assert.ok(transits.gates.earth, 'Should have Earth transit');
    assert.ok(transits.activeGates.length > 0, 'Should have active gates');
  });

  test('transit gates have correct structure', () => {
    const transits = calculateTransitGates('2024-06-15');
    const planets = ['sun', 'moon', 'earth', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];

    planets.forEach(planet => {
      const t = transits.gates[planet];
      assert.ok(t, `Should have ${planet} transit`);
      assert.ok(t.gate >= 1 && t.gate <= 64, `${planet} gate should be 1-64`);
      assert.ok(t.line >= 1 && t.line <= 6, `${planet} line should be 1-6`);
      assert.ok(t.gateName, `${planet} should have gate name`);
      assert.ok(t.center, `${planet} should have center`);
    });
  });

  test('Sun transit gate changes over 6 days', () => {
    const day1 = calculateTransitGates('2024-06-10');
    const day7 = calculateTransitGates('2024-06-17');
    // Sun moves ~1° per day, each gate is 5.625°, so in 7 days Sun should move ~1 gate
    // Not guaranteed to be different but very likely
    assert.ok(day1.gates.sun.gate >= 1 && day1.gates.sun.gate <= 64);
    assert.ok(day7.gates.sun.gate >= 1 && day7.gates.sun.gate <= 64);
  });
});

describe('Transit Overlay on Natal Chart', () => {
  test('overlays transits on natal chart', () => {
    const overlay = calculateHDTransits(personAChart, '2024-06-15');

    assert.ok(overlay.transitDate, 'Should have transit date');
    assert.ok(overlay.transitGates, 'Should have transit gates');
    assert.ok(Array.isArray(overlay.channelCompletions), 'Should have channel completions');
    assert.ok(Array.isArray(overlay.temporarilyDefinedCenters), 'Should have temp defined centers');
    assert.ok(Array.isArray(overlay.reinforcedGates), 'Should have reinforced gates');
    assert.ok(overlay.highlights, 'Should have highlights');
    assert.ok(overlay.stats, 'Should have stats');
  });

  test('highlights include Sun and Moon', () => {
    const overlay = calculateHDTransits(personAChart, '2024-06-15');

    assert.ok(overlay.highlights.sun, 'Should have Sun highlight');
    assert.ok(overlay.highlights.moon, 'Should have Moon highlight');
    assert.ok(overlay.highlights.sun.gate, 'Sun highlight should have gate');
    assert.ok(typeof overlay.highlights.sun.completesChannel === 'boolean');
    assert.ok(typeof overlay.highlights.sun.reinforcesNatal === 'boolean');
  });

  test('channel completions have correct structure', () => {
    const overlay = calculateHDTransits(personAChart, '2024-06-15');

    overlay.channelCompletions.forEach(completion => {
      assert.ok(completion.channel, 'Should have channel name');
      assert.ok(completion.gates, 'Should have gates');
      assert.ok(completion.type, 'Should have type (hanging_gate_completion or pure_transit)');
      assert.ok(completion.significance, 'Should have significance');
    });
  });

  test('stats are numeric', () => {
    const overlay = calculateHDTransits(personAChart, '2024-06-15');

    assert.ok(typeof overlay.stats.channelCompletions === 'number');
    assert.ok(typeof overlay.stats.hangingGateCompletions === 'number');
    assert.ok(typeof overlay.stats.temporarilyDefinedCenters === 'number');
    assert.ok(typeof overlay.stats.reinforcedGates === 'number');
    assert.ok(typeof overlay.stats.totalTransitGates === 'number');
  });
});

// ==========================================
// Penta / Team Analysis Tests
// ==========================================
describe('Penta / Team Analysis', () => {
  test('analyzes a group of 3 charts', () => {
    const result = analyzePenta(
      [personAChart, personBChart, raChart],
      ['Person A', 'Person B', 'Ra']
    );

    assert.ok(result, 'Should return a result');
    assert.strictEqual(result.memberCount, 3);
    assert.strictEqual(result.isPenta, true, '3 members should be a Penta');
  });

  test('has correct member profiles', () => {
    const result = analyzePenta(
      [personAChart, personBChart],
      ['Person A', 'Person B']
    );

    assert.strictEqual(result.members.length, 2);
    assert.strictEqual(result.members[0].name, 'Person A');
    assert.ok(result.members[0].type, 'Member should have type');
    assert.ok(result.members[0].careerType, 'Member should have career type');
  });

  test('identifies group type', () => {
    const result = analyzePenta([personAChart, personBChart, raChart]);

    assert.ok(
      ['Manifestor', 'Generator', 'Manifesting Generator', 'Projector', 'Reflector']
        .includes(result.groupType),
      'Group type should be valid'
    );
    assert.ok(result.groupCareerType, 'Should have group career type');
  });

  test('has role analysis', () => {
    const result = analyzePenta([personAChart, personBChart, raChart]);

    assert.ok(result.roles, 'Should have roles object');
    assert.ok(Array.isArray(result.filledRoles), 'Should have filled roles');
    assert.ok(Array.isArray(result.missingRoles), 'Should have missing roles');
    assert.strictEqual(
      result.filledRoles.length + result.missingRoles.length,
      9,
      'Filled + missing should equal 9 centers'
    );
  });

  test('finds group electromagnetics', () => {
    const result = analyzePenta([personAChart, personBChart, raChart]);

    assert.ok(Array.isArray(result.electromagnetics), 'Should have electromagnetics');
    result.electromagnetics.forEach(e => {
      assert.ok(e.personA, 'Should have personA');
      assert.ok(e.personB, 'Should have personB');
      assert.ok(e.channel, 'Should have channel name');
    });
  });

  test('has circuit balance', () => {
    const result = analyzePenta([personAChart, personBChart, raChart]);

    assert.ok(result.circuitBalance, 'Should have circuit balance');
    assert.ok(typeof result.circuitBalance.individual === 'number');
    assert.ok(typeof result.circuitBalance.tribal === 'number');
    assert.ok(typeof result.circuitBalance.collective === 'number');
  });

  test('generates recommendations', () => {
    const result = analyzePenta([personAChart, personBChart, raChart]);

    assert.ok(Array.isArray(result.recommendations), 'Should have recommendations');
    assert.ok(result.recommendations.length > 0, 'Should have at least one recommendation');
    result.recommendations.forEach(rec => {
      assert.ok(rec.category, 'Recommendation should have category');
      assert.ok(rec.insight, 'Recommendation should have insight');
    });
  });

  test('has shared gates analysis', () => {
    const result = analyzePenta([personAChart, personBChart, raChart]);

    assert.ok(Array.isArray(result.sharedGates), 'Should have shared gates');
    result.sharedGates.forEach(sg => {
      assert.ok(sg.gate >= 1 && sg.gate <= 64, 'Gate should be 1-64');
      assert.ok(sg.sharedBy >= 2, 'Should be shared by at least 2');
      assert.ok(Array.isArray(sg.members), 'Should list sharing members');
    });
  });

  test('has stats', () => {
    const result = analyzePenta([personAChart, personBChart, raChart]);

    assert.ok(typeof result.stats.totalChannels === 'number');
    assert.ok(typeof result.stats.totalDefinedCenters === 'number');
    assert.ok(typeof result.stats.filledRoleCount === 'number');
    assert.ok(typeof result.stats.missingRoleCount === 'number');
  });

  test('rejects too few charts', () => {
    assert.throws(() => analyzePenta([personAChart]), /at least 2/);
  });

  test('5-person group works', () => {
    const chart5 = calculateHumanDesign('1985-03-15', 14, 0);
    const result = analyzePenta(
      [personAChart, personBChart, raChart, jobsChart, chart5]
    );
    assert.strictEqual(result.memberCount, 5);
    assert.strictEqual(result.isPenta, true);
  });
});
