import { lazy } from 'react';

const gameRegistry = [
  {
    id: 'eco-quiz',
    legacy: false,
    title: {
      en: 'Eco Quiz',
      te: 'ఎకో క్విజ్', // TODO: Human review
      hi: 'इको क्विज़', // TODO: Human review
    },
    description: {
      en: 'Test your environmental science knowledge in daily, practice, or 3-lives mode.',
      te: 'పర్యావరణ విజ్ఞానంపై ప్రశ్నలతో మీ జ్ఞానాన్ని పరీక్షించుకోండి.', // TODO: Human review
      hi: 'पर्यावरण विज्ञान से जुड़े प्रश्नों के साथ अपने ज्ञान की जांच करें।', // TODO: Human review
    },
    icon: '🌿',
    topic: 'climate',
    bands: ['explorer', 'achiever', 'innovator'],
    component: lazy(() => import('./eco-quiz/EcoQuiz.jsx')),
    learningGoals: {
      en: [
        'Practice core concepts across climate, water, waste, energy, and biodiversity',
        'Review explanations for every missed question',
        'Build a daily learning habit with the shared daily challenge',
      ],
    },
    levelConfig: {
      explorer: { band: 'explorer' },
      achiever: { band: 'achiever' },
      innovator: { band: 'innovator' },
    },
  },
  {
    id: 'waste-sorting-sprint',
    legacy: false,
    title: {
      en: 'Waste Sorting Sprint',
      te: 'వేస్ట్ సార్టింగ్ స్ప్రింట్', // TODO: Human review
      hi: 'वेस्ट सॉर्टिंग स्प्रिंट', // TODO: Human review
    },
    description: {
      en: 'Sort Indian household waste items into the right streams and spot contamination.',
      te: 'ఇంటి వ్యర్థాలను సరైన రీసైక్లింగ్, కంపోస్ట్ మరియు చెత్త బుట్టల్లో వేరు చేయండి.', // TODO: Human review
      hi: 'घरेलू कचरे को सही रीसाइक्लिंग, कम्पोस्ट और लैंडफिल श्रेणियों में छांटें।', // TODO: Human review
    },
    icon: '♻️',
    topic: 'waste',
    bands: ['explorer', 'achiever', 'innovator'],
    component: lazy(() => import('./waste-sorting-sprint/WasteSortingSprint.jsx')),
    learningGoals: {
      en: [
        'Separate dry recyclables, wet compost, e-waste, and hazardous household waste',
        'Recognize items like sachets and ceramics that contaminate recycling',
        'Distinguish clean vs. food-soiled packaging rules',
      ],
    },
    levelConfig: {
      explorer: { band: 'explorer', roundSize: 10 },
      achiever: { band: 'achiever', roundSize: 10 },
      innovator: { band: 'innovator', roundSize: 10 },
    },
  },
  {
    id: 'headline-2050',
    legacy: false,
    title: {
      en: 'Headline 2050',
      te: 'హెడ్‌లైన్ 2050', // TODO: Human review
      hi: 'हेडलाइन 2050', // TODO: Human review
    },
    description: {
      en: 'Guide your community from 2025 to 2050 while balancing carbon, livelihoods, water, and trust.',
      te: '2025 నుండి 2050 వరకు కార్బన్, జీవనోపాధి, నీరు మరియు ప్రజల నమ్మకాన్ని సమతుల్యం చేయండి.', // TODO: Human review
      hi: '2025 से 2050 तक कार्बन, आजीविका, जल और जन-विश्वास को संतुलित करें।', // TODO: Human review
    },
    icon: '📰',
    topic: 'climate',
    bands: ['explorer', 'achiever', 'innovator'],
    component: lazy(() => import('./headline-2050/Headline2050.jsx')),
    learningGoals: {
      en: [
        'Weigh real-world trade-offs between climate action, jobs, water, and public trust',
        'Spot delayed consequences that appear several years after a policy choice',
        'Practice multisolving choices that strengthen multiple goals together',
      ],
      te: [
        'వాతావరణ చర్యలు, ఉపాధి, నీరు మరియు ప్రజా నమ్మకం మధ్య సమతుల్యతను అర్థం చేసుకోండి', // TODO: Human review
      ],
      hi: [
        'जलवायु कार्रवाई, रोजगार, पानी और जन-विश्वास के बीच संतुलन को समझें', // TODO: Human review
      ],
    },
    levelConfig: {
      explorer: { band: 'explorer', scale: 'school-town' },
      achiever: { band: 'achiever', scale: 'district-state' },
      innovator: { band: 'innovator', scale: 'national-engineering' },
    },
  },
  {
    id: 'greenwash-buster',
    legacy: false,
    title: {
      en: 'Greenwash Buster',
      te: 'గ్రీన్‌వాష్ బస్టర్', // TODO: Human review
      hi: 'ग्रीनवॉश बस्टर', // TODO: Human review
    },
    description: {
      en: 'Audit everyday product ads and eco-claims using evidence cards.',
      te: 'ఆధారాలను పరిశీలించి ప్రకటనల్లోని అసత్య పర్యావరణ వాదనలను గుర్తించండి.', // TODO: Human review
      hi: 'सबूतों की जांच करके विज्ञापनों के भ्रामक हरित दावों की पहचान करें।', // TODO: Human review
    },
    icon: '🔍',
    topic: 'sustainable-living',
    bands: ['achiever'],
    component: lazy(() => import('./greenwash-buster/GreenwashBuster.jsx')),
    learningGoals: {
      en: [
        'Verify eco-labels against recognized standards instead of vague marketing claims',
        'Identify hidden trade-offs, cherry-picked baselines, and trivial claims',
        'Gather strong evidence efficiently before issuing an audit ruling',
      ],
      te: [
        'అస్పష్టమైన మార్కెటింగ్ పదాల కంటే ప్రామాణిక పర్యావరణ లేబుల్‌లను తనిఖీ చేయండి', // TODO: Human review
      ],
      hi: [
        'अस्पष्ट मार्केटिंग दावों के बजाय प्रमाणित इको-लेबल की जांच करना सीखें', // TODO: Human review
      ],
    },
    levelConfig: {
      achiever: { band: 'achiever', casesPerRun: 5 },
    },
  },
  // Phase 4 deduction & systems games
  {
    id: 'river-forensic',
    legacy: false,
    title: {
      en: 'River Forensic',
      te: 'రివర్ ఫోరెన్సిక్', // TODO: Human review
      hi: 'रिवर फॉरेंसिक', // TODO: Human review
    },
    description: {
      en: 'Trace a downstream fish kill using water quality tests to find the source and mechanism.',
      te: 'నీటి పరీక్షలతో నది కాలుష్య మూలం మరియు కారణాన్ని గుర్తించండి.', // TODO: Human review
      hi: 'जल परीक्षणों की मदद से नदी प्रदूषण के स्रोत और कारण का पता लगाएं।', // TODO: Human review
    },
    icon: '🧪',
    topic: 'water',
    bands: ['explorer', 'achiever', 'innovator'],
    component: lazy(() => import('./river-forensic/RiverForensic.jsx')),
    learningGoals: {
      en: [
        'Use limited diagnostic tests (pH, DO, BOD, nitrates, metals) efficiently',
        'Distinguish the pollution source from the ecological mechanism',
      ],
    },
    levelConfig: {
      explorer: { band: 'explorer' },
      achiever: { band: 'achiever' },
      innovator: { band: 'innovator' },
    },
  },
  {
    id: 'hidden-water',
    legacy: false,
    title: {
      en: 'Hidden Water',
      te: 'హిడెన్ వాటర్', // TODO: Human review
      hi: 'हिडन वॉटर', // TODO: Human review
    },
    description: {
      en: 'Estimate virtual water footprints and plan village crops under a rainfall budget.',
      te: 'రోజువారీ వస్తువుల్లో దాగిన నీటిని అంచనా వేసి వర్షపు నీటి బడ్జెట్‌లో పంటలు ప్లాన్ చేయండి.', // TODO: Human review
      hi: 'दैनिक वस्तुओं में छिपे पानी का अनुमान लगाएं और वर्षा बजट के भीतर गाँव की फसलें चुनें।', // TODO: Human review
    },
    icon: '💧',
    topic: 'water',
    bands: ['explorer', 'achiever', 'innovator'],
    component: lazy(() => import('./hidden-water/HiddenWater.jsx')),
    learningGoals: {
      en: [
        'Calibrate intuition for hidden water inside everyday foods and goods',
        'Balance nutrition, farmer income, and monsoon water limits',
      ],
    },
    levelConfig: {
      explorer: { band: 'explorer' },
      achiever: { band: 'achiever' },
      innovator: { band: 'innovator' },
    },
  },
  {
    id: 'trophic-domino',
    legacy: false,
    title: {
      en: 'Trophic Domino',
      te: 'ట్రోఫిక్ డొమినో', // TODO: Human review
      hi: 'ट्रॉफिक डोमिनो', // TODO: Human review
    },
    description: {
      en: 'Predict population booms and crashes across Indian food webs before intervening.',
      te: 'భారతీయ ఆహార వలయాల్లో జనాభా మార్పులను అంచనా వేసి సమతుల్యతను కాపాడండి.', // TODO: Human review
      hi: 'भारतीय खाद्य जाल में प्रजातियों के उछाल या गिरावट का अनुमान लगाएं और संतुलन बहाल करें।', // TODO: Human review
    },
    icon: '🕸️',
    topic: 'biodiversity',
    bands: ['explorer', 'achiever', 'innovator'],
    component: lazy(() => import('./trophic-domino/TrophicDomino.jsx')),
    learningGoals: {
      en: [
        'Predict cascading trophic effects across producers, prey, and predators',
        'Stabilize ecosystems using minimal, well-timed interventions',
      ],
    },
    levelConfig: {
      explorer: { band: 'explorer' },
      achiever: { band: 'achiever' },
      innovator: { band: 'innovator' },
    },
  },
  {
    id: 'eco-match',
    legacy: false,
    title: {
      en: 'Eco Match',
      te: 'ఎకో మ్యాచ్', // TODO: Human review
      hi: 'इको मैच', // TODO: Human review
    },
    description: {
      en: 'Match animals, habitats, pollution solutions, and ecology terms across themed packs.',
      te: 'జంతువులు, ఆవాసాలు, కాలుష్య పరిష్కారాలు మరియు పర్యావరణ పదాలను జతపరచండి.', // TODO: Human review
      hi: 'जीवों, आवासों, प्रदूषण समाधानों और पर्यावरण शब्दों को सही जोड़ों से मिलाएं।', // TODO: Human review
    },
    icon: '🃏',
    topic: 'biodiversity',
    bands: ['explorer'],
    component: lazy(() => import('./eco-match/EcoMatch.jsx')),
    learningGoals: {
      en: [
        'Connect Indian wildlife species to their habitats',
        'Match pollution problems with effective community solutions',
        'Master core sustainability concepts with minimal wasted guesses',
      ],
    },
    levelConfig: {
      explorer: { band: 'explorer' },
    },
  },
  {
    id: 'ocean-cleanup',
    legacy: false,
    title: {
      en: 'Ocean Cleanup',
      te: 'సముద్ర శుభ్రత', // TODO: Human review
      hi: 'महासागर सफाई', // TODO: Human review
    },
    description: {
      en: 'Clear marine debris near vulnerable sea life and learn what each pollutant harms.',
      te: 'సముద్ర జీవుల చుట్టూ ఉన్న చెత్తను తొలగించి ప్రతి వ్యర్థం చేసే హానిని తెలుసుకోండి.', // TODO: Human review
      hi: 'समुद्री जीवों के पास से कचरा साफ करें और जानें कि हर कचरा कैसे नुकसान पहुंचाता है।', // TODO: Human review
    },
    icon: '🌊',
    topic: 'water',
    bands: ['explorer'],
    component: lazy(() => import('./ocean-cleanup/OceanCleanup.jsx')),
    learningGoals: {
      en: [
        'Prioritize clearing plastic, ghost nets, and oil hazards around marine fauna',
        'Understand why different debris types harm coastal ecosystems',
      ],
    },
    levelConfig: {
      explorer: { band: 'explorer' },
    },
  },
  {
    id: 'garden-planner',
    legacy: false,
    title: {
      en: 'Garden Planner',
      te: 'తోట ప్రణాళిక', // TODO: Human review
      hi: 'बगीचा योजनाकार', // TODO: Human review
    },
    description: {
      en: 'Plan seasonal beds matching crop water, sun, and wind needs without mismatch.',
      te: 'కాలానుగుణంగా నీరు, ఎండ మరియు గాలికి తగిన పంటలను ఎంచుకోండి.', // TODO: Human review
      hi: 'मौसम के पानी, धूप और हवा के अनुसार सही फसलों का मिलान करें।', // TODO: Human review
    },
    icon: '🌱',
    topic: 'biodiversity',
    bands: ['explorer'],
    component: lazy(() => import('./garden-planner/GardenPlanner.jsx')),
    learningGoals: {
      en: [
        'Match crops to seasonal water, sunlight, and wind conditions',
        'Avoid irrigation stress and poor-yield mismatches',
      ],
    },
    levelConfig: {
      explorer: { band: 'explorer' },
    },
  },
  {
    id: 'smog-sleuth',
    legacy: false,
    title: {
      en: 'Smog Sleuth',
      te: 'స్మోగ్ స్లూత్', // TODO: Human review
      hi: 'स्मॉग स्लूथ', // TODO: Human review
    },
    description: {
      en: 'Analyze 24-hour PM2.5, NO2, SO2, and O3 curves with wind to pinpoint pollution sources.',
      te: '24 గంటల వాయు నాణ్యత గ్రాఫ్‌లను విశ్లేషించి కాలుష్య మూలాన్ని గుర్తించండి.', // TODO: Human review
      hi: 'हवा और 24 घंटे के वायु प्रदूषण वक्र पढ़कर स्रोत और सही उपाय पहचानें।', // TODO: Human review
    },
    icon: '🌫️',
    topic: 'pollution',
    bands: ['achiever'],
    component: lazy(() => import('./smog-sleuth/SmogSleuth.jsx')),
    learningGoals: {
      en: [
        'Read diurnal air-quality curves alongside wind and seasonal meteorology',
        'Choose targeted interventions instead of mismatched controls',
      ],
    },
    levelConfig: {
      achiever: { band: 'achiever' },
    },
  },
  {
    id: 'mangrove-shield',
    legacy: false,
    title: {
      en: 'Mangrove Shield',
      te: 'మడ అడవుల కవచం', // TODO: Human review
      hi: 'मैंग्रोव शील्ड', // TODO: Human review
    },
    description: {
      en: 'Sequence coastal mangrove restoration steps in ecological order before a cyclone.',
      te: 'తుఫానుకు ముందు మడ అడవుల పునరుద్ధరణ దశలను సరైన క్రమంలో అమర్చండి.', // TODO: Human review
      hi: 'चक्रवात से पहले मैंग्रोव बहाली के चरणों को सही पारिस्थितिक क्रम में लगाएं।', // TODO: Human review
    },
    icon: '🌿',
    topic: 'biodiversity',
    bands: ['achiever'],
    component: lazy(() => import('./mangrove-shield/MangroveShield.jsx')),
    learningGoals: {
      en: [
        'Order hydrology, sediment trapping, nursery planting, and community stewardship',
        'See how restoration order controls wave-attenuation survival',
      ],
    },
    levelConfig: {
      achiever: { band: 'achiever' },
    },
  },
  {
    id: 'carbon-budget-city',
    legacy: false,
    title: {
      en: 'Carbon Budget City',
      te: 'కార్బన్ బడ్జెట్ సిటీ', // TODO: Human review
      hi: 'कार्बन बजट सिटी', // TODO: Human review
    },
    description: {
      en: 'Steer a 10-year city transition across transport, power, and buildings within a CO2 cap.',
      te: 'రవాణా, విద్యుత్, భవన రంగాల్లో 10 ఏళ్ల నగర ప్రణాళికను CO2 పరిమితిలో నడిపించండి.', // TODO: Human review
      hi: 'परिवहन, बिजली और भवनों में 10-वर्षीय शहर संक्रमण को CO2 सीमा के भीतर चलाएं।', // TODO: Human review
    },
    icon: '🏙️',
    topic: 'climate',
    bands: ['innovator'],
    component: lazy(() => import('./carbon-budget-city/CarbonBudgetCity.jsx')),
    learningGoals: {
      en: [
        'Sequence grid, transit, and building decarbonization under delayed policy lags',
        'Stay within a cumulative 10-year emissions budget',
      ],
    },
    levelConfig: {
      innovator: { band: 'innovator' },
    },
  },
  {
    id: 'monsoon-aquifer',
    legacy: false,
    title: {
      en: 'Monsoon Aquifer',
      te: 'మాన్సూన్ అక్విఫర్', // TODO: Human review
      hi: 'मानसून एक्विफ़र', // TODO: Human review
    },
    description: {
      en: 'Manage a 15-year groundwater stock-and-flow basin across wet and drought monsoons.',
      te: '15 ఏళ్ల భూగర్భ జల నిల్వలను వర్షాలు & కరువుల మధ్య నిర్వహించండి.', // TODO: Human review
      hi: 'गीले और सूखे मानसून के बीच 15-वर्षीय भूजल भंडार और प्रवाह का प्रबंधन करें।', // TODO: Human review
    },
    icon: '🌧️',
    topic: 'water',
    bands: ['innovator'],
    component: lazy(() => import('./monsoon-aquifer/MonsoonAquifer.jsx')),
    learningGoals: {
      en: [
        'Manage recharge lag across extraction caps, check dams, and crop water demand',
        'Anticipate drought-year drawdown during mid-run stress tests',
      ],
    },
    levelConfig: {
      innovator: { band: 'innovator' },
    },
  },
  {
    id: 'carbon-xray',
    legacy: false,
    title: {
      en: 'Carbon X-Ray',
      te: 'కార్బన్ ఎక్స్-రే', // TODO: Human review
      hi: 'कार्बन एक्स-रे', // TODO: Human review
    },
    description: {
      en: 'Predict lifecycle hotspots for everyday products and dissect Scope 1, 2, and 3 emissions.',
      te: 'వస్తువుల జీవితచక్ర ఉద్గారాలను అంచనా వేసి Scope 1, 2, 3 వర్గాలుగా విభజించండి.', // TODO: Human review
      hi: 'उत्पादों के जीवनचक्र उत्सर्जन का अनुमान लगाएं और Scope 1, 2, 3 में विभाजित करें।', // TODO: Human review
    },
    icon: '🔬',
    topic: 'climate',
    bands: ['innovator'],
    component: lazy(() => import('./carbon-xray/CarbonXray.jsx')),
    learningGoals: {
      en: [
        'Distinguish Scope 1, 2, and 3 emissions across extraction, manufacturing, and use',
        'Identify where lifecycle decarbonization yields the largest cut',
      ],
    },
    levelConfig: {
      innovator: { band: 'innovator' },
    },
  },
];

export function getGamesForBand(band) {
  if (!band) return [];
  return gameRegistry.filter((game) => game.bands.includes(band));
}

export function getGameById(id) {
  if (!id) return null;
  return gameRegistry.find((game) => game.id === id) || null;
}

export default gameRegistry;
