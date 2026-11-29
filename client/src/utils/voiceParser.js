// Multilingual Voice Command Parser (English, Hindi, Marathi)

const DEVANAGARI_DIGITS = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

function normalizeDigits(text) {
  return String(text || '').replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] || d);
}

export function parseVoiceCommand(rawText) {
  const normalized = normalizeDigits(rawText).toLowerCase().trim();

  // Extract entities
  let crop = null;
  if (/\b(onion|onions|pyaj|pyaaz|kanda)\b|प्याज|कांदा/.test(normalized)) crop = 'Onion';
  else if (/\b(tomato|tomatoes|tamatar)\b|टमाटर|टोमॅटो/.test(normalized)) crop = 'Tomato';
  else if (/\b(soybean|soya|soyabean)\b|सोयाबीन/.test(normalized)) crop = 'Soybean';
  else if (/\b(wheat|gehu|gehun|gahu)\b|गेहूं|गहू/.test(normalized)) crop = 'Wheat';

  let grade = null;
  if (/grade\s*a|ग्रेड\s*a|ग्रेड\s*ए|उत्तम|best quality/.test(normalized)) grade = 'Grade A';
  else if (/grade\s*b|ग्रेड\s*b|ग्रेड\s*बी|मध्यम/.test(normalized)) grade = 'Grade B';
  else if (/grade\s*c|ग्रेड\s*c|ग्रेड\s*सी|सामान्य|साधारण/.test(normalized)) grade = 'Grade C';

  let transportType = null;
  if (/shared|fpo|साझा|सामायिक|group truck/.test(normalized)) transportType = 'Shared FPO Truck';
  else if (/own|स्वतः|अपना/.test(normalized)) transportType = 'Own Vehicle';
  else if (/mini|truck|मिनी|ट्रक/.test(normalized)) transportType = 'Mini-Truck';

  let quantity = null;
  const qtyMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:quintal|quintals|q\b|क्विंटल|किवंटल)?/);
  if (qtyMatch && /(\d+)/.test(normalized)) {
    const num = Number(qtyMatch[1]);
    if (Number.isFinite(num) && num > 0 && num <= 5000) {
      quantity = num;
    }
  }

  // Detect intents
  // 1. Bidding queries
  if (
    /highest bid|best buyer|compare.*bid|read.*bid|बोली|खरीदार|सर्वाधिक बोली|ऑफर/.test(normalized) &&
    !/open live bidding|लाइव बोली खोलें|थेट बोली उघडा/.test(normalized)
  ) {
    return {
      intent: 'READ_BIDS',
      entities: { crop, grade, quantity, transportType },
      targetRoute: '/bidding',
    };
  }

  // 2. Reminders
  if (/read.*reminder|my reminder|अलर्ट|रिमाइंडर|आठवण/.test(normalized)) {
    return {
      intent: 'READ_REMINDERS',
      entities: {},
      targetRoute: '/reminders',
    };
  }

  // 3. Explain Grade
  if (/explain grade|grading|ग्रेड.*समझा|प्रतवारी/.test(normalized)) {
    return {
      intent: 'EXPLAIN_GRADE',
      entities: { grade: grade || 'Grade A' },
      targetRoute: '/grading',
    };
  }

  // 4. Help
  if (/help me|how to use|मदद|सहायता|कसे वापरावे/.test(normalized)) {
    return {
      intent: 'HELP',
      entities: {},
      targetRoute: null,
    };
  }

  // 5. Calculator / Profit / Best Mandi commands
  if (
    crop ||
    quantity ||
    grade ||
    transportType ||
    /profit|calculate|best mandi|mandi price|मुनाफा|नफा|मंडी भाव|बाजारभाव/.test(normalized)
  ) {
    return {
      intent: 'CALCULATOR',
      entities: { crop, grade, quantity, transportType },
      shouldCalculate: /calculate|profit|best mandi|मुनाफा|नफा|मोजा|निकालें|show/.test(normalized),
      targetRoute: '/mandis',
    };
  }

  // 6. Direct Navigation Commands
  if (/group|collective|समूह|गट/.test(normalized)) {
    return { intent: 'NAVIGATE', targetRoute: '/groups', labelKey: 'nav.groups' };
  }
  if (/bidding|bid|बोली/.test(normalized)) {
    return { intent: 'NAVIGATE', targetRoute: '/bidding', labelKey: 'nav.bidding' };
  }
  if (/order|tracker|payment|ऑर्डर|व्यवहार|पैसे/.test(normalized)) {
    return { intent: 'NAVIGATE', targetRoute: '/orders', labelKey: 'nav.orders' };
  }
  if (/warehouse|store|storage|गोदाम|साठवणूक|भंडारण/.test(normalized)) {
    return { intent: 'NAVIGATE', targetRoute: '/storage', labelKey: 'nav.storage' };
  }
  if (/impact|प्रभाव/.test(normalized)) {
    return { intent: 'NAVIGATE', targetRoute: '/impact', labelKey: 'nav.impact' };
  }
  if (/mandi|मंडी|बाजार/.test(normalized)) {
    return { intent: 'NAVIGATE', targetRoute: '/mandis', labelKey: 'nav.mandis' };
  }
  if (/home|dashboard|होम|मुख्य/.test(normalized)) {
    return { intent: 'NAVIGATE', targetRoute: '/', labelKey: 'nav.home' };
  }

  return {
    intent: 'UNKNOWN',
    entities: {},
    targetRoute: null,
  };
}
