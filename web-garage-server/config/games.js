/**
 * Server-authoritative game registry (15 games: 6 shared + 3 per band).
 * Points, pass/star thresholds, and scoreFraction are computed exclusively on the server.
 * timeTaken is intentionally ignored for scoring, pass/fail, and star ratings.
 */
const MAX_LEVEL = 5;

const PROGRESSION_THRESHOLDS = Object.freeze({
  pass: 0.70,
  twoStars: 0.85,
  threeStars: 0.95,
});

const LEVEL_BONUS_POINTS = Object.freeze({
  1: 10,
  2: 15,
  3: 20,
  4: 25,
  5: 35,
});

function clampFraction(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function computeStars(scoreFraction) {
  const f = clampFraction(scoreFraction);
  if (f >= PROGRESSION_THRESHOLDS.threeStars) return 3;
  if (f >= PROGRESSION_THRESHOLDS.twoStars) return 2;
  if (f >= PROGRESSION_THRESHOLDS.pass) return 1;
  return 0;
}

const DEFAULT_LADDER_META = [
  { level: 1, title: 'Level 1: Basics', summary: 'Core concepts with gentle constraints' },
  { level: 2, title: 'Level 2: Applied', summary: 'Broader choices and trade-offs' },
  { level: 3, title: 'Level 3: Complex', summary: 'Linked systems and tighter limits' },
  { level: 4, title: 'Level 4: Challenge', summary: 'Multi-factor scenarios and nuances' },
  { level: 5, title: 'Level 5: Mastery', summary: 'Full-complexity scenario with strict constraints' },
];

function buildLevelConfigs(bands, perLevelOverrides = {}) {
  const out = {};
  for (const band of bands) {
    out[band] = {};
    for (let level = 1; level <= MAX_LEVEL; level += 1) {
      const base = DEFAULT_LADDER_META[level - 1];
      const override = perLevelOverrides[level] || {};
      out[band][level] = {
        level,
        band,
        title: override.title || base.title,
        summary: override.summary || base.summary,
        params: {
          ...(override.params || {}),
          ...((override.byBand && override.byBand[band]) || {}),
        },
      };
    }
  }
  return out;
}

const games = [
  {
    id: 'eco-quiz',
    title: 'Eco Quiz',
    bands: ['explorer', 'achiever', 'innovator'],
    topic: 'climate',
    maxPoints: 50,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['explorer', 'achiever', 'innovator'], {
      1: { title: 'Level 1: Warm-Up', summary: 'Easy foundational questions', params: { difficulties: [1], questionCount: 10 } },
      2: { title: 'Level 2: Mixed Recall', summary: 'Easy and medium questions', params: { difficulties: [1, 2], questionCount: 10 } },
      3: { title: 'Level 3: Two-Lives Mix', summary: 'Mixed topics with 2 lives', params: { difficulties: [1, 2], questionCount: 10, lives: 2 } },
      4: { title: 'Level 4: Scenarios', summary: 'Applied medium-hard scenarios', params: { difficulties: [2, 3], questionCount: 10 } },
      5: { title: 'Level 5: Mastery', summary: 'Hardest question set, no hints', params: { difficulties: [2, 3], questionCount: 10, hintsAllowed: false } },
    }),
    scoreFraction: ({ correct = 0, total = 0 }) => {
      if (total <= 0) return 0;
      return clampFraction(correct / total);
    },
    scoring: ({ correct = 0, total = 0, mode = 'practice' }) => {
      if (total <= 0) return 0;
      const accuracy = correct / total;
      const modeMax = mode === 'daily' ? 30 : 50;
      return Math.round(modeMax * accuracy);
    },
  },
  {
    id: 'waste-sorting-sprint',
    title: 'Waste Sorting Sprint',
    bands: ['explorer', 'achiever', 'innovator'],
    topic: 'waste',
    maxPoints: 40,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['explorer', 'achiever', 'innovator'], {
      1: { title: 'Level 1: 3 Obvious Bins', summary: 'Clear everyday sorting items', params: { roundSize: 8 } },
      2: { title: 'Level 2: More Bins', summary: 'Expanded stream categories', params: { roundSize: 10 } },
      3: { title: 'Level 3: Tricky Items', summary: 'Multi-layer packs and e-waste items', params: { roundSize: 10 } },
      4: { title: 'Level 4: Clean vs Dirty', summary: 'Contamination rules matter', params: { roundSize: 10, checkCondition: true } },
      5: { title: 'Level 5: Local Streams', summary: 'Mixed streams with strict sorting rules', params: { roundSize: 10, checkCondition: true } },
    }),
    scoreFraction: ({ correct = 0, total = 0 }) => {
      if (total <= 0) return 0;
      return clampFraction(correct / total);
    },
    scoring: ({ correct = 0, total = 0 }) => {
      if (total <= 0) return 0;
      const accuracy = correct / total;
      return Math.round(40 * accuracy);
    },
  },
  {
    id: 'headline-2050',
    title: 'Headline 2050',
    bands: ['explorer', 'achiever', 'innovator'],
    topic: 'climate',
    maxPoints: 60,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['explorer', 'achiever', 'innovator'], {
      1: { title: 'Level 1: Town Scale', summary: '15 policy cards at local town scale', params: { cardCount: 15 } },
      2: { title: 'Level 2: District Scale', summary: '20 policy cards across district systems', params: { cardCount: 20 } },
      3: { title: 'Level 3: Delayed Ripples', summary: '22 cards with stronger delayed effects', params: { cardCount: 22 } },
      4: { title: 'Level 4: Coupled Crises', summary: '25 cards with coupled climate/water shocks', params: { cardCount: 25 } },
      5: { title: 'Level 5: National Horizon', summary: '25 cards with a tighter healthy meter band', params: { cardCount: 25, healthyMin: 40, healthyMax: 70 } },
    }),
    scoreFraction: (args) => {
      const {
        yearsReached = 0,
        totalCards = 25,
        healthyMetersCount = 0,
        reflectionCorrect = false,
        multisolveCount = 0,
      } = args || {};
      const survivalRatio = totalCards > 0 ? Math.min(1, yearsReached / totalCards) : 0;
      const balanceRatio = Math.min(1, healthyMetersCount / 4);
      const survivalBalancePts = 24 * (0.5 * survivalRatio + 0.5 * balanceRatio);
      const reflectionPts = reflectionCorrect ? 18 : 0;
      const multisolvePts = 18 * Math.min(1, multisolveCount / 8);
      return clampFraction((survivalBalancePts + reflectionPts + multisolvePts) / 60);
    },
    scoring: ({
      yearsReached = 0,
      totalCards = 25,
      healthyMetersCount = 0,
      reflectionCorrect = false,
      multisolveCount = 0,
    }) => {
      const survivalRatio = totalCards > 0 ? Math.min(1, yearsReached / totalCards) : 0;
      const balanceRatio = Math.min(1, healthyMetersCount / 4);
      const survivalBalancePts = 24 * (0.5 * survivalRatio + 0.5 * balanceRatio);
      const reflectionPts = reflectionCorrect ? 18 : 0;
      const multisolvePts = 18 * Math.min(1, multisolveCount / 8);
      return Math.min(60, Math.round(survivalBalancePts + reflectionPts + multisolvePts));
    },
  },
  {
    id: 'greenwash-buster',
    title: 'Greenwash Buster',
    bands: ['achiever'],
    topic: 'sustainable-living',
    maxPoints: 40,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['achiever'], {
      1: { title: 'Level 1: Obvious Claims', summary: 'Spot glaring greenwashing claims', params: { caseCount: 5, maxEvidencePerCase: 3 } },
      2: { title: 'Level 2: Vague Wording', summary: 'Analyze unverified eco-buzzwords', params: { caseCount: 5, maxEvidencePerCase: 3 } },
      3: { title: 'Level 3: Hidden Trade-offs', summary: 'Uncover omitted lifecycle harms', params: { caseCount: 5, maxEvidencePerCase: 3 } },
      4: { title: 'Level 4: True but Trivial', summary: 'Catch irrelevant minor facts', params: { caseCount: 5, maxEvidencePerCase: 3 } },
      5: { title: 'Level 5: Real vs Fake Labels', summary: 'Mixed real certifications, max 2 evidence cards', params: { caseCount: 5, maxEvidencePerCase: 2 } },
    }),
    scoreFraction: ({ cases = [] }) => {
      if (!Array.isArray(cases) || cases.length === 0) return 0;
      const perCaseMax = 1 / cases.length;
      let totalFrac = 0;
      for (const c of cases) {
        const verdictPart = c.verdictCorrect ? perCaseMax * 0.5 : 0;
        const reasonPart = c.reasonCorrect ? perCaseMax * 0.3 : 0;
        const efficientEvidence =
          c.verdictCorrect && c.openedCount >= 1 && c.openedCount <= 3;
        const evidencePart = efficientEvidence ? perCaseMax * 0.2 : 0;
        totalFrac += verdictPart + reasonPart + evidencePart;
      }
      return clampFraction(totalFrac);
    },
    scoring: ({ cases = [] }) => {
      if (!Array.isArray(cases) || cases.length === 0) return 0;
      const perCaseMax = 40 / cases.length;
      let totalScore = 0;
      for (const c of cases) {
        const verdictPts = c.verdictCorrect ? perCaseMax * 0.5 : 0;
        const reasonPts = c.reasonCorrect ? perCaseMax * 0.3 : 0;
        const efficientEvidence =
          c.verdictCorrect && c.openedCount >= 1 && c.openedCount <= 3;
        const evidencePts = efficientEvidence ? perCaseMax * 0.2 : 0;
        totalScore += verdictPts + reasonPts + evidencePts;
      }
      return Math.min(40, Math.round(totalScore));
    },
  },
  {
    id: 'eco-match',
    title: 'Eco Match',
    bands: ['explorer'],
    topic: 'biodiversity',
    maxPoints: 35,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['explorer'], {
      1: { title: 'Level 1: 6 Pairs', summary: 'Direct 6-pair ecological matching', params: { pairLimit: 6 } },
      2: { title: 'Level 2: 8 Definitions', summary: '8 pairs with concept definitions', params: { pairLimit: 8 } },
      3: { title: 'Level 3: Habitat & Threat', summary: 'Connect habitats to real threats', params: { pairLimit: 8 } },
      4: { title: 'Level 4: Cause & Solution', summary: 'Match environmental problems to fixes', params: { pairLimit: 8 } },
      5: { title: 'Level 5: Memory Challenge', summary: 'Mixed packs with memory challenge', params: { pairLimit: 10 } },
    }),
    scoreFraction: ({ totalPairs = 0, attempts = 0 }) => {
      if (totalPairs <= 0 || attempts < totalPairs) return 0;
      return clampFraction(totalPairs / attempts);
    },
    scoring: ({ totalPairs = 0, attempts = 0 }) => {
      if (totalPairs <= 0 || attempts < totalPairs) return 0;
      const ratio = totalPairs / attempts;
      return Math.min(35, Math.round(35 * (0.4 + 0.6 * ratio)));
    },
  },
  {
    id: 'river-forensic',
    title: 'River Forensic',
    bands: ['explorer', 'achiever', 'innovator'],
    topic: 'water',
    maxPoints: 50,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['explorer', 'achiever', 'innovator'], {
      1: { title: 'Level 1: Single Source', summary: 'Pinpoint one obvious polluter', params: { maxBudget: 5 } },
      2: { title: 'Level 2: Two Suspects', summary: 'Test between two suspect outfalls', params: { maxBudget: 4 } },
      3: { title: 'Level 3: Runoff Trail', summary: 'Identify non-point runoff clues', params: { maxBudget: 4 } },
      4: { title: 'Level 4: Dual Outfalls', summary: 'Trace compound downstream anomalies', params: { maxBudget: 4 } },
      5: { title: 'Level 5: Seasonal Dilution', summary: 'Seasonal dilution with tighter test budget', params: { maxBudget: 3 } },
    }),
    scoreFraction: ({ solved = false, wrongIndictments = 0, budgetRemaining = 0, maxBudget = 4 }) => {
      if (!solved) return 0;
      const base = wrongIndictments === 0 ? 35 : 28;
      const effBonus = maxBudget > 0 ? Math.round(15 * Math.min(1, budgetRemaining / maxBudget)) : 0;
      return clampFraction(Math.min(50, base + effBonus) / 50);
    },
    scoring: ({ solved = false, wrongIndictments = 0, budgetRemaining = 0, maxBudget = 4 }) => {
      if (!solved) return 0;
      const base = wrongIndictments === 0 ? 35 : 28;
      const effBonus = maxBudget > 0 ? Math.round(15 * Math.min(1, budgetRemaining / maxBudget)) : 0;
      return Math.min(50, base + effBonus);
    },
  },
  {
    id: 'hidden-water',
    title: 'Hidden Water',
    bands: ['explorer', 'achiever', 'innovator'],
    topic: 'water',
    maxPoints: 45,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['explorer', 'achiever', 'innovator'], {
      1: { title: 'Level 1: Estimate Foods', summary: 'Estimate virtual water across staples' },
      2: { title: 'Level 2: Crop Swaps', summary: 'Swap thirsty crops within water targets' },
      3: { title: 'Level 3: Rainfall Variability', summary: 'Plan under uneven seasonal monsoon' },
      4: { title: 'Level 4: Farm & Nutrition', summary: 'Balance farmer income and nutrition goals' },
      5: { title: 'Level 5: Drought Year', summary: 'Keep nutrition & livelihood viable in drought' },
    }),
    scoreFraction: ({ predictionAccuracy = 0, waterEfficiency = 0 }) => {
      const avg = (Math.min(100, Math.max(0, predictionAccuracy)) + Math.min(100, Math.max(0, waterEfficiency))) / 200;
      return clampFraction(avg);
    },
    scoring: ({ predictionAccuracy = 0, waterEfficiency = 0 }) => {
      const predPts = 22.5 * Math.min(1, Math.max(0, predictionAccuracy / 100));
      const effPts = 22.5 * Math.min(1, Math.max(0, waterEfficiency / 100));
      return Math.min(45, Math.round(predPts + effPts));
    },
  },
  {
    id: 'trophic-domino',
    title: 'Trophic Domino',
    bands: ['explorer', 'achiever', 'innovator'],
    topic: 'biodiversity',
    maxPoints: 50,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['explorer', 'achiever', 'innovator'], {
      1: { title: 'Level 1: 5-Node Pond', summary: 'Compact pond food web interactions' },
      2: { title: 'Level 2: 8-Node Web', summary: 'Multi-trophic links and predators' },
      3: { title: 'Level 3: Invasive Arrival', summary: 'Track ripple effects from invasive pressure' },
      4: { title: 'Level 4: Keystone Loss', summary: 'Predict cascade when keystone drops' },
      5: { title: 'Level 5: Single Intervention', summary: 'Stabilize complex food web with one action' },
    }),
    scoreFraction: ({ predictionAccuracy = 0, stabilityPct = 0 }) => {
      const avg = (Math.min(100, Math.max(0, predictionAccuracy)) + Math.min(100, Math.max(0, stabilityPct))) / 200;
      return clampFraction(avg);
    },
    scoring: ({ predictionAccuracy = 0, stabilityPct = 0 }) => {
      const predPts = 25 * Math.min(1, Math.max(0, predictionAccuracy / 100));
      const stabPts = 25 * Math.min(1, Math.max(0, stabilityPct / 100));
      return Math.min(50, Math.round(predPts + stabPts));
    },
  },
  {
    id: 'smog-sleuth',
    title: 'Smog Sleuth',
    bands: ['achiever'],
    topic: 'pollution',
    maxPoints: 50,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['achiever'], {
      1: { title: 'Level 1: Clear Source', summary: 'Identify dominant single AQI driver' },
      2: { title: 'Level 2: Two Sources', summary: 'Differentiate traffic and industrial plumes' },
      3: { title: 'Level 3: Wind Drift', summary: 'Factor seasonal wind transport direction' },
      4: { title: 'Level 4: Crop Burning', summary: 'Spot winter inversion & biomass spikes' },
      5: { title: 'Level 5: Multi-Source Fix', summary: 'Match overlapping sources to targeted fixes' },
    }),
    scoreFraction: ({ answers = [] }) => {
      if (!Array.isArray(answers) || answers.length === 0) return 0;
      let pts = 0;
      for (const a of answers) {
        if (a.sourceCorrect) pts += 0.5;
        if (a.interventionCorrect) pts += 0.5;
      }
      return clampFraction(pts / answers.length);
    },
    scoring: ({ answers = [] }) => {
      if (!Array.isArray(answers) || answers.length === 0) return 0;
      const perCase = 50 / answers.length;
      let pts = 0;
      for (const a of answers) {
        if (a.sourceCorrect) pts += perCase * 0.5;
        if (a.interventionCorrect) pts += perCase * 0.5;
      }
      return Math.min(50, Math.round(pts));
    },
  },
  {
    id: 'mangrove-shield',
    title: 'Mangrove Shield',
    bands: ['achiever'],
    topic: 'biodiversity',
    maxPoints: 50,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['achiever'], {
      1: { title: 'Level 1: 3-Step Belt', summary: 'Order fundamental restoration stages' },
      2: { title: 'Level 2: 5-Step Sequence', summary: 'Sequence full mudflat to canopy recovery' },
      3: { title: 'Level 3: Species Match', summary: 'Sequence species zonation and nurseries' },
      4: { title: 'Level 4: Tide & Salinity', summary: 'Account for tidal flushing and salinity' },
      5: { title: 'Level 5: Cyclone Buffer', summary: 'Protect coast under surge with fixed budget' },
    }),
    scoreFraction: ({ orderScore = 0 }) => clampFraction(orderScore / 100),
    scoring: ({ orderScore = 0 }) => {
      return Math.min(50, Math.max(0, Math.round((50 * orderScore) / 100)));
    },
  },
  {
    id: 'carbon-budget-city',
    title: 'Carbon Budget City',
    bands: ['innovator'],
    topic: 'climate',
    maxPoints: 60,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['innovator'], {
      1: { title: 'Level 1: Town 5-Year', summary: 'Steer a 5-year small-town budget', params: { totalYears: 5, initialBudgetMt: 220 } },
      2: { title: 'Level 2: City 10-Year', summary: 'Full 10-year urban energy transition', params: { totalYears: 10, initialBudgetMt: 420 } },
      3: { title: 'Level 3: Industrial Load', summary: 'Manage heavy industrial emissions shock', params: { totalYears: 10, initialBudgetMt: 400 } },
      4: { title: 'Level 4: Equity & Delays', summary: 'Navigate policy lag and public equity', params: { totalYears: 10, initialBudgetMt: 380 } },
      5: { title: 'Level 5: Net-Zero Crunch', summary: 'Strict carbon ceiling under reliability strain', params: { totalYears: 10, initialBudgetMt: 340 } },
    }),
    scoreFraction: ({
      yearIndex = 0,
      totalYears = 10,
      budgetRemainingMt = 0,
      initialBudgetMt = 420,
      gridReliability = 0,
      collapsed = false,
    }) => {
      if (collapsed) return clampFraction(Math.min(20, Math.round((yearIndex / Math.max(1, totalYears)) * 20)) / 60);
      const survivalPts = 20 * Math.min(1, yearIndex / Math.max(1, totalYears));
      const budgetPts =
        budgetRemainingMt >= 0
          ? 25 * Math.min(1, 0.65 + (budgetRemainingMt / Math.max(1, initialBudgetMt)) * 0.7)
          : Math.max(0, 10 - Math.abs(budgetRemainingMt) * 0.25);
      const relPts = 15 * Math.min(1, Math.max(0, gridReliability / 100));
      return clampFraction((survivalPts + budgetPts + relPts) / 60);
    },
    scoring: ({ yearIndex = 0, totalYears = 10, budgetRemainingMt = 0, initialBudgetMt = 420, gridReliability = 0, collapsed = false }) => {
      if (collapsed) return Math.min(20, Math.round((yearIndex / totalYears) * 20));
      const survivalPts = 20 * Math.min(1, yearIndex / totalYears);
      const budgetPts = budgetRemainingMt >= 0 ? 25 * Math.min(1, 0.65 + (budgetRemainingMt / initialBudgetMt) * 0.7) : Math.max(0, 10 - Math.abs(budgetRemainingMt) * 0.25);
      const relPts = 15 * Math.min(1, Math.max(0, gridReliability / 100));
      return Math.min(60, Math.max(0, Math.round(survivalPts + budgetPts + relPts)));
    },
  },
  {
    id: 'monsoon-aquifer',
    title: 'Monsoon Aquifer',
    bands: ['innovator'],
    topic: 'water',
    maxPoints: 60,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['innovator'], {
      1: { title: 'Level 1: 5 Normal Years', summary: 'Balance extraction across 5 normal monsoons', params: { totalYears: 5 } },
      2: { title: 'Level 2: 10-Year Cycle', summary: 'Manage multi-year groundwater recharge lags', params: { totalYears: 10 } },
      3: { title: 'Level 3: Dry Years', summary: 'Survive sequential deficit rainfall years', params: { totalYears: 12 } },
      4: { title: 'Level 4: Competing Demand', summary: 'Balance farming and municipal demand', params: { totalYears: 15 } },
      5: { title: 'Level 5: Climate Shift', summary: '15 years with erratic late-stage monsoon shift', params: { totalYears: 15 } },
    }),
    scoreFraction: ({ yearIndex = 0, totalYears = 15, storageGL = 0, farmerResilience = 0, predictionAccuracy = 0, collapsed = false }) => {
      const storageHealth = collapsed ? 0 : Math.min(1, storageGL / 80);
      const storagePts = 24 * (0.4 * (yearIndex / Math.max(1, totalYears)) + 0.6 * storageHealth);
      const resPts = 18 * Math.min(1, Math.max(0, farmerResilience / 100));
      const predPts = 18 * Math.min(1, Math.max(0, predictionAccuracy / 100));
      return clampFraction((storagePts + resPts + predPts) / 60);
    },
    scoring: ({ yearIndex = 0, totalYears = 15, storageGL = 0, farmerResilience = 0, predictionAccuracy = 0, collapsed = false }) => {
      const storageHealth = collapsed ? 0 : Math.min(1, storageGL / 80);
      const storagePts = 24 * (0.4 * (yearIndex / totalYears) + 0.6 * storageHealth);
      const resPts = 18 * Math.min(1, Math.max(0, farmerResilience / 100));
      const predPts = 18 * Math.min(1, Math.max(0, predictionAccuracy / 100));
      return Math.min(60, Math.max(0, Math.round(storagePts + resPts + predPts)));
    },
  },
  {
    id: 'carbon-xray',
    title: 'Carbon X-Ray',
    bands: ['innovator'],
    topic: 'climate',
    maxPoints: 55,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['innovator'], {
      1: { title: 'Level 1: Single Product', summary: 'Audit lifecycle hotspots for one product' },
      2: { title: 'Level 2: Product Pair', summary: 'Compare footprints across two products' },
      3: { title: 'Level 3: Scope 3 Deep Dive', summary: 'Classify upstream Scope 3 hotspots' },
      4: { title: 'Level 4: Claim Audit', summary: 'Verify green product claims via LCA data' },
      5: { title: 'Level 5: Redesign', summary: 'Design lower-carbon process alternatives' },
    }),
    scoreFraction: ({ results = [] }) => {
      if (!Array.isArray(results) || results.length === 0) return 0;
      const perProduct = 1 / results.length;
      let total = 0;
      for (const r of results) {
        total += perProduct * 0.35 * ((r.guessAccuracy || 0) / 100);
        total += perProduct * 0.45 * ((r.scopeAccuracy || 0) / 100);
        if (r.hotspotCorrect) total += perProduct * 0.2;
      }
      return clampFraction(total);
    },
    scoring: ({ results = [] }) => {
      if (!Array.isArray(results) || results.length === 0) return 0;
      const perProduct = 55 / results.length;
      let total = 0;
      for (const r of results) {
        total += perProduct * 0.35 * ((r.guessAccuracy || 0) / 100);
        total += perProduct * 0.45 * ((r.scopeAccuracy || 0) / 100);
        if (r.hotspotCorrect) total += perProduct * 0.2;
      }
      return Math.min(55, Math.round(total));
    },
  },
  {
    id: 'ocean-cleanup',
    title: 'Ocean Cleanup',
    bands: ['explorer'],
    topic: 'water',
    maxPoints: 40,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['explorer'], {
      1: { title: 'Level 1: Quiet Cove', summary: 'Clear debris in calm coastal waters', params: { trashCount: 6, lifeCount: 4 } },
      2: { title: 'Level 2: Turtle Rescue', summary: 'Rescue tangled wildlife near reefs', params: { trashCount: 8, lifeCount: 5 } },
      3: { title: 'Level 3: Moving Currents', summary: 'Currents drift marine life gently', params: { trashCount: 8, lifeCount: 6 } },
      4: { title: 'Level 4: Skimmer Capacity', summary: 'Prioritize hazardous debris within capacity', params: { trashCount: 10, lifeCount: 6 } },
      5: { title: 'Level 5: Ghost Net Reef', summary: 'Clear ghost nets and chemical containers', params: { trashCount: 12, lifeCount: 7 } },
    }),
    scoreFraction: ({ correct = 0, total = 0, animalsHelped = 0, totalAnimals = 0 }) => {
      const trashRatio = total > 0 ? Math.min(1, Math.max(0, correct / total)) : 0;
      const lifeRatio = totalAnimals > 0 ? Math.min(1, Math.max(0, animalsHelped / totalAnimals)) : 1;
      return clampFraction(0.65 * trashRatio + 0.35 * lifeRatio);
    },
    scoring: ({ correct = 0, total = 0, animalsHelped = 0, totalAnimals = 0 }) => {
      const trashRatio = total > 0 ? Math.min(1, Math.max(0, correct / total)) : 0;
      const lifeRatio = totalAnimals > 0 ? Math.min(1, Math.max(0, animalsHelped / totalAnimals)) : 0;
      return Math.min(40, Math.round(40 * (0.65 * trashRatio + 0.35 * lifeRatio)));
    },
  },
  {
    id: 'garden-planner',
    title: 'Garden Planner',
    bands: ['explorer'],
    topic: 'biodiversity',
    maxPoints: 40,
    maxDailyAwards: 3,
    cooldownSeconds: 15,
    levelConfigs: buildLevelConfigs(['explorer'], {
      1: { title: 'Level 1: Spring Beds', summary: 'Plan 9 beds for a single mild season' },
      2: { title: 'Level 2: All Seasons', summary: 'Adapt crops across spring, monsoon, and winter' },
      3: { title: 'Level 3: Water Budget', summary: 'Keep irrigation needs balanced per plot' },
      4: { title: 'Level 4: Companion Mix', summary: 'Pair sun and shade-tolerant plants' },
      5: { title: 'Level 5: Monsoon & Dry Spell', summary: 'Maximize survival across extreme weather shifts' },
    }),
    scoreFraction: ({ efficiency = 0 }) => clampFraction(efficiency / 100),
    scoring: ({ efficiency = 0 }) => {
      return Math.min(40, Math.max(0, Math.round((40 * efficiency) / 100)));
    },
  },
];

games.MAX_LEVEL = MAX_LEVEL;
games.PROGRESSION_THRESHOLDS = PROGRESSION_THRESHOLDS;
games.LEVEL_BONUS_POINTS = LEVEL_BONUS_POINTS;
games.computeStars = computeStars;
games.getLevelConfig = (gameId, band, level = 1) => {
  const game = games.find((g) => g.id === gameId);
  if (!game || !game.levelConfigs) return null;
  const bandCfg = game.levelConfigs[band];
  if (!bandCfg) return null;
  return bandCfg[level] || bandCfg[1] || null;
};

module.exports = games;
