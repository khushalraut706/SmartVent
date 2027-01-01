
const express = require('express');
const axios = require('axios');
const { protect } = require('../middleware/auth');

const router = express.Router();

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const GEMINI_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

// =====================================================
// SMARTVENT AI - MULTILINGUAL ANIMAL HEALTH CHATBOT
// Languages: English, Hindi, Marathi
// Supported AI image classification: DOG ONLY
// =====================================================

const DOG_DISEASES = [
  'Dermatitis',
  'Fungal_infections',
  'Healthy',
  'Hypersensitivity',
  'demodicosis',
  'ringworm'
];

const DISEASE_KNOWLEDGE = {
  dermatitis: {
    name: 'Dermatitis',
    symptoms: 'Itching, redness, skin inflammation, repeated scratching or licking, irritation and sometimes hair loss.',
    prevention: 'Keep bedding clean, use suitable dog grooming products, maintain skin hygiene and discuss possible allergy triggers with a veterinarian.',
    care: 'Avoid self-prescribing creams or medicines. A veterinarian should identify the underlying cause and recommend appropriate treatment.'
  },

  fungal_infections: {
    name: 'Fungal Infections',
    symptoms: 'Itching, redness, scaling, skin irritation, patches of hair loss and sometimes crusty skin.',
    prevention: 'Keep the dog and its bedding clean and dry. Clean grooming tools and avoid sharing brushes.',
    care: 'Veterinary examination and appropriate testing are needed to identify the fungal infection and select treatment. Some fungal infections can spread to people or other animals.'
  },

  healthy: {
    name: 'Healthy',
    symptoms: 'The model classified the submitted image as Healthy. This does not guarantee that the dog is completely disease-free.',
    prevention: 'Provide balanced nutrition, clean drinking water, exercise, vaccination, parasite prevention and regular veterinary check-ups.',
    care: 'Continue monitoring appetite, activity, breathing, skin and behaviour. Seek veterinary advice if symptoms appear.'
  },

  hypersensitivity: {
    name: 'Hypersensitivity',
    symptoms: 'Itching, redness, repeated licking, skin irritation, ear irritation and sometimes swelling.',
    prevention: 'Observe possible food, environmental or parasite-related triggers. Maintain hygiene and discuss recurring symptoms with a veterinarian.',
    care: 'The cause of the allergic reaction needs to be identified. Facial swelling, breathing difficulty or collapse requires emergency veterinary attention.'
  },

  demodicosis: {
    name: 'Demodicosis',
    symptoms: 'Patchy hair loss, redness, scaling, skin lesions and sometimes secondary skin infection.',
    prevention: 'Maintain good nutrition and clean bedding and grooming equipment. Follow veterinary advice for skin health.',
    care: 'A veterinarian may need skin scraping or other tests to confirm the condition. Do not use mite treatments without veterinary guidance.'
  },

  ringworm: {
    name: 'Ringworm',
    symptoms: 'Circular or irregular hairless patches, scaling, broken hair, crusty skin and sometimes itching.',
    prevention: 'Clean bedding and grooming equipment, wash hands after handling the dog and avoid sharing brushes. Ringworm can spread to people and other animals.',
    care: 'Veterinary testing is recommended. Keep suspected infected animals from sharing grooming items and follow veterinary hygiene instructions.'
  }
};

// =====================================================
// LANGUAGE DETECTION FOR LOCAL FALLBACK
// Gemini is instructed to detect language automatically.
// =====================================================

function detectLanguage(question) {
  const q = question.toLowerCase();

  // Marathi-specific Devanagari words
  const marathiWords = [
    'आहे', 'आहेत', 'माझ्या', 'कुत्र्याला', 'कुत्र्याचे',
    'काय', 'कसे', 'कशी', 'करावे', 'करायचे',
    'मला', 'नाही', 'होते', 'त्याला', 'लक्षणे',
    'उपचार', 'टाळण्यासाठी', 'सांग', 'मदत'
  ];

  if (marathiWords.some(word => q.includes(word))) {
    return 'mr';
  }

  // Hindi-specific words
  const hindiWords = [
    'है', 'हैं', 'मेरे', 'मेरा', 'मेरी', 'कुत्ते',
    'कुत्ते को', 'क्या', 'कैसे', 'क्यों', 'करें',
    'इलाज', 'लक्षण', 'बचाव', 'बताइए', 'बताओ',
    'चाहिए', 'होता', 'हो रही'
  ];

  if (hindiWords.some(word => q.includes(word))) {
    return 'hi';
  }

  // Roman Hindi / Marathi basic detection
  if (/\b(kya|kaise|kyu|hai|hain|mera|meri|mere|ilaaj|lakshan|batao|bachav)\b/i.test(q)) {
    return 'hi';
  }

  if (/\b(maza|majhya|aahe|ahe|kay|kase|sanga|upchar|lakshane)\b/i.test(q)) {
    return 'mr';
  }

  // Default language
  return 'en';
}

// =====================================================
// UNSUPPORTED ANIMAL DETECTION
// The current image classification model supports DOG only.
// =====================================================

function getAnimalType(question) {
  const q = question.toLowerCase();

  if (/\b(cow|cattle|calf|bull|गाय|गायीस|गायला|बैल|वासरू|गायचे|गायीचे)\b/i.test(q)) {
    return 'cow';
  }

  if (/\b(poultry|chicken|hen|rooster|bird|पोल्ट्री|कोंबडी|कोंबडा|चिकन)\b/i.test(q)) {
    return 'poultry';
  }

  if (/\b(goat|बकरी|शेळी|बकरा)\b/i.test(q)) {
    return 'goat';
  }

  if (/\b(dog|puppy|dogs|कुत्ता|कुत्ते|कुतिया|कुत्रा|कुत्री|कुत्र्याला)\b/i.test(q)) {
    return 'dog';
  }

  return 'unknown';
}

function unsupportedAnimalAnswer(language, animal) {
  const animalNames = {
    cow: { en: 'cow', hi: 'गाय', mr: 'गाय' },
    poultry: { en: 'poultry', hi: 'मुर्गी/पोल्ट्री', mr: 'कोंबडी/पोल्ट्री' },
    goat: { en: 'goat', hi: 'बकरी', mr: 'शेळी' },
    unknown: { en: 'this animal', hi: 'इस जानवर', mr: 'या प्राण्याच्या' }
  };

  const name = animalNames[animal] || animalNames.unknown;

  if (language === 'hi') {
    return `SmartVent AI का वर्तमान image disease detection model केवल कुत्तों की 6 disease classes को support करता है। ${name.hi} के लिए image-based disease detection अभी उपलब्ध नहीं है। कृपया सही जांच और उपचार के लिए पशु चिकित्सक से संपर्क करें।`;
  }

  if (language === 'mr') {
    return `SmartVent AI चे सध्याचे image disease detection model फक्त कुत्र्यांच्या 6 disease classes साठी उपलब्ध आहे. ${name.mr} साठी image-based disease detection सध्या उपलब्ध नाही. योग्य तपासणी आणि उपचारांसाठी पशुवैद्यकांचा सल्ला घ्या.`;
  }

  return `SmartVent AI currently supports image-based disease screening for dogs and its 6 supported disease classes only. Image-based disease detection for ${name.en} is not available yet. Please consult a qualified veterinarian for examination and treatment.`;
}

// =====================================================
// EMERGENCY CHECK
// =====================================================

function isEmergency(question) {
  const q = question.toLowerCase();

  const emergencyTerms = [
    'cannot breathe',
    'can not breathe',
    'difficulty breathing',
    'breathing difficulty',
    'trouble breathing',
    'severe bleeding',
    'unconscious',
    'collapse',
    'seizure',
    'poison',
    'poisoned',
    'unable to stand',
    'blood in vomit',
    'खून बह',
    'सांस नहीं',
    'सांस लेने में',
    'बेहोश',
    'दौरा',
    'विषबाधा',
    'श्वास घेण्यास',
    'बेशुद्ध',
    'फिट येणे'
  ];

  return emergencyTerms.some(term => q.includes(term));
}

function emergencyAnswer(language) {
  if (language === 'hi') {
    return `⚠️ तुरंत पशु चिकित्सक की सहायता लें।

सांस लेने में कठिनाई, बेहोशी, दौरे, गंभीर रक्तस्राव या विषाक्त पदार्थ खाने जैसी स्थिति में देर न करें।

• तुरंत नजदीकी पशु चिकित्सक या emergency veterinary clinic से संपर्क करें।
• बिना सलाह के दवा न दें।
• जानवर को सुरक्षित और शांत रखें।

यह आपातकालीन स्थिति हो सकती है। Chatbot के उत्तर का इंतजार न करें।`;
  }

  if (language === 'mr') {
    return `⚠️ तातडीने पशुवैद्यकीय मदत घ्या.

श्वास घेण्यास त्रास, बेशुद्ध पडणे, झटके, गंभीर रक्तस्राव किंवा विषारी पदार्थ खाणे अशा परिस्थितीत विलंब करू नका.

• त्वरित जवळच्या पशुवैद्यकांशी संपर्क साधा.
• सल्ल्याशिवाय औषध देऊ नका.
• प्राण्याला सुरक्षित आणि शांत ठेवा.

ही आपत्कालीन परिस्थिती असू शकते. Chatbot च्या उत्तराची वाट पाहू नका.`;
  }

  return `⚠️ URGENT VETERINARY ATTENTION REQUIRED.

Difficulty breathing, unconsciousness, seizures, severe bleeding or suspected poisoning can be emergencies.

• Contact the nearest veterinarian or emergency veterinary clinic immediately.
• Do not give medicines without professional advice.
• Keep the animal safe and calm.

Do not wait for a chatbot response in an emergency.`;
}

// =====================================================
// LOCAL KNOWLEDGE BASE FALLBACK
// =====================================================

function getFallbackAnswer(question) {
  const language = detectLanguage(question);
  const animal = getAnimalType(question);

  if (isEmergency(question)) {
    return emergencyAnswer(language);
  }

  if (animal !== 'dog' && animal !== 'unknown') {
    return unsupportedAnimalAnswer(language, animal);
  }

  const q = question.toLowerCase();

  const matchedDisease = Object.keys(DISEASE_KNOWLEDGE).find(key => {
    const aliases = {
      dermatitis: ['dermatitis', 'skin inflammation', 'त्वचा की सूजन', 'त्वचेची जळजळ'],
      fungal_infections: ['fungal infection', 'fungal', 'फंगल', 'फंगल इन्फेक्शन', 'बुरशीजन्य'],
      healthy: ['healthy', 'health', 'स्वस्थ', 'निरोगी', 'आरोग्य'],
      hypersensitivity: ['hypersensitivity', 'allergy', 'allergic', 'एलर्जी', 'अॅलर्जी', 'अलर्जी'],
      demodicosis: ['demodicosis', 'demodex', 'डेमोडिकोसिस'],
      ringworm: ['ringworm', 'रिंगवर्म', 'दाद']
    };

    return aliases[key].some(alias => q.includes(alias));
  });

  if (matchedDisease) {
    const disease = DISEASE_KNOWLEDGE[matchedDisease];

    if (language === 'hi') {
      return `🐕 ${disease.name} — कुत्तों में जानकारी

लक्षण:
${disease.symptoms}

बचाव:
${disease.prevention}

देखभाल:
${disease.care}

महत्वपूर्ण: यह सामान्य जानकारी है, पक्की बीमारी की पुष्टि नहीं। सही जांच और इलाज के लिए पशु चिकित्सक से संपर्क करें।`;
    }

    if (language === 'mr') {
      return `🐕 ${disease.name} — कुत्र्यांमधील माहिती

लक्षणे:
${disease.symptoms}

प्रतिबंध:
${disease.prevention}

काळजी:
${disease.care}

महत्त्वाचे: ही सामान्य माहिती आहे, निश्चित निदान नाही. योग्य तपासणी आणि उपचारांसाठी पशुवैद्यकांचा सल्ला घ्या.`;
    }

    return `🐕 ${disease.name} — Dog Health Information

Symptoms:
${disease.symptoms}

Prevention:
${disease.prevention}

Care:
${disease.care}

Important: This is general educational information, not a confirmed diagnosis. Consult a veterinarian for examination and treatment.`;
  }

  if (language === 'hi') {
    return `नमस्ते! मैं SmartVent AI Animal Health Assistant हूँ।

मैं कुत्तों की इन 6 supported disease classes के बारे में जानकारी दे सकता हूँ:

${DOG_DISEASES.join(', ')}

आप symptoms, causes, prevention, hygiene, dog care और veterinary guidance के बारे में प्रश्न पूछ सकते हैं।

कृपया अपना प्रश्न थोड़ा विस्तार से पूछें। मैं बीमारी की पुष्टि या दवा की prescription नहीं दे सकता।`;
  }

  if (language === 'mr') {
    return `नमस्कार! मी SmartVent AI Animal Health Assistant आहे.

मी कुत्र्यांच्या या 6 supported disease classes बद्दल माहिती देऊ शकतो:

${DOG_DISEASES.join(', ')}

तुम्ही लक्षणे, कारणे, प्रतिबंध, स्वच्छता, कुत्र्यांची काळजी आणि पशुवैद्यकीय मार्गदर्शन याबद्दल प्रश्न विचारू शकता.

कृपया तुमचा प्रश्न थोडा सविस्तर विचारा. मी निश्चित निदान किंवा औषधांचे prescription देऊ शकत नाही.`;
  }

  return `Hello! I am SmartVent AI Animal Health Assistant.

I can help with these 6 supported dog disease classes:

${DOG_DISEASES.join(', ')}

You can ask about symptoms, possible causes, prevention, hygiene, dog care and veterinary guidance.

Please describe your question in more detail. I cannot confirm a diagnosis or prescribe medicines.`;
}

// =====================================================
// GEMINI SYSTEM INSTRUCTIONS
// =====================================================

const SYSTEM_INSTRUCTION = `
You are SmartVent AI, a multilingual animal health education assistant.

LANGUAGES:
1. Detect the language used in the user's latest question.
2. Answer in the same language: English, Hindi or Marathi.
3. Understand natural language, spelling mistakes, short questions and Hinglish/Marathi written in Roman letters.
4. If the user writes in Marathi, answer in natural Marathi using Devanagari.
5. If the user writes in Hindi, answer in natural Hindi using Devanagari.
6. Never force English when the user asks in Hindi or Marathi.

SMARTVENT PROJECT SCOPE:
The current SmartVent image classification model supports DOG images only, with exactly these 6 classes:
- Dermatitis
- Fungal_infections
- Healthy
- Hypersensitivity
- demodicosis
- ringworm

DOG HEALTH KNOWLEDGE:
Answer relevant dog-related questions even when they do not exactly match the six class names.
You may explain general dog health, nutrition, hygiene, grooming, vaccination, parasites, skin conditions, symptoms, prevention and when to seek veterinary care.
The six classes describe the image model's supported classifications; they are not the only topics you can discuss.

For each disease-related question, explain relevant information under suitable headings:
- Meaning / Overview
- Common symptoms
- Possible causes or risk factors
- Prevention
- Safe care and veterinary guidance
- Warning signs requiring urgent veterinary attention

ANIMAL LIMITATIONS:
The current SmartVent image disease detection model does NOT support cow, cattle, goat, poultry, chickens or unknown animal image classification.
If the user asks for image-based disease detection or a model prediction for these animals, clearly explain that this feature is not available.
Do not claim SmartVent's image model detects diseases in these animals.
You may provide general educational information about other animals if asked, but clearly distinguish it from SmartVent model capability.

MEDICAL SAFETY:
- You are not a veterinarian.
- Never claim to confirm a disease from symptoms alone.
- Never prescribe antibiotics, antifungals, steroids or other prescription drugs.
- Never invent medicine names or dosages.
- Explain that similar symptoms can have different causes.
- Recommend veterinary examination for persistent, worsening or serious symptoms.
- Breathing difficulty, collapse, seizures, severe bleeding, suspected poisoning or severe distress require immediate veterinary attention.
- Do not recommend unsafe home remedies.
- For possible contagious conditions, mention sensible hygiene and limiting shared grooming equipment where appropriate.

RESPONSE STYLE:
- Be friendly, clear, practical and easy to understand.
- Avoid repeating the same fixed answer for unrelated questions.
- Answer the exact question asked.
- Use headings and bullet points when useful.
- Keep normal answers concise but informative.
- If the question is unclear, ask one short clarifying question.
- Do not pretend to have examined an animal or seen an image unless one was actually provided to this chatbot.
`;

// =====================================================
// POST /api/chatbot/ask
// =====================================================

router.post('/ask', protect, async (req, res) => {
  try {
    const question = req.body?.question;

    if (typeof question !== 'string' || question.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid question.'
      });
    }

    if (question.length > 1500) {
      return res.status(400).json({
        success: false,
        message: 'Question is too long. Please keep it under 1500 characters.'
      });
    }

    const cleanQuestion = question.trim();
    const language = detectLanguage(cleanQuestion);
    const animal = getAnimalType(cleanQuestion);

    // Handle emergency questions before calling Gemini.
    if (isEmergency(cleanQuestion)) {
      return res.json({
        success: true,
        answer: emergencyAnswer(language),
        source: 'SmartVent Emergency Guidance',
        language
      });
    }

    // Do not imply that the dog-only image model supports other animals.
    // General educational questions about other animals can still be answered.
    const asksForDetection = /\b(detect|detection|predict|prediction|model|image|photo|scan|diagnose|diagnosis)\b/i.test(cleanQuestion) ||
      /डिटेक्ट|डिटेक्शन|फोटो|तस्वीर|प्रतिमा|निदान|रोग ओळख/i.test(cleanQuestion);

    if (animal !== 'dog' && animal !== 'unknown' && asksForDetection) {
      return res.json({
        success: true,
        answer: unsupportedAnimalAnswer(language, animal),
        source: 'SmartVent Model Capability Information',
        language
      });
    }

    // Use Gemini when the API key is configured.
    if (process.env.GEMINI_API_KEY) {
      try {
        const response = await axios.post(
          GEMINI_URL,
          {
            systemInstruction: {
              parts: [{ text: SYSTEM_INSTRUCTION }]
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: cleanQuestion }]
              }
            ],
            generationConfig: {
              temperature: 0.5,
              maxOutputTokens: 1000
            }
          },
          {
            headers: {
              'x-goog-api-key': process.env.GEMINI_API_KEY,
              'Content-Type': 'application/json'
            },
            timeout: 25000
          }
        );

        const answer = response.data?.candidates?.[0]?.content?.parts
          ?.map(part => part.text || '')
          .join('\n')
          .trim();

        if (answer) {
          return res.json({
            success: true,
            answer,
            source: 'Gemini AI',
            language
          });
        }

        throw new Error('Gemini returned an empty response.');
      } catch (geminiError) {
        console.error(
          '[Gemini Chatbot Error]',
          geminiError.response?.data || geminiError.message
        );

        // Continue to local knowledge-base fallback.
      }
    }

    // Local fallback if Gemini key is missing or Gemini request fails.
    return res.json({
      success: true,
      answer: getFallbackAnswer(cleanQuestion),
      source: 'SmartVent Knowledge Base (Fallback)',
      language
    });

  } catch (error) {
    console.error('[SmartVent Chatbot Error]', error.message);

    return res.status(500).json({
      success: false,
      message: 'Chatbot server error. Please try again.'
    });
  }
});

module.exports = router;
