/**
 * Optional Gene Keys Descriptive Labels (Opt-In Only)
 *
 * ATTRIBUTION & LICENSE CARVE-OUT:
 * The 192 Shadow / Gift / Siddhi spectrum words (`GENE_KEY_SPECTRUM`) and
 * 21 Codon Ring names (`CODON_RING_LABELS`) below are the terminology of
 * Richard Rudd / Gene Keys Publishing Ltd (https://genekeys.com).
 * Gene Keys® is a registered trademark of Gene Keys Publishing Ltd.
 *
 * These label tables are included solely for opt-in descriptive reference
 * (`{ labels: true }`) and are EXCLUDED from the MIT License (see NOTICE).
 * NatalEngine is not affiliated with or endorsed by Gene Keys Publishing Ltd.
 */

export const GENE_KEYS_LABELS_CREDIT =
  'Gene Keys terminology (Shadow, Gift, Siddhi spectrum keywords and Codon Ring names) © Richard Rudd / Gene Keys Publishing Ltd (https://genekeys.com). Excluded from the MIT license (see NOTICE).';

/**
 * 64 Shadow / Gift / Siddhi triads keyed by gate/key number (1–64).
 * Source: Gene Keys by Richard Rudd (UK spelling).
 */
export const GENE_KEY_SPECTRUM = {
  1: ['Entropy', 'Freshness', 'Beauty'],
  2: ['Dislocation', 'Orientation', 'Unity'],
  3: ['Chaos', 'Innovation', 'Innocence'],
  4: ['Intolerance', 'Understanding', 'Forgiveness'],
  5: ['Impatience', 'Patience', 'Timelessness'],
  6: ['Conflict', 'Diplomacy', 'Peace'],
  7: ['Division', 'Guidance', 'Virtue'],
  8: ['Mediocrity', 'Style', 'Exquisiteness'],
  9: ['Inertia', 'Determination', 'Invincibility'],
  10: ['Self-Obsession', 'Naturalness', 'Being'],
  11: ['Obscurity', 'Idealism', 'Light'],
  12: ['Vanity', 'Discrimination', 'Purity'],
  13: ['Discord', 'Discernment', 'Empathy'],
  14: ['Compromise', 'Competence', 'Bounteousness'],
  15: ['Dullness', 'Magnetism', 'Florescence'],
  16: ['Indifference', 'Versatility', 'Mastery'],
  17: ['Opinion', 'Far-Sightedness', 'Omniscience'],
  18: ['Judgement', 'Integrity', 'Perfection'],
  19: ['Co-Dependence', 'Sensitivity', 'Sacrifice'],
  20: ['Superficiality', 'Self-Assurance', 'Presence'],
  21: ['Control', 'Authority', 'Valour'],
  22: ['Dishonour', 'Graciousness', 'Grace'],
  23: ['Complexity', 'Simplicity', 'Quintessence'],
  24: ['Addiction', 'Invention', 'Silence'],
  25: ['Constriction', 'Acceptance', 'Universal Love'],
  26: ['Pride', 'Artfulness', 'Invisibility'],
  27: ['Selfishness', 'Altruism', 'Selflessness'],
  28: ['Purposelessness', 'Totality', 'Immortality'],
  29: ['Half-Heartedness', 'Commitment', 'Devotion'],
  30: ['Desire', 'Lightness', 'Rapture'],
  31: ['Arrogance', 'Leadership', 'Humility'],
  32: ['Failure', 'Preservation', 'Veneration'],
  33: ['Forgetting', 'Mindfulness', 'Revelation'],
  34: ['Force', 'Strength', 'Majesty'],
  35: ['Hunger', 'Adventure', 'Boundlessness'],
  36: ['Turbulence', 'Humanity', 'Compassion'],
  37: ['Weakness', 'Equality', 'Tenderness'],
  38: ['Struggle', 'Perseverance', 'Honour'],
  39: ['Provocation', 'Dynamism', 'Liberation'],
  40: ['Exhaustion', 'Resolve', 'Divine Will'],
  41: ['Fantasy', 'Anticipation', 'Emanation'],
  42: ['Expectation', 'Detachment', 'Celebration'],
  43: ['Deafness', 'Insight', 'Epiphany'],
  44: ['Interference', 'Teamwork', 'Synarchy'],
  45: ['Dominance', 'Synergy', 'Communion'],
  46: ['Seriousness', 'Delight', 'Ecstasy'],
  47: ['Oppression', 'Transmutation', 'Transfiguration'],
  48: ['Inadequacy', 'Resourcefulness', 'Wisdom'],
  49: ['Reaction', 'Revolution', 'Rebirth'],
  50: ['Corruption', 'Equilibrium', 'Harmony'],
  51: ['Agitation', 'Initiative', 'Awakening'],
  52: ['Stress', 'Restraint', 'Stillness'],
  53: ['Immaturity', 'Expansion', 'Superabundance'],
  54: ['Greed', 'Aspiration', 'Ascension'],
  55: ['Victimisation', 'Freedom', 'Freedom'],
  56: ['Distraction', 'Enrichment', 'Intoxication'],
  57: ['Unease', 'Intuition', 'Clarity'],
  58: ['Dissatisfaction', 'Vitality', 'Bliss'],
  59: ['Dishonesty', 'Intimacy', 'Transparency'],
  60: ['Limitation', 'Realism', 'Justice'],
  61: ['Psychosis', 'Inspiration', 'Sanctity'],
  62: ['Intellect', 'Precision', 'Impeccability'],
  63: ['Doubt', 'Inquiry', 'Truth'],
  64: ['Confusion', 'Imagination', 'Illumination']
};

/**
 * 21 Codon Ring descriptive names keyed by amino-acid ring id.
 * Source: Gene Keys by Richard Rudd (https://genekeys.com/resource/codon-rings/).
 */
export const CODON_RING_LABELS = {
  glycine: 'Ring of Alchemy',
  asparagine: 'Ring of Destiny',
  proline: 'Ring of Divinity',
  lysine: 'Ring of Fire',
  isoleucine: 'Ring of Gaia',
  arginine: 'Ring of Humanity',
  'glutamic-acid': 'Ring of the Illuminati',
  'aspartic-acid': 'Ring of Illusion',
  leucine: 'Ring of Life and Death',
  threonine: 'Ring of Light',
  alanine: 'Ring of Matter',
  tryptophan: 'Ring of Miracles',
  tyrosine: 'Ring of No Return',
  methionine: 'Ring of Origin',
  cysteine: 'Ring of Prosperity',
  glutamine: 'Ring of Purification',
  serine: 'Ring of Seeking',
  stop: 'Ring of Trials',
  valine: 'Ring of Union',
  phenylalanine: 'Ring of Water',
  histidine: 'Ring of Whirlwind'
};

export default {
  GENE_KEYS_LABELS_CREDIT,
  GENE_KEY_SPECTRUM,
  CODON_RING_LABELS
};
