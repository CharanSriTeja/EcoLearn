// VERIFY: Aquifer stock-and-flow coefficients, percolation rates, and recharge lag
// parameters below are illustrative teaching values for semi-arid Indian hard-rock aquifers.
// Fill exact citations in `source` before setting `reviewed: true`.

const AQUIFER_CONFIG = {
  totalYears: 15,
  midGamePredictYear: 7,
  initialStorageGL: 100, // VERIFY (illustrative index, safe floor = 30, cap = 140)
  minSafeStorageGL: 30,
  maxStorageGL: 140,
  rechargeLagYears: 2,
  source: 'TODO: verify CGWB / NITI Aayog hard-rock aquifer balance benchmark',
  reviewed: false,
  // Annual relative monsoon rainfall index (1.0 = normal; years 8-9 reflect drought stress test)
  monsoonSeries: [1.0, 1.05, 0.92, 1.15, 0.95, 1.08, 0.9, 0.55, 0.52, 1.1, 1.02, 0.96, 1.18, 0.88, 1.04], // VERIFY
  levers: {
    extractionLimit: {
      strict: { extraction: 10, farmerResilienceDelta: -2, label: { en: 'Strict Borewell Cap (sustainable)', te: 'కఠిన బోర్‌వెల్ పరిమితి', hi: 'सख्त बोरवेल सीमा' } }, // VERIFY
      moderate: { extraction: 16, farmerResilienceDelta: 2, label: { en: 'Shared Seasonal Quota', te: 'సమతుల్య కోటా', hi: 'संतुलित मौसमी कोटा' } }, // VERIFY
      unrestricted: { extraction: 26, farmerResilienceDelta: 4, label: { en: 'Unmetered Free Pumping', te: 'అపరిమిత ఉచిత పంపింగ్', hi: 'असीमित मुफ्त पंपिंग' } }, // VERIFY
    },
    checkDamUpkeep: {
      full: { percolationRate: 18, farmerResilienceDelta: 2, label: { en: 'Full Desilting & Check Dams', te: 'చెక్ డ్యామ్‌ల పూర్తి నిర్వహణ', hi: 'चेक डैम व गाद सफाई पूर्ण' } }, // VERIFY
      basic: { percolationRate: 11, farmerResilienceDelta: 0, label: { en: 'Basic Bund Repairs', te: 'ప్రాథమిక మరమ్మతులు', hi: 'सामान्य मेड़ मरम्मत' } }, // VERIFY
      neglect: { percolationRate: 5, farmerResilienceDelta: -2, label: { en: 'No Upkeep (Silted Tanks)', te: 'నిర్వహణ లేని చెరువులు', hi: 'बिना रखरखाव (गाद जमा)' } }, // VERIFY
    },
    cropDemand: {
      'millet-shift': { demandDelta: -4, farmerResilienceDelta: 3, label: { en: 'Millets + Drip Irrigation', te: 'చిరుధాన్యాలు + డ్రిప్ సాగు', hi: 'बाजरा + ड्रिप सिंचाई' } }, // VERIFY
      mixed: { demandDelta: 0, farmerResilienceDelta: 2, label: { en: 'Balanced Pulses & Paddy', te: 'పప్పుధాన్యాలు & వరి మిశ్రమం', hi: 'दालें और धान मिश्रण' } }, // VERIFY
      'water-intensive': { demandDelta: 8, farmerResilienceDelta: 4, label: { en: 'Double-Crop Flooded Paddy', te: 'రెండు పంటల వరి', hi: 'दोहरी सिंचित धान फसल' } }, // VERIFY
    },
  },
};

module.exports = AQUIFER_CONFIG;
