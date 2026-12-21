// VERIFY: Lifecycle kgCO2e totals and Scope 1/2/3 shares below are illustrative educational ranges.
// Fill verified LCA citations in each product's `source` field before setting `reviewed: true`.

const PRODUCTS = [
  {
    id: 'cx-steel-bottle',
    name: { en: 'Stainless Steel Water Bottle (500 g)', te: 'స్టెయిన్‌లెస్ స్టీల్ వాటర్ బాటిల్', hi: 'स्टेनलेस स्टील की पानी की बोतल' },
    icon: '🧴',
    totalKgCo2e: 4.5, // VERIFY: approximate primary/recycled steel bottle cradle-to-gate range
    minSlider: 0.5,
    maxSlider: 15.0,
    step: 0.5,
    hotspotId: 'act-smelting',
    source: 'TODO: verify stainless steel bottle LCA study',
    reviewed: false,
    activities: [
      { id: 'act-smelting', label: { en: 'Upstream iron ore mining & blast-furnace steel', te: 'ముడి ఇనుము తవ్వకం & స్టీల్ తయారీ', hi: 'लौह अयस्क खनन और इस्पात निर्माण' }, scope: 'scope3', sharePct: 68 }, // VERIFY
      { id: 'act-stamping', label: { en: 'Purchased grid electricity for bottle pressing', te: 'బాటిల్ ప్రెస్సింగ్ కోసం గ్రిడ్ విద్యుత్', hi: 'बोतल निर्माण के लिए ग्रिड बिजली' }, scope: 'scope2', sharePct: 22 }, // VERIFY
      { id: 'act-van', label: { en: 'Company delivery vans running on diesel', te: 'కంపెనీ డీజిల్ డెలివరీ వ్యాన్లు', hi: 'कंपनी की अपनी डीज़ल डिलीवरी वैन' }, scope: 'scope1', sharePct: 10 }, // VERIFY
    ],
    explanation: {
      en: 'Most lifecycle emissions sit in upstream metal extraction (Scope 3). Using high-recycled steel and reusing one bottle for years amortizes that footprint far below single-use plastics.',
      te: 'ఎక్కువ ఉద్గారాలు ముడి లోహ తయారీ (Scope 3)లో ఉంటాయి. సంవత్సరాల పాటు వాడితే ప్లాస్టిక్ కంటే ఎంతో మేలు.',
      hi: 'अधिकांश उत्सर्जन कच्चे इस्पात उत्पादन (Scope 3) में होता है। वर्षों तक पुनः उपयोग करने से इसका प्रभाव सिंगल-यूज़ प्लास्टिक से काफी कम हो जाता है।',
    },
  },
  {
    id: 'cx-smartphone',
    name: { en: 'Budget Smartphone (1-year use)', te: 'స్మార్ట్‌ఫోన్ (1 సంవత్సరం వినియోగం)', hi: 'बजट स्मार्टफोन (1 वर्ष उपयोग)' },
    icon: '📱',
    totalKgCo2e: 55.0, // VERIFY: typical smartphone manufacturing + 1yr charging estimate (~45-70 kgCO2e)
    minSlider: 5,
    maxSlider: 150,
    step: 5,
    hotspotId: 'act-chips',
    source: 'TODO: verify smartphone cradle-to-grave LCA benchmark',
    reviewed: false,
    activities: [
      { id: 'act-chips', label: { en: 'Upstream microchip, battery & display supply chain', te: 'మైక్రోచిప్ & బ్యాటరీ సరఫరా గొలుసు', hi: 'माइक्रोचिप, बैटरी और डिस्प्ले आपूर्ति श्रृंखला' }, scope: 'scope3', sharePct: 78 }, // VERIFY
      { id: 'act-assembly-grid', label: { en: 'Purchased grid electricity at assembly plant', te: 'అసెంబ్లీ ప్లాంట్ గ్రిడ్ విద్యుత్', hi: 'असेंबली प्लांट की खरीदी गई ग्रिड बिजली' }, scope: 'scope2', sharePct: 17 }, // VERIFY
      { id: 'act-backup-gen', label: { en: 'On-site diesel backup generators at plant', te: 'ప్లాంట్ వద్ద ఉన్న డీజిల్ జనరేటర్లు', hi: 'फैक्ट्री परिसर के डीज़ल बैकअप जनरेटर' }, scope: 'scope1', sharePct: 5 }, // VERIFY
    ],
    explanation: {
      en: 'Nearly four-fifths of a smartphone’s footprint occurs in semiconductor and battery manufacturing (Scope 3) before you turn it on—making device longevity (4–5 years) the top decarbonization lever.',
      te: 'ఫోన్ తయారీ (Scope 3)లో 78% ఉద్గారాలు ఉంటాయి, కాబట్టి ఫోన్‌ను ఎక్కువ కాలం వాడటం కీలకం.',
      hi: 'स्मार्टफोन के लगभग 78% उत्सर्जन चिप और बैटरी निर्माण (Scope 3) में होते हैं—इसलिए फोन को लंबे समय तक चलाना सबसे प्रभावी कदम है।',
    },
  },
  {
    id: 'cx-cement-bag',
    name: { en: '50 kg Portland Cement Bag', te: '50 కిలోల సిమెంట్ బస్తా', hi: '50 किग्रा पोर्टलैंड सीमेंट बैग' },
    icon: '🧱',
    totalKgCo2e: 40.0, // VERIFY: ~0.7-0.9 kgCO2e/kg OPC cement benchmark
    minSlider: 5,
    maxSlider: 100,
    step: 5,
    hotspotId: 'act-clinker',
    source: 'TODO: verify Indian cement kiln emission intensity (GNR/CMA)',
    reviewed: false,
    activities: [
      { id: 'act-clinker', label: { en: 'Direct limestone calcination & coal in company kiln', te: 'కంపెనీ బట్టీలో సున్నపురాయి కల్సినేషన్ & బొగ్గు', hi: 'कंपनी भट्ठे में चूना पत्थर कैल्सीनेशन और कोयला दहन' }, scope: 'scope1', sharePct: 82 }, // VERIFY
      { id: 'act-grinding-power', label: { en: 'Purchased grid power for clinker grinding mills', te: 'గ్రైండింగ్ మిల్లులకు గ్రిడ్ విద్యుత్', hi: 'ग्राइंडिंग मिलों के लिए खरीदी गई ग्रिड बिजली' }, scope: 'scope2', sharePct: 10 }, // VERIFY
      { id: 'act-retail-freight', label: { en: 'Third-party dealer truck transport to site', te: 'డీలర్ ట్రక్కుల రవాణా', hi: 'डीलर के बाहरी ट्रकों द्वारा ढुलाई' }, scope: 'scope3', sharePct: 8 }, // VERIFY
    ],
    explanation: {
      en: 'Unlike electronics, cement emissions are dominated by Scope 1—chemical CO2 released directly when heating limestone in the kiln! Blending fly ash or slag into PCC/PSC slashes clinker Scope 1 intensity.',
      te: 'సిమెంట్‌లో ఎక్కువ భాగం కంపెనీ బట్టీలో నేరుగా వచ్చే Scope 1 ఉద్గారాలు. ఫ్లై యాష్ కలపడం ద్వారా వీటిని తగ్గించవచ్చు.',
      hi: 'सीमेंट में अधिकांश उत्सर्जन कंपनी भट्ठे से सीधे निकलने वाली प्रक्रिया (Scope 1) से होता है—फ्लाई ऐश/स्लैग मिश्रण इसे काफी घटाता है।',
    },
  },
];

module.exports = { PRODUCTS };
