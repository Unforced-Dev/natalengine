/**
 * Structural Gene Keys Reference Metadata (IP-Clean as of 1.8.0)
 *
 * As of natalengine 1.8.0, the 64 AI-generated Gene Keys prose paragraphs
 * previously shipped in this file have been removed for IP hygiene and
 * compliance with genekeys.com Terms & Conditions (§22).
 *
 * Each entry provides neutral structural metadata only:
 * - `key`: 1–64
 * - `hexagram`: I Ching hexagram number (1–64)
 * - `programmingPartner`: wheel-opposite key (+180° on the 64-gate mandala)
 * - `codonRingId`: biochemical amino-acid codon group id
 * - `aminoAcid`: amino acid / terminator name
 * - `url`: reference link to https://genekeys.com/gene-key-N/
 *
 * For public-domain I Ching commentary, use `HEXAGRAM_DESCRIPTIONS`
 * (`natalengine/hexagram-descriptions`).
 * For opt-in descriptive spectrum keywords (credited to Richard Rudd / Gene Keys
 * Publishing Ltd, excluded from MIT), pass `{ labels: true }` to `calculateGeneKeys`.
 */

import { CODON_RINGS, PROGRAMMING_PARTNERS } from '../calculators/humandesign.js';

const ringByGate = new Map();
for (const ring of Object.values(CODON_RINGS)) {
  for (const gate of ring.gates) {
    ringByGate.set(gate, ring);
  }
}

export const GENE_KEY_DESCRIPTIONS = {};

for (let key = 1; key <= 64; key++) {
  const ring = ringByGate.get(key);
  GENE_KEY_DESCRIPTIONS[key] = {
    key,
    hexagram: key,
    programmingPartner: PROGRAMMING_PARTNERS[key],
    codonRingId: ring?.id ?? null,
    aminoAcid: ring?.aminoAcid ?? null,
    url: `https://genekeys.com/gene-key-${key}/`
  };
}

export default GENE_KEY_DESCRIPTIONS;
