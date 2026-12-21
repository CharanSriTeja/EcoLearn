const fs = require('fs');
const path = require('path');

const VALID_BANDS = new Set(['explorer', 'achiever', 'innovator']);
const METER_KEYS = ['carbon', 'livelihoods', 'water', 'trust'];
const VALID_VERDICTS = new Set(['accurate', 'misleading', 'false']);
const VALID_REASONS = new Set([
  'vague-wording',
  'hidden-tradeoff',
  'no-proof',
  'irrelevant-label',
  'cherry-picked',
  'true-but-trivial',
  'verified-accurate',
]);
const VALID_RELIABILITY = new Set(['strong', 'weak']);
const VALID_QUIZ_TOPICS = new Set([
  'climate',
  'water',
  'waste',
  'energy',
  'biodiversity',
  'pollution',
  'sustainable-living',
]);
const VALID_EXPLORER_BINS = new Set(['recycle', 'compost', 'trash']);
const VALID_ADVANCED_BINS = new Set([
  'paper',
  'plastic',
  'glass',
  'metal',
  'compost',
  'e-waste',
  'hazardous',
  'trash',
]);

function countWords(str) {
  return String(str || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function checkLocaleWarnings(obj, label, warnings) {
  if (!obj || typeof obj !== 'object') return;
  if (!obj.te || !String(obj.te).trim()) {
    warnings.push(`${label}: missing "te" translation`);
  }
  if (!obj.hi || !String(obj.hi).trim()) {
    warnings.push(`${label}: missing "hi" translation`);
  }
}

function validateContent() {
  const errors = [];
  const warnings = [];
  let unreviewedCount = 0;
  let totalHeadlineCards = 0;
  let totalGreenwashCases = 0;
  let totalQuizQuestions = 0;
  let totalWasteItems = 0;
  let totalEcoMatchPairs = 0;
  let totalPhase4Items = 0;
  let totalPhase5Items = 0;

  const headlineIds = new Set();
  for (const band of VALID_BANDS) {
    const filePath = path.join(__dirname, '..', 'data', 'headline2050', `${band}.json`);
    const cards = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

    for (const card of cards) {
      totalHeadlineCards += 1;
      const loc = `headline2050/${band}.json (${card.id || 'no-id'})`;

      if (!card.id || typeof card.id !== 'string') {
        errors.push(`${loc}: missing string id`);
      } else if (headlineIds.has(card.id)) {
        errors.push(`${loc}: duplicate card id "${card.id}"`);
      } else {
        headlineIds.add(card.id);
      }

      if (card.band !== band) {
        errors.push(`${loc}: band "${card.band}" does not match file "${band}"`);
      }
      if (!card.scale || typeof card.scale !== 'string') {
        errors.push(`${loc}: missing scale`);
      }
      if (!card.text?.en || !String(card.text.en).trim()) {
        errors.push(`${loc}: missing text.en`);
      } else {
        const promptWords = countWords(card.text.en);
        if (promptWords > 25) {
          errors.push(`${loc}: prompt exceeds 25 words (${promptWords})`);
        }
      }
      checkLocaleWarnings(card.text, `${loc} text`, warnings);

      if (!Array.isArray(card.choices) || card.choices.length < 2 || card.choices.length > 3) {
        errors.push(`${loc}: must have 2 or 3 choices`);
      } else {
        const choiceIds = new Set();
        for (const ch of card.choices) {
          if (!ch.id || choiceIds.has(ch.id)) {
            errors.push(`${loc}: invalid or duplicate choice id "${ch.id}"`);
          }
          choiceIds.add(ch.id);

          if (!ch.label?.en || !String(ch.label.en).trim()) {
            errors.push(`${loc} choice "${ch.id}": missing label.en`);
          } else {
            const cw = countWords(ch.label.en);
            if (cw > 8) {
              errors.push(`${loc} choice "${ch.id}": label exceeds 8 words (${cw})`);
            }
          }
          checkLocaleWarnings(ch.label, `${loc} choice "${ch.id}" label`, warnings);

          if (!ch.effects || typeof ch.effects !== 'object') {
            errors.push(`${loc} choice "${ch.id}": missing effects object`);
          } else {
            for (const mk of METER_KEYS) {
              if (typeof ch.effects[mk] !== 'number' || !Number.isFinite(ch.effects[mk])) {
                errors.push(`${loc} choice "${ch.id}": effects.${mk} must be a finite number`);
              }
            }
          }

          if (!ch.insight?.en || !String(ch.insight.en).trim()) {
            errors.push(`${loc} choice "${ch.id}": missing insight.en`);
          }
          checkLocaleWarnings(ch.insight, `${loc} choice "${ch.id}" insight`, warnings);
        }
      }

      if (card.reviewed !== true) {
        unreviewedCount += 1;
      }
    }
  }

  const gwPath = path.join(__dirname, '..', 'data', 'greenwash', 'achiever.json');
  const gwCases = JSON.parse(fs.readFileSync(gwPath, 'utf-8'));
  const gwIds = new Set();

  for (const item of gwCases) {
    totalGreenwashCases += 1;
    const loc = `greenwash/achiever.json (${item.id || 'no-id'})`;

    if (!item.id || typeof item.id !== 'string') {
      errors.push(`${loc}: missing string id`);
    } else if (gwIds.has(item.id)) {
      errors.push(`${loc}: duplicate case id "${item.id}"`);
    } else {
      gwIds.add(item.id);
    }

    if (!item.claim?.en || !String(item.claim.en).trim()) {
      errors.push(`${loc}: missing claim.en`);
    }
    checkLocaleWarnings(item.claim, `${loc} claim`, warnings);

    if (!item.context?.en || !String(item.context.en).trim()) {
      errors.push(`${loc}: missing context.en`);
    }
    checkLocaleWarnings(item.context, `${loc} context`, warnings);

    if (!Array.isArray(item.evidence) || item.evidence.length === 0) {
      errors.push(`${loc}: evidence array required`);
    } else {
      const evIds = new Set();
      for (const ev of item.evidence) {
        if (!ev.id || evIds.has(ev.id)) {
          errors.push(`${loc}: invalid/duplicate evidence id "${ev.id}"`);
        }
        evIds.add(ev.id);
        if (!ev.title || !ev.text) {
          errors.push(`${loc} evidence "${ev.id}": title and text required`);
        }
        if (!VALID_RELIABILITY.has(ev.reliability)) {
          errors.push(`${loc} evidence "${ev.id}": invalid reliability "${ev.reliability}"`);
        }
      }
    }

    if (!VALID_VERDICTS.has(item.verdict)) {
      errors.push(`${loc}: invalid verdict "${item.verdict}"`);
    }
    if (!VALID_REASONS.has(item.reasonCode)) {
      errors.push(`${loc}: invalid reasonCode "${item.reasonCode}"`);
    }
    if (!item.explanation?.en || !String(item.explanation.en).trim()) {
      errors.push(`${loc}: missing explanation.en`);
    }
    checkLocaleWarnings(item.explanation, `${loc} explanation`, warnings);

    if (!item.topic || typeof item.topic !== 'string') {
      errors.push(`${loc}: missing topic`);
    }
    if (item.reviewed !== true) {
      unreviewedCount += 1;
    }
  }

  // Validate quiz seed questions
  const quizPath = path.join(__dirname, '..', 'data', 'questions.seed.json');
  const quizSeed = JSON.parse(fs.readFileSync(quizPath, 'utf-8'));
  const quizTexts = new Set();
  for (const q of quizSeed) {
    totalQuizQuestions += 1;
    const textEn = q?.text?.en?.trim();
    const loc = `questions.seed.json (#${totalQuizQuestions})`;
    if (!textEn) {
      errors.push(`${loc}: missing text.en`);
    } else if (quizTexts.has(textEn.toLowerCase())) {
      errors.push(`${loc}: duplicate question text "${textEn}"`);
    } else {
      quizTexts.add(textEn.toLowerCase());
    }
    checkLocaleWarnings(q?.text, `${loc} text`, warnings);

    if (!Array.isArray(q.options) || q.options.length < 3 || q.options.length > 4) {
      errors.push(`${loc}: must have 3-4 options`);
    } else {
      const optSet = new Set(q.options.map((o) => (o?.en || '').trim().toLowerCase()).filter(Boolean));
      if (optSet.size !== q.options.length) {
        errors.push(`${loc}: duplicate or empty option text`);
      }
      if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= q.options.length) {
        errors.push(`${loc}: invalid correctIndex`);
      }
    }
    if (!q.explanation?.en?.trim()) {
      errors.push(`${loc}: missing explanation.en`);
    }
    checkLocaleWarnings(q?.explanation, `${loc} explanation`, warnings);
    if (!VALID_QUIZ_TOPICS.has(q.topic)) {
      errors.push(`${loc}: invalid topic "${q.topic}"`);
    }
    if (!Array.isArray(q.bands) || q.bands.length === 0 || q.bands.some((b) => !VALID_BANDS.has(b))) {
      errors.push(`${loc}: invalid bands`);
    }
    if (q.reviewed !== true) {
      unreviewedCount += 1;
    }
  }

  // Validate waste items and verify frontend copy stays in sync
  const wastePath = path.join(__dirname, '..', 'data', 'wasteItems.json');
  const frontendWastePath = path.join(
    __dirname,
    '..',
    '..',
    'web-garage-frontend',
    'src',
    'games',
    'waste-sorting-sprint',
    'items.json'
  );
  const wasteItems = JSON.parse(fs.readFileSync(wastePath, 'utf-8'));
  const frontendWasteItems = JSON.parse(fs.readFileSync(frontendWastePath, 'utf-8'));
  if (JSON.stringify(wasteItems) !== JSON.stringify(frontendWasteItems)) {
    errors.push('wasteItems.json and frontend items.json are out of sync');
  }
  const wasteIds = new Set();
  for (const w of wasteItems) {
    totalWasteItems += 1;
    const loc = `wasteItems.json (${w.id || 'no-id'})`;
    if (!w.id || typeof w.id !== 'string' || wasteIds.has(w.id)) {
      errors.push(`${loc}: missing or duplicate id`);
    } else {
      wasteIds.add(w.id);
    }
    if (!w.name?.en?.trim()) errors.push(`${loc}: missing name.en`);
    if (!w.reason?.en?.trim()) errors.push(`${loc}: missing reason.en`);
    checkLocaleWarnings(w.name, `${loc} name`, warnings);
    checkLocaleWarnings(w.reason, `${loc} reason`, warnings);
    if (!VALID_ADVANCED_BINS.has(w.bin)) errors.push(`${loc}: invalid bin "${w.bin}"`);
    if (!VALID_EXPLORER_BINS.has(w.explorerBin)) errors.push(`${loc}: invalid explorerBin "${w.explorerBin}"`);
    if (w.condition !== null && w.condition !== 'clean' && w.condition !== 'dirty') {
      errors.push(`${loc}: invalid condition "${w.condition}"`);
    }
    if (!Array.isArray(w.bands) || w.bands.length === 0 || w.bands.some((b) => !VALID_BANDS.has(b))) {
      errors.push(`${loc}: invalid bands`);
    }
  }

  // Validate Eco Match content packs
  const matchPath = path.join(__dirname, '..', 'data', 'ecoMatch', 'packs.json');
  const matchPacks = JSON.parse(fs.readFileSync(matchPath, 'utf-8'));
  const matchPackIds = new Set();
  const matchPairIds = new Set();
  for (const pack of matchPacks) {
    const pLoc = `ecoMatch/packs.json (${pack.id || 'no-id'})`;
    if (!pack.id || matchPackIds.has(pack.id)) {
      errors.push(`${pLoc}: missing or duplicate pack id`);
    } else {
      matchPackIds.add(pack.id);
    }
    if (!pack.title?.en?.trim()) errors.push(`${pLoc}: missing title.en`);
    checkLocaleWarnings(pack.title, `${pLoc} title`, warnings);
    if (!VALID_QUIZ_TOPICS.has(pack.topic)) errors.push(`${pLoc}: invalid topic "${pack.topic}"`);
    if (pack.reviewed !== true) unreviewedCount += 1;

    if (!Array.isArray(pack.pairs) || pack.pairs.length === 0) {
      errors.push(`${pLoc}: pairs array required`);
    } else {
      for (const pair of pack.pairs) {
        totalEcoMatchPairs += 1;
        const pairLoc = `${pLoc} pair (${pair.id || 'no-id'})`;
        if (!pair.id || matchPairIds.has(pair.id)) {
          errors.push(`${pairLoc}: missing or duplicate pair id`);
        } else {
          matchPairIds.add(pair.id);
        }
        if (!pair.left?.en?.trim()) errors.push(`${pairLoc}: missing left.en`);
        if (!pair.right?.en?.trim()) errors.push(`${pairLoc}: missing right.en`);
        if (!pair.explanation?.en?.trim()) errors.push(`${pairLoc}: missing explanation.en`);
        checkLocaleWarnings(pair.left, `${pairLoc} left`, warnings);
        checkLocaleWarnings(pair.right, `${pairLoc} right`, warnings);
        checkLocaleWarnings(pair.explanation, `${pairLoc} explanation`, warnings);
      }
    }
  }

  // Validate Phase 4 deduction & systems data
  const rfCases = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'riverForensic', 'cases.json'), 'utf-8'));
  for (const c of rfCases) {
    totalPhase4Items += 1;
    if (c.reviewed !== true) unreviewedCount += 1;
    if (!c.guiltySourceId || !c.guiltyMechanism || !Array.isArray(c.nodes) || c.nodes.length < 3) {
      errors.push(`riverForensic/cases.json (${c.id}): invalid case schema`);
    }
    checkLocaleWarnings(c.riverName, `riverForensic (${c.id}) riverName`, warnings);
    checkLocaleWarnings(c.explanation, `riverForensic (${c.id}) explanation`, warnings);
  }

  const hwData = require('../data/hiddenWater/data');
  for (const hwItem of [...hwData.ITEMS, ...hwData.CROPS]) {
    totalPhase4Items += 1;
    if (!hwItem.source || !String(hwItem.source).trim()) {
      errors.push(`hiddenWater/data.js (${hwItem.id}): missing source citation field`);
    }
    if (hwItem.reviewed === false) unreviewedCount += 1;
    checkLocaleWarnings(hwItem.name, `hiddenWater (${hwItem.id}) name`, warnings);
  }

  const tdWebs = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'trophicDomino', 'webs.json'), 'utf-8'));
  for (const web of tdWebs) {
    totalPhase4Items += 1;
    if (web.reviewed !== true) unreviewedCount += 1;
    if (!Array.isArray(web.species) || web.species.length < 6 || web.species.length > 12) {
      errors.push(`trophicDomino/webs.json (${web.id}): species count must be 6-12`);
    }
    checkLocaleWarnings(web.title, `trophicDomino (${web.id}) title`, warnings);
  }

  const smogScenarios = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'smogSleuth', 'scenarios.json'), 'utf-8'));
  for (const sc of smogScenarios) {
    totalPhase4Items += 1;
    if (sc.reviewed !== true) unreviewedCount += 1;
    if (sc.illustrative !== true) {
      errors.push(`smogSleuth/scenarios.json (${sc.id}): must be flagged illustrative: true`);
    }
    for (const key of ['PM25', 'PM10', 'NO2', 'SO2', 'O3']) {
      if (!Array.isArray(sc.series?.[key]) || sc.series[key].length !== 24) {
        errors.push(`smogSleuth/scenarios.json (${sc.id}): series.${key} must have 24 hourly points`);
      }
    }
    checkLocaleWarnings(sc.explanation, `smogSleuth (${sc.id}) explanation`, warnings);
  }

  const mangroveScenarios = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'mangroveShield', 'scenarios.json'), 'utf-8'));
  for (const ms of mangroveScenarios) {
    totalPhase4Items += 1;
    if (ms.reviewed !== true) unreviewedCount += 1;
    if (!Array.isArray(ms.steps) || ms.steps.length < 4) {
      errors.push(`mangroveShield/scenarios.json (${ms.id}): steps array required`);
    }
    checkLocaleWarnings(ms.title, `mangroveShield (${ms.id}) title`, warnings);
  }

  // Validate Phase 5 config & data files
  const cbConfig = require('../data/carbonBudgetCity/config');
  for (const [sector, list] of Object.entries(cbConfig.POLICIES)) {
    for (const pol of list) {
      totalPhase5Items += 1;
      if (!pol.source || !String(pol.source).trim()) {
        errors.push(`carbonBudgetCity (${pol.id}): missing source citation`);
      }
      if (pol.reviewed === false) unreviewedCount += 1;
      checkLocaleWarnings(pol.label, `carbonBudgetCity (${sector}/${pol.id}) label`, warnings);
    }
  }

  const aqConfig = require('../data/monsoonAquifer/config');
  totalPhase5Items += 1;
  if (!aqConfig.source || !String(aqConfig.source).trim()) {
    errors.push('monsoonAquifer/config.js: missing source citation');
  }
  if (aqConfig.reviewed === false) unreviewedCount += 1;

  const cxData = require('../data/carbonXray/products');
  for (const prod of cxData.PRODUCTS) {
    totalPhase5Items += 1;
    if (!prod.source || !String(prod.source).trim()) {
      errors.push(`carbonXray (${prod.id}): missing source citation`);
    }
    if (prod.reviewed === false) unreviewedCount += 1;
    const shareSum = (prod.activities || []).reduce((s, a) => s + a.sharePct, 0);
    if (shareSum !== 100) {
      errors.push(`carbonXray (${prod.id}): activity sharePct must sum to 100 (got ${shareSum})`);
    }
    checkLocaleWarnings(prod.name, `carbonXray (${prod.id}) name`, warnings);
  }

  const serverCrops = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'gardenPlanner', 'crops.json'), 'utf-8'));
  const clientCrops = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'web-garage-frontend', 'src', 'games', 'garden-planner', 'crops.json'), 'utf-8'));
  if (JSON.stringify(serverCrops) !== JSON.stringify(clientCrops)) {
    errors.push('gardenPlanner/crops.json and frontend crops.json are out of sync');
  }
  totalPhase5Items += Object.values(serverCrops.plants || {}).flat().length;

  // Validate per-level progression packs under data/<gameId>/<band>/level-1..5.json
  let totalLevelFiles = 0;
  const LEVEL_PACK_GAMES = [
    { gameId: 'eco-quiz', bands: ['explorer', 'achiever', 'innovator'] },
    { gameId: 'waste-sorting-sprint', bands: ['explorer', 'achiever', 'innovator'] },
    { gameId: 'headline-2050', bands: ['explorer', 'achiever', 'innovator'] },
    { gameId: 'greenwash-buster', bands: ['achiever'] },
    { gameId: 'eco-match', bands: ['explorer'] },
    { gameId: 'river-forensic', bands: ['explorer', 'achiever', 'innovator'] },
    { gameId: 'hidden-water', bands: ['explorer', 'achiever', 'innovator'] },
    { gameId: 'trophic-domino', bands: ['explorer', 'achiever', 'innovator'] },
    { gameId: 'smog-sleuth', bands: ['achiever'] },
    { gameId: 'mangrove-shield', bands: ['achiever'] },
    { gameId: 'carbon-budget-city', bands: ['innovator'] },
    { gameId: 'monsoon-aquifer', bands: ['innovator'] },
    { gameId: 'carbon-xray', bands: ['innovator'] },
    { gameId: 'ocean-cleanup', bands: ['explorer'] },
    { gameId: 'garden-planner', bands: ['explorer'] },
  ];

  const cxProductIds = new Set(cxData.PRODUCTS.map((p) => p.id));
  const rfCaseIds = new Set(rfCases.map((c) => c.id));
  const tdWebIds = new Set(tdWebs.map((w) => w.id));
  const ssScenarioIds = new Set(smogScenarios.map((s) => s.id));
  const msScenarioIds = new Set(mangroveScenarios.map((m) => m.id));

  const headlineDeckIdsByBand = {};
  for (const b of VALID_BANDS) {
    const deckCards = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'headline2050', `${b}.json`), 'utf-8'));
    headlineDeckIdsByBand[b] = new Set(deckCards.map((c) => c.id));
  }

  for (const cfg of LEVEL_PACK_GAMES) {
    for (const band of cfg.bands) {
      for (let lvl = 1; lvl <= 5; lvl += 1) {
        const lvlPath = path.join(__dirname, '..', 'data', cfg.gameId, band, `level-${lvl}.json`);
        const loc = `${cfg.gameId}/${band}/level-${lvl}.json`;
        if (!fs.existsSync(lvlPath)) {
          errors.push(`${loc}: missing level pack file`);
          continue;
        }
        totalLevelFiles += 1;
        const pack = JSON.parse(fs.readFileSync(lvlPath, 'utf-8'));
        if (pack.gameId !== cfg.gameId || pack.band !== band || pack.level !== lvl) {
          errors.push(`${loc}: metadata gameId/band/level mismatch`);
        }
        if (!pack.title?.en?.trim()) errors.push(`${loc}: missing title.en`);
        if (!pack.ruleHint?.en?.trim()) errors.push(`${loc}: missing ruleHint.en`);
        checkLocaleWarnings(pack.title, `${loc} title`, warnings);
        if (pack.reviewed !== true) unreviewedCount += 1;

        if (cfg.gameId === 'eco-quiz') {
          if (!pack.params || !Array.isArray(pack.params.difficulties) || pack.params.difficulties.length === 0) {
            errors.push(`${loc}: missing params.difficulties`);
          }
          for (const dq of pack.draftQuestions || []) {
            if (!dq.text?.en?.trim()) errors.push(`${loc} draftQuestion: missing text.en`);
            if (!Array.isArray(dq.options) || dq.options.length < 3 || dq.options.length > 4) {
              errors.push(`${loc} draftQuestion (${dq.id}): must have 3-4 options`);
            } else if (!Number.isInteger(dq.correctIndex) || dq.correctIndex < 0 || dq.correctIndex >= dq.options.length) {
              errors.push(`${loc} draftQuestion (${dq.id}): invalid correctIndex`);
            }
            if (!VALID_QUIZ_TOPICS.has(dq.topic)) {
              errors.push(`${loc} draftQuestion (${dq.id}): invalid topic "${dq.topic}"`);
            }
            if (dq.reviewed !== true) unreviewedCount += 1;
          }
        }

        if (cfg.gameId === 'waste-sorting-sprint') {
          if (!Array.isArray(pack.itemIds) || pack.itemIds.length === 0) {
            errors.push(`${loc}: non-empty itemIds array required`);
          } else {
            for (const itemId of pack.itemIds) {
              if (!wasteIds.has(itemId)) {
                errors.push(`${loc}: unknown waste itemId "${itemId}"`);
              }
            }
          }
        }

        if (cfg.gameId === 'headline-2050') {
          if (!Array.isArray(pack.cardIds) || pack.cardIds.length < (pack.params?.cardCount || 15)) {
            errors.push(`${loc}: cardIds must supply at least params.cardCount cards`);
          } else {
            for (const cid of pack.cardIds) {
              if (!headlineDeckIdsByBand[band]?.has(cid)) {
                errors.push(`${loc}: unknown headline cardId "${cid}" for band ${band}`);
              }
            }
          }
        }

        if (cfg.gameId === 'greenwash-buster') {
          if (!Array.isArray(pack.caseIds) || pack.caseIds.length < (pack.params?.caseCount || 5)) {
            errors.push(`${loc}: caseIds must supply at least params.caseCount cases`);
          } else {
            for (const gId of pack.caseIds) {
              if (!gwIds.has(gId)) {
                errors.push(`${loc}: unknown greenwash caseId "${gId}"`);
              }
            }
          }
        }

        if (cfg.gameId === 'eco-match') {
          if (!Array.isArray(pack.pairIds) || pack.pairIds.length === 0) {
            errors.push(`${loc}: non-empty pairIds array required`);
          } else {
            for (const pId of [...pack.pairIds, ...(pack.distractorPairIds || [])]) {
              if (!matchPairIds.has(pId)) {
                errors.push(`${loc}: unknown eco-match pairId "${pId}"`);
              }
            }
          }
        }

        if (cfg.gameId === 'river-forensic') {
          for (const cid of pack.params?.caseIds || []) {
            if (!rfCaseIds.has(cid)) errors.push(`${loc}: unknown riverForensic caseId "${cid}"`);
          }
        }

        if (cfg.gameId === 'hidden-water') {
          if (!pack.params || (pack.params.itemCount || 0) < 1 || pack.params.itemCount > hwData.ITEMS.length) {
            errors.push(`${loc}: invalid hiddenWater itemCount`);
          }
        }

        if (cfg.gameId === 'trophic-domino') {
          if (!tdWebIds.has(pack.params?.webId)) {
            errors.push(`${loc}: unknown trophicDomino webId "${pack.params?.webId}"`);
          }
        }

        if (cfg.gameId === 'smog-sleuth') {
          if (!Array.isArray(pack.scenarioIds) || pack.scenarioIds.length === 0) {
            errors.push(`${loc}: non-empty scenarioIds required`);
          } else {
            for (const sId of pack.scenarioIds) {
              if (!ssScenarioIds.has(sId)) errors.push(`${loc}: unknown smogSleuth scenarioId "${sId}"`);
            }
          }
        }

        if (cfg.gameId === 'mangrove-shield') {
          if (!msScenarioIds.has(pack.scenarioId)) {
            errors.push(`${loc}: unknown mangroveShield scenarioId "${pack.scenarioId}"`);
          }
        }

        if (cfg.gameId === 'carbon-xray') {
          if (!Array.isArray(pack.params?.productIds) || pack.params.productIds.length === 0) {
            errors.push(`${loc}: non-empty params.productIds required`);
          } else {
            for (const pid of pack.params.productIds) {
              if (!cxProductIds.has(pid)) errors.push(`${loc}: unknown carbonXray productId "${pid}"`);
            }
          }
        }

        if (cfg.gameId === 'carbon-budget-city') {
          if (!pack.params?.totalYears || !pack.params?.initialBudgetMt) {
            errors.push(`${loc}: totalYears and initialBudgetMt required`);
          }
        }

        if (cfg.gameId === 'monsoon-aquifer') {
          if (!pack.params?.totalYears || !pack.params?.midGamePredictYear) {
            errors.push(`${loc}: totalYears and midGamePredictYear required`);
          }
        }

        if (cfg.gameId === 'ocean-cleanup') {
          if (!pack.params?.trashCount || !pack.params?.lifeCount) {
            errors.push(`${loc}: trashCount and lifeCount required`);
          }
        }

        if (cfg.gameId === 'garden-planner') {
          const validSeasons = new Set(Object.keys(serverCrops.conditions || {}));
          if (!Array.isArray(pack.params?.allowedSeasons) || pack.params.allowedSeasons.length === 0) {
            errors.push(`${loc}: allowedSeasons array required`);
          } else {
            for (const s of pack.params.allowedSeasons) {
              if (!validSeasons.has(s)) errors.push(`${loc}: unknown garden season "${s}"`);
            }
          }
        }
      }
    }
  }

  console.log(
    `Validated ${totalQuizQuestions} Quiz seed questions, ${totalWasteItems} Waste items, ${totalHeadlineCards} Headline 2050 cards, ${totalGreenwashCases} Greenwash Buster cases, ${totalEcoMatchPairs} Eco Match pairs, ${totalPhase4Items} Phase 4 records, ${totalPhase5Items} Phase 5 records, and ${totalLevelFiles} Level pack files.`
  );
  console.log(`Flagged unreviewed (reviewed: false): ${unreviewedCount}`);
  console.log(`Flagged missing te/hi translations: ${warnings.length}`);

  if (errors.length > 0) {
    console.error('Content validation ERRORS:');
    for (const err of errors) {
      console.error(` - ${err}`);
    }
    process.exit(1);
  }

  console.log('Schema, duplicate ID, and word-length checks passed with 0 errors.');
  return { errors, warnings, unreviewedCount };
}

if (require.main === module) {
  validateContent();
}

module.exports = { validateContent };
