// VERIFY: All virtual-water estimates and crop figures below are illustrative educational approximations.
// Fill exact verified citations in each item's `source` field before setting `reviewed: true`.

const ITEMS = [
  {
    id: 'hw-rice',
    name: { en: '1 kg White Rice', te: '1 కిలో బియ్యం', hi: '1 किग्रा चावल' },
    icon: '🍚',
    actualLiters: 2500, // VERIFY: approximate global paddy water footprint range (~2,000-3,000 L/kg)
    minSlider: 200,
    maxSlider: 5000,
    step: 100,
    source: 'TODO: verify ICAR / UNESCO-IHE paddy water footprint',
    reviewed: false,
    explanation: {
      en: 'Flooded paddy cultivation loses substantial water to evaporation and percolation, giving rice a relatively large virtual water footprint.',
      te: 'వరి సాగులో నీరు ఆవిరి కావడం, ఇంకిపోవడం వల్ల ఎక్కువ నీటి పాదముద్ర ఉంటుంది.',
      hi: 'धान की खेतों में भराव से वाष्पीकरण और रिसाव के कारण चावल का वर्चुअल वॉटर फुटप्रिंट अधिक होता है।',
    },
  },
  {
    id: 'hw-cotton-shirt',
    name: { en: '1 Cotton T-Shirt', te: '1 కాటన్ టీ-షర్ట్', hi: '1 सूती टी-शर्ट' },
    icon: '👕',
    actualLiters: 2700, // VERIFY: approximate global cotton T-shirt lifecycle estimate
    minSlider: 200,
    maxSlider: 5000,
    step: 100,
    source: 'TODO: verify Water Footprint Network cotton garment citation',
    reviewed: false,
    explanation: {
      en: 'Water goes into irrigating the cotton crop as well as ginning, spinning, and dyeing fabric.',
      te: 'పత్తి పంట నీటిపారుదల, రంగులు అద్దే ప్రక్రియల్లో వేల లీటర్ల నీరు అవసరం అవుతుంది.',
      hi: 'कपास की सिंचाई से लेकर कपड़े की रंगाई और प्रसंस्करण तक काफी पानी खर्च होता है।',
    },
  },
  {
    id: 'hw-millet',
    name: { en: '1 kg Bajra / Millet', te: '1 కిలో సజ్జలు / చిరుధాన్యం', hi: '1 किग्रा बाजरा' },
    icon: '🌾',
    actualLiters: 650, // VERIFY: approximate rainfed millet footprint (~500-900 L/kg)
    minSlider: 100,
    maxSlider: 3000,
    step: 50,
    source: 'TODO: verify ICRISAT semi-arid millet water footprint',
    reviewed: false,
    explanation: {
      en: 'Millets such as bajra, jowar, and ragi tolerate dry spells well and need far less water per kilogram than flooded paddy.',
      te: 'సజ్జలు, జొన్నలు, రాగులు తక్కువ నీటితో పొడి వాతావరణంలో పెరుగుతాయి.',
      hi: 'बाजरा, ज्वार और रागी सूखे को सहते हैं और धान की तुलना में बहुत कम पानी लेते हैं।',
    },
  },
  {
    id: 'hw-milk',
    name: { en: '1 Litre Milk', te: '1 లీటరు పాలు', hi: '1 लीटर दूध' },
    icon: '🥛',
    actualLiters: 1000, // VERIFY: approximate dairy water footprint (~800-1,200 L/L depending on feed)
    minSlider: 100,
    maxSlider: 3000,
    step: 50,
    source: 'TODO: verify Indian dairy fodder + drinking water footprint',
    reviewed: false,
    explanation: {
      en: 'Most of milk’s hidden water comes from growing green fodder and grain feed consumed by dairy animals.',
      te: 'పశువుల మేత మరియు దాణా పండించడానికి పట్టే నీరే పాల నీటి పాదముద్రలో ప్రధాన భాగం.',
      hi: 'दूध के छिपे हुए पानी का बड़ा हिस्सा दुधारू पशुओं के लिए चारा और दाना उगाने में जाता है।',
    },
  },
  {
    id: 'hw-paper-pack',
    name: { en: '1 Notebook (500 sheets A4)', te: '1 నోట్‌బుక్ (500 షీట్లు)', hi: '1 नोटबुक (500 पेज)' },
    icon: '📓',
    actualLiters: 1500, // VERIFY: approximate virgin pulp paper estimate (~2-5 L/sheet)
    minSlider: 100,
    maxSlider: 4000,
    step: 100,
    source: 'TODO: verify Indian pulp & paper water consumption benchmark',
    reviewed: false,
    explanation: {
      en: 'Pulping wood or agro-residues, washing, and bleaching paper consumes substantial process water—reusing both sides cuts demand.',
      te: 'కాగితం తయారీలో గుజ్జును కడగడం, బ్లీచింగ్ చేయడానికి ఎక్కువ నీరు ఖర్చవుతుంది.',
      hi: 'कागज की लुगदी बनाने, धोने और ब्लीचिंग में काफी पानी लगता है—दोनों तरफ लिखने से बचत होती है।',
    },
  },
];

// VERIFY: Plot yields, calorie proxies, net farmer income, and water requirements are illustrative
// teaching parameters designed around semi-arid Telangana/Andhra Pradesh kharif/rabi tradeoffs.
const CROPS = [
  {
    id: 'crop-paddy',
    name: { en: 'Flooded Paddy', te: 'వరి (నీటి నిల్వ)', hi: 'धान' },
    icon: '🌾',
    waterKL: 1200, // VERIFY
    caloriesKcal: 4200, // VERIFY (thousands of kcal per plot unit)
    incomeINR: 28000, // VERIFY
    source: 'TODO: verify local seasonal paddy water & margin benchmark',
  },
  {
    id: 'crop-millet',
    name: { en: 'Ragi / Jowar Millet', te: 'రాగి / జొన్న', hi: 'रागी / ज्वार' },
    icon: '🌿',
    waterKL: 350, // VERIFY
    caloriesKcal: 3600, // VERIFY
    incomeINR: 22000, // VERIFY
    source: 'TODO: verify millet water & MSP income benchmark',
  },
  {
    id: 'crop-pulses',
    name: { en: 'Red Gram (Tur Dal)', te: 'కందులు (టూర్ దాల్)', hi: 'अरहर (तूर दाल)' },
    icon: '🫘',
    waterKL: 420, // VERIFY
    caloriesKcal: 3100, // VERIFY
    incomeINR: 32000, // VERIFY
    source: 'TODO: verify pulse water & margin benchmark',
  },
  {
    id: 'crop-groundnut',
    name: { en: 'Groundnut (Oilseed)', te: 'వేరుశనగ', hi: 'मूंगफली' },
    icon: '🥜',
    waterKL: 520, // VERIFY
    caloriesKcal: 3800, // VERIFY
    incomeINR: 34000, // VERIFY
    source: 'TODO: verify AP/TS groundnut water & return benchmark',
  },
  {
    id: 'crop-vegetables',
    name: { en: 'Drip Vegetables', te: 'డ్రిప్ కూరగాయలు', hi: 'ड्रिप सब्ज़ियाँ' },
    icon: '🍅',
    waterKL: 450, // VERIFY
    caloriesKcal: 1800, // VERIFY
    incomeINR: 40000, // VERIFY
    source: 'TODO: verify micro-irrigated horticulture benchmark',
  },
];

const SCENARIOS = {
  explorer: {
    id: 'hw-village-explorer',
    plots: 4,
    rainfallBudgetKL: 2200, // VERIFY
    calorieTargetKcal: 12000, // VERIFY
    incomeTargetINR: 105000, // VERIFY
  },
  achiever: {
    id: 'hw-village-achiever',
    plots: 4,
    rainfallBudgetKL: 1900, // VERIFY
    calorieTargetKcal: 12500, // VERIFY
    incomeTargetINR: 115000, // VERIFY
  },
  innovator: {
    id: 'hw-village-innovator',
    plots: 4,
    rainfallBudgetKL: 1700, // VERIFY
    calorieTargetKcal: 13000, // VERIFY
    incomeTargetINR: 122000, // VERIFY
  },
};

module.exports = {
  ITEMS,
  CROPS,
  SCENARIOS,
};
