// VERIFY: Emission factors, cumulative CO2 budget, and delayed policy impacts below are
// illustrative teaching parameters for an Indian metro 10-year transition model.
// Fill exact citations in each entry's `source` field before setting `reviewed: true`.

const INITIAL_BUDGET_MT = 420; // VERIFY
const TOTAL_YEARS = 10;
const BASE_EMISSIONS = {
  power: 24, // VERIFY (MtCO2/yr)
  transport: 15, // VERIFY
  buildings: 11, // VERIFY
};

const POLICIES = {
  power: [
    {
      id: 'pow-coal-hold',
      label: { en: 'Keep Existing Coal Baseline', te: 'ప్రస్తుత బొగ్గు విద్యుత్ కొనసాగించు', hi: 'वर्तमान कोयला आधार बनाए रखें' },
      immediateDelta: 0, // VERIFY
      delayedDelta: 1, // VERIFY (rising cooling load)
      delayYears: 2,
      reliabilityDelta: 2,
      source: 'TODO: verify CEA baseline grid emission factor',
      reviewed: false,
      insight: {
        en: 'Keeping coal stabilizes near-term supply, but rising summer cooling demand steadily erodes the carbon budget.',
        te: 'బొగ్గు ఆధారిత విద్యుత్ వెంటనే స్థిరంగా ఉన్నా, దీర్ఘకాలంలో కార్బన్ బడ్జెట్‌ను తగ్గిస్తుంది.',
        hi: 'कोयला बनाए रखने से तुरंत आपूर्ति स्थिर रहती है, लेकिन बढ़ती मांग से कार्बन बजट जल्दी खत्म होता है।',
      },
    },
    {
      id: 'pow-solar-rush',
      label: { en: 'Solar Parks Without Storage', te: 'నిల్వ లేకుండా సోలార్ పార్కులు', hi: 'भंडारण रहित सौर पार्क' },
      immediateDelta: -4, // VERIFY
      delayedDelta: -5, // VERIFY
      delayYears: 2,
      reliabilityDelta: -8,
      source: 'TODO: verify solar ramping & evening peak balancing factor',
      reviewed: false,
      insight: {
        en: 'Adding daytime solar cuts fuel emissions quickly, but evening peaks strain reliability without grid storage.',
        te: 'సౌర విద్యుత్ ఉద్గారాలను తగ్గిస్తుంది కానీ నిల్వ లేకపోతే సాయంత్రం లోడ్ భారం పెరుగుతుంది.',
        hi: 'सौर ऊर्जा दिन में उत्सर्जन घटाती है, पर बैटरी भंडारण के बिना शाम के पीक लोड पर ग्रिड दबाव बढ़ता है।',
      },
    },
    {
      id: 'pow-solar-bess',
      label: { en: 'Solar + Grid Battery Storage', te: 'సోలార్ + గ్రిడ్ బ్యాటరీ నిల్వ', hi: 'सौर + ग्रिड बैटरी भंडारण' },
      immediateDelta: -2, // VERIFY
      delayedDelta: -9, // VERIFY
      delayYears: 2,
      reliabilityDelta: 5,
      source: 'TODO: verify solar + BESS decarbonization factor',
      reviewed: false,
      insight: {
        en: 'Paired storage takes 2 years to build, then absorbs daytime solar to replace evening coal peaking cleanly.',
        te: 'బ్యాటరీ నిల్వ నిర్మాణానికి 2 ఏళ్లు పట్టినా, తర్వాత రాత్రిపూట బొగ్గు అవసరాన్ని గణనీయంగా తగ్గిస్తుంది.',
        hi: 'बैटरी भंडारण बनने में 2 साल लगते हैं, फिर यह शाम के कोयला पीक को स्वच्छ ऊर्जा से बदल देता है।',
      },
    },
  ],
  transport: [
    {
      id: 'tr-flyover',
      label: { en: 'Expand Urban Highways', te: 'నగర ఫ్లైఓవర్లు పెంచండి', hi: 'शहरी राजमार्ग विस्तार' },
      immediateDelta: 1, // VERIFY
      delayedDelta: 2, // VERIFY (induced private car growth)
      delayYears: 2,
      reliabilityDelta: 0,
      source: 'TODO: verify induced-demand urban VKT factor',
      reviewed: false,
      insight: {
        en: 'Wider highways ease jams briefly before induced private-car traffic raises transport emissions further.',
        te: 'పెద్ద రోడ్లు తాత్కాలికంగా ట్రాఫిక్ తగ్గించినా, వ్యక్తిగత కార్లను పెంచి ఉద్గారాలు పెంచుతాయి.',
        hi: 'चौड़ी सड़कें कुछ समय जाम घटाती हैं, फिर निजी कारों को बढ़ाकर उत्सर्जन बढ़ा देती हैं।',
      },
    },
    {
      id: 'tr-ev-buses',
      label: { en: 'Electric Bus Fleet & Metro Feeder', te: 'ఎలక్ట్రిక్ బస్సులు & మెట్రో ఫీడర్లు', hi: 'इलेक्ट्रिक बसें और मेट्रो फीडर' },
      immediateDelta: -1, // VERIFY
      delayedDelta: -5, // VERIFY
      delayYears: 2,
      reliabilityDelta: -1,
      source: 'TODO: verify mode-shift modal factor per passenger-km',
      reviewed: false,
      insight: {
        en: 'Dedicated bus corridors and metro feeders shift thousands off single-occupancy vehicles once routes mature.',
        te: 'ఎలక్ట్రిక్ బస్సుల నెట్‌వర్క్ పూర్తిస్థాయిలో నడిచినప్పుడు వ్యక్తిగత వాహనాల కాలుష్యం తగ్గుతుంది.',
        hi: 'इलेक्ट्रिक बस और मेट्रो फीडर नेटवर्क परिपक्व होने पर निजी वाहनों का उत्सर्जन तेजी से घटता है।',
      },
    },
    {
      id: 'tr-freight-rail',
      label: { en: 'Electrify Rail & Cycle Lanes', te: 'సరుకు రైలు & సైకిల్ ట్రాక్‌లు', hi: 'इलेक्ट्रिक माल ढुलाई और साइकिल लेन' },
      immediateDelta: -2, // VERIFY
      delayedDelta: -3, // VERIFY
      delayYears: 1,
      reliabilityDelta: 1,
      source: 'TODO: verify rail vs road diesel freight intensity',
      reviewed: false,
      insight: {
        en: 'Moving urban freight off diesel trucks and making short trips walkable steadily trims emissions with low grid load.',
        te: 'సరుకు రవాణాను రైలుపైకి మళ్లించడం మరియు సైకిల్ దారులు తక్కువ విద్యుత్ భారంతో కాలుష్యాన్ని తగ్గిస్తాయి.',
        hi: 'डीजल ट्रकों से माल ढुलाई रेल पर लाना और साइकिल लेन बनाना कम ग्रिड भार पर उत्सर्जन घटाता है।',
      },
    },
  ],
  buildings: [
    {
      id: 'bld-ac-business',
      label: { en: 'Standard Glass Towers', te: 'సాధారణ గాజు భవనాలు', hi: 'सामान्य कांच की इमारतें' },
      immediateDelta: 0, // VERIFY
      delayedDelta: 2, // VERIFY (heat island & cooling demand)
      delayYears: 2,
      reliabilityDelta: -3,
      source: 'TODO: verify ECBC commercial cooling demand growth',
      reviewed: false,
      insight: {
        en: 'Unshaded glass facades trap heat, driving up peak afternoon AC loads across the city grid.',
        te: 'నీడ లేని గాజు భవనాలు వేడిని నిల్వ చేసి మధ్యాహ్నం ఏసీ లోడ్‌ను పెంచుతాయి.',
        hi: 'बिना छांव वाले कांच के भवन गर्मी फंसाकर दोपहर की एसी बिजली मांग और ग्रिड दबाव बढ़ाते हैं।',
      },
    },
    {
      id: 'bld-cool-roofs',
      label: { en: 'Cool Roofs & Passive Shading Code', te: 'కూల్ రూఫ్స్ & షేడింగ్ నియమాలు', hi: 'कूल रूफ और पैसिव शेडिंग नियम' },
      immediateDelta: -1, // VERIFY
      delayedDelta: -3, // VERIFY
      delayYears: 2,
      reliabilityDelta: 4,
      source: 'TODO: verify cool-roof & shading peak-load reduction factor',
      reviewed: false,
      insight: {
        en: 'Reflective roofs and external shading trim indoor cooling demand, relieving peak grid strain while cutting CO2.',
        te: 'తెల్లని కూల్ రూఫ్స్ మరియు నీడ నిర్మాణాలు ఏసీ అవసరాన్ని తగ్గించి గ్రిడ్‌కు ఉపశమనం ఇస్తాయి.',
        hi: 'परावर्तक छतें और छांव वाले डिज़ाइन कूलिंग बिजली मांग घटाकर कार्बन और ग्रिड तनाव दोनों कम करते हैं।',
      },
    },
    {
      id: 'bld-district-efficiency',
      label: { en: 'Retrofits & Efficient Heat Pumps', te: 'భవన రెట్రోఫిట్స్ & హీట్ పంపులు', hi: 'भवन रेट्रोफिट और कुशल उपकरण' },
      immediateDelta: -1, // VERIFY
      delayedDelta: -4, // VERIFY
      delayYears: 2,
      reliabilityDelta: 2,
      source: 'TODO: verify commercial building retrofit factor',
      reviewed: false,
      insight: {
        en: 'Retrofitting chillers, LEDs, and appliance efficiency cuts baseline electricity emissions after roll-out.',
        te: 'సమర్థవంతమైన ఉపకరణాల మార్పిడి 2 ఏళ్లలో విద్యుత్ ఉద్గారాలను తగ్గిస్తుంది.',
        hi: 'पुराने उपकरणों व चिलर के उन्नयन से अगले दो वर्षों में बिजली से होने वाला उत्सर्जन घटता है।',
      },
    },
  ],
};

module.exports = {
  INITIAL_BUDGET_MT,
  TOTAL_YEARS,
  BASE_EMISSIONS,
  POLICIES,
};
