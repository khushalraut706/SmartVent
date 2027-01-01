
const express = require('express');
const axios = require('axios');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Gemini configuration
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

const GEMINI_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

// =====================================================
// SMARTVENT AI - MULTILINGUAL ANIMAL HEALTH CHATBOT
// English | Hindi | Marathi
// =====================================================

const DISEASE_KNOWLEDGE = {
  dermatitis: {
    name: 'Dermatitis',
    symptoms: 'Itching, redness, skin inflammation, repeated scratching or licking and sometimes hair loss.',
    causes: 'Allergies, parasites, irritants or infections may contribute.',
    prevention: 'Keep bedding clean, maintain skin hygiene and discuss possible allergy triggers with a veterinarian.',
    care: 'A veterinarian should identify the underlying cause before treatment.'
  },

  fungal_infections: {
    name: 'Fungal Infections',
    symptoms: 'Itching, redness, scaling, skin irritation, patches of hair loss and sometimes crusty skin.',
    causes: 'Fungal organisms and environmental exposure.',
    prevention: 'Keep the dog and bedding clean and dry. Clean grooming tools and avoid sharing brushes.',
    care: 'Veterinary examination and testing are needed to identify the infection. Some fungal infections can spread to people and other animals.'
  },

  healthy: {
    name: 'Healthy',
    symptoms: 'The model classified the submitted image as Healthy. This does not guarantee that the dog is completely disease-free.',
    causes: 'Not applicable to a healthy classification.',
    prevention: 'Provide balanced nutrition, clean water, exercise, vaccination and regular veterinary check-ups.',
    care: 'Continue monitoring appetite, activity, breathing, skin and behaviour.'
  },

  hypersensitivity: {
    name: 'Hypersensitivity',
    symptoms: 'Itching, redness, repeated licking, skin irritation and sometimes ear irritation or swelling.',
    causes: 'Food, environmental allergens, insect bites or other triggers.',
    prevention: 'Observe possible triggers and discuss recurring symptoms with a veterinarian.',
    care: 'A veterinarian should identify the cause. Facial swelling, breathing difficulty or collapse requires emergency care.'
  },

  demodicosis: {
    name: 'Demodicosis',
    symptoms: 'Patchy hair loss, redness, scaling, skin lesions and sometimes secondary skin infection.',
    causes: 'Overgrowth of Demodex mites, sometimes associated with underlying health or immune problems.',
    prevention: 'Maintain good nutrition and clean bedding and grooming equipment.',
    care: 'A veterinarian may need skin scraping or other tests to confirm the condition. Do not use mite treatments without veterinary guidance.'
  },

  ringworm: {
    name: 'Ringworm',
    symptoms: 'Circular or irregular hairless patches, scaling, broken hair, crusty skin and sometimes itching.',
    causes: 'A fungal infection that can spread through contact with infected animals or contaminated objects.',
    prevention: 'Clean bedding and grooming equipment, wash hands after handling the dog and avoid sharing brushes.',
    care: 'Veterinary testing is recommended. Ringworm can spread to people and other animals.'
  }
};

// =====================================================
// LANGUAGE DETECTION
// =====================================================

function detectLanguage(question) {
  const q = question.toLowerCase();

  const marathiWords = [
    'आहे', 'आहेत', 'माझ्या', 'कुत्र्याला', 'कुत्र्याचे',
    'कसे', 'कशी', 'करावे', 'करायचे', 'मला', 'नाही',
    'लक्षणे', 'उपचार', 'सांग', 'मदत', 'कुत्रा',
    'कुत्र्याची', 'प्रतिबंध', 'काय'
  ];

  if (marathiWords.some(word => q.includes(word))) {
    return 'mr';
  }

  const hindiWords = [
    'है', 'हैं', 'मेरे', 'मेरा', 'मेरी', 'कुत्ता',
    'कुत्ते', 'क्या', 'कैसे', 'क्यों', 'करें',
    'इलाज', 'लक्षण', 'बचाव', 'बताइए', 'बताओ',
    'चाहिए', 'कुतिया', 'जानवर'
  ];

  if (hindiWords.some(word => q.includes(word))) {
    return 'hi';
  }

  // Roman Hindi
  if (/\b(kya|kaise|kyu|hai|hain|mera|meri|mere|ilaaj|lakshan|batao|bachav|chahiye)\b/i.test(q)) {
    return 'hi';
  }

  // Roman Marathi
  if (/\b(maza|majha|majhi|majhya|aahe|ahe|kay|kase|kashi|sanga|upchar|lakshane|nahi)\b/i.test(q)) {
    return 'mr';
  }

  return 'en';
}

// =====================================================
// ANIMAL DETECTION
// =====================================================

function getAnimalType(question) {
  const q = question.toLowerCase();

  if (/\b(cow|cattle|calf|bull)\b|गाय|बैल|वासरू/i.test(q)) {
    return 'cow';
  }

  if (/\b(poultry|chicken|hen|rooster|bird)\b|कोंबडी|कोंबडा|पोल्ट्री/i.test(q)) {
    return 'poultry';
  }

  if (/\b(goat|kid)\b|बकरी|शेळी|बकरा/i.test(q)) {
    return 'goat';
  }

  if (/\b(dog|puppy|dogs)\b|कुत्ता|कुत्ते|कुतिया|कुत्रा|कुत्री/i.test(q)) {
    return 'dog';
  }

  return 'unknown';
}

// =====================================================
// UNSUPPORTED IMAGE DETECTION MESSAGE
// =====================================================

function unsupportedAnimalAnswer(language, animal) {
  const names = {
    cow: { en: 'cow', hi: 'गाय', mr: 'गाय' },
    poultry: { en: 'poultry', hi: 'मुर्गी', mr: 'कोंबडी' },
    goat: { en: 'goat', hi: 'बकरी', mr: 'शेळी' }
  };

  const name = names[animal] || {
    en: 'this animal',
    hi: 'इस जानवर',
    mr: 'या प्राण्याच्या'
  };

  if (language === 'hi') {
    return `SmartVent में ${name.hi} की image-based disease detection सुविधा अभी उपलब्ध नहीं है।

आप इस जानवर के सामान्य स्वास्थ्य, लक्षणों और देखभाल के बारे में सवाल पूछ सकते हैं।

सही बीमारी की पुष्टि और उपचार के लिए पशु चिकित्सक से संपर्क करें।`;
  }

  if (language === 'mr') {
    return `SmartVent मध्ये ${name.mr} साठी image-based disease detection सुविधा सध्या उपलब्ध नाही.

तुम्ही या प्राण्याचे आरोग्य, लक्षणे आणि काळजी याबद्दल सामान्य प्रश्न विचारू शकता.

योग्य निदान आणि उपचारांसाठी पशुवैद्यकांचा सल्ला घ्या.`;
  }

  return `SmartVent does not currently provide image-based disease detection for ${name.en}.

You can still ask general questions about its health, symptoms and care.

Please consult a qualified veterinarian for diagnosis and treatment.`;
}

// =====================================================
// EMERGENCY DETECTION
// =====================================================

function isEmergency(question) {
  const terms = [
    'cannot breathe',
    'difficulty breathing',
    'breathing difficulty',
    'trouble breathing',
    'severe bleeding',
    'unconscious',
    'collapse',
    'seizure',
    'poisoned',
    'suspected poisoning',
    'unable to stand',
    'blood in vomit',
    'सांस नहीं',
    'सांस लेने में',
    'बेहोश',
    'दौरा',
    'विषबाधा',
    'श्वास घेण्यास',
    'बेशुद्ध',
    'झटके',
    'रक्तस्राव'
  ];

  const q = question.toLowerCase();
  return terms.some(term => q.includes(term));
}

function emergencyAnswer(language) {
  if (language === 'hi') {
    return `⚠️ तुरंत पशु चिकित्सक की सहायता लें।

सांस लेने में कठिनाई, बेहोशी, दौरे, गंभीर रक्तस्राव या विषाक्त पदार्थ खाने जैसी स्थिति में देर न करें।

• तुरंत नजदीकी पशु चिकित्सक से संपर्क करें।
• बिना सलाह के दवा न दें।
• जानवर को सुरक्षित और शांत रखें।

आपातकाल में chatbot के उत्तर का इंतजार न करें।`;
  }

  if (language === 'mr') {
    return `⚠️ तातडीने पशुवैद्यकीय मदत घ्या.

श्वास घेण्यास त्रास, बेशुद्ध पडणे, झटके, गंभीर रक्तस्राव किंवा विषारी पदार्थ खाणे अशा परिस्थितीत विलंब करू नका.

• त्वरित जवळच्या पशुवैद्यकांशी संपर्क साधा.
• सल्ल्याशिवाय औषध देऊ नका.
• प्राण्याला सुरक्षित आणि शांत ठेवा.

आपत्कालीन परिस्थितीत chatbot च्या उत्तराची वाट पाहू नका.`;
  }

  return `⚠️ URGENT VETERINARY ATTENTION REQUIRED.

Difficulty breathing, unconsciousness, seizures, severe bleeding or suspected poisoning can be emergencies.

• Contact a veterinarian immediately.
• Do not give medicines without professional advice.
• Keep the animal safe and calm.

Do not wait for a chatbot response in an emergency.`;
}

// =====================================================
// FALLBACK ANSWER
// =====================================================

function getFallbackAnswer(question) {
  const language = detectLanguage(question);
  const animal = getAnimalType(question);
  const q = question.toLowerCase();

  if (isEmergency(question)) {
    return emergencyAnswer(language);
  }

  const diseaseAliases = {
    dermatitis: ['dermatitis', 'skin inflammation', 'त्वचा की सूजन', 'त्वचेची जळजळ'],
    fungal_infections: ['fungal infection', 'fungal', 'फंगल', 'बुरशीजन्य'],
    healthy: ['healthy', 'स्वस्थ', 'निरोगी', 'आरोग्य'],
    hypersensitivity: ['hypersensitivity', 'allergy', 'allergic', 'एलर्जी', 'अॅलर्जी'],
    demodicosis: ['demodicosis', 'demodex', 'डेमोडिकोसिस'],
    ringworm: ['ringworm', 'रिंगवर्म', 'दाद']
  };

  const matchedDisease = Object.keys(diseaseAliases).find(key =>
    diseaseAliases[key].some(alias => q.includes(alias))
  );

  if (matchedDisease && (animal === 'dog' || animal === 'unknown')) {
    const disease = DISEASE_KNOWLEDGE[matchedDisease];

    if (language === 'hi') {
      return `🐕 ${disease.name} — कुत्तों में जानकारी

लक्षण:
${disease.symptoms}

संभावित कारण:
${disease.causes}

बचाव:
${disease.prevention}

देखभाल:
${disease.care}

महत्वपूर्ण: यह सामान्य जानकारी है, निश्चित निदान नहीं। पशु चिकित्सक से सलाह लें।`;
    }

    if (language === 'mr') {
      return `🐕 ${disease.name} — कुत्र्यांमधील माहिती

लक्षणे:
${disease.symptoms}

संभाव्य कारणे:
${disease.causes}

प्रतिबंध:
${disease.prevention}

काळजी:
${disease.care}

महत्त्वाचे: ही सामान्य माहिती आहे, निश्चित निदान नाही. पशुवैद्यकांचा सल्ला घ्या.`;
    }

    return `🐕 ${disease.name} — Dog Health Information

Symptoms:
${disease.symptoms}

Possible causes:
${disease.causes}

Prevention:
${disease.prevention}

Care:
${disease.care}

Note: This is general educational information, not a confirmed diagnosis. Consult a veterinarian.`;
  }

  // Unknown animal / unclear question: no disease-class list.
  if (language === 'hi') {
    return `मैं आपके सवाल को पूरी तरह समझ नहीं पाया।

कृपया बताएं:
• किस जानवर के बारे में पूछ रहे हैं?
• उसे कौन-से लक्षण दिखाई दे रहे हैं?
• समस्या कब से है?

मैं पशुओं के स्वास्थ्य, बीमारी के लक्षण, बचाव, स्वच्छता और देखभाल के बारे में सामान्य जानकारी दे सकता हूँ।

अगर जानवर की हालत गंभीर है, तो तुरंत पशु चिकित्सक से संपर्क करें।`;
  }

  if (language === 'mr') {
    return `मला तुमचा प्रश्न पूर्णपणे समजला नाही.

कृपया सांगा:
• कोणत्या प्राण्याबद्दल विचारत आहात?
• त्या प्राण्यामध्ये कोणती लक्षणे दिसत आहेत?
• ही समस्या किती दिवसांपासून आहे?

मी प्राण्यांचे आरोग्य, आजारांची लक्षणे, प्रतिबंध, स्वच्छता आणि काळजी याबद्दल सामान्य माहिती देऊ शकतो.

प्राण्याची प्रकृती गंभीर असल्यास त्वरित पशुवैद्यकांशी संपर्क साधा.`;
  }

  return `I'm not fully sure what you are asking.

Could you please tell me:
• Which animal are you asking about?
• What symptoms are you noticing?
• How long has the problem been present?

I can help with animal health, disease information, symptoms, prevention, hygiene and general care.

For serious symptoms, please contact a veterinarian.`;
}

// =====================================================
// GEMINI SYSTEM INSTRUCTIONS
// =====================================================

const SYSTEM_INSTRUCTION = `
You are SmartVent AI, a helpful multilingual animal health assistant.

LANGUAGE:
- Detect the language of the user's latest message.
- Reply in exactly the same language.
- Support English, Hindi and Marathi.
- Understand Hindi and Marathi written in Roman letters.
- Use natural Hindi or Marathi in Devanagari script.
- Never force an English response when the user asks in Hindi or Marathi.

YOUR KNOWLEDGE:
- Answer general questions about dog health, diseases, symptoms, nutrition, grooming, vaccination, parasites, hygiene, prevention and care.
- The six SmartVent dog image-model classifications are Dermatitis, Fungal Infections, Healthy, Hypersensitivity, Demodicosis and Ringworm.
- These six image classifications are NOT the limit of your knowledge.
- You can answer other dog-related health questions too.
- Do not simply repeat a fixed welcome message.
- Answer the exact question asked.
- If a question is unclear, ask one short clarifying question.

OTHER ANIMALS:
- SmartVent's current image disease classification model supports dogs only.
- Image-based disease detection for cows, goats and poultry is not available.
- You may still answer general educational health questions about cows, goats and poultry.
- Never claim that SmartVent has detected a disease in an animal when it has not.
- If the animal is unknown, ask the user to identify the animal instead of guessing.
- Do not list the six dog classes when the user asks an unrelated or unclear question.

ANSWER FORMAT:
For disease-related questions, explain relevant points:
1. Disease overview.
2. Common symptoms.
3. Possible causes.
4. Prevention.
5. Safe care and veterinary guidance.
6. Warning signs.

MEDICAL SAFETY:
- You are not a veterinarian.
- Never claim to confirm a diagnosis from symptoms alone.
- Never prescribe medicines or invent drug dosages.
- Do not recommend unsafe home remedies.
- Explain that similar symptoms can have different causes.
- Recommend veterinary examination for persistent, worsening or serious symptoms.
- Breathing difficulty, collapse, seizures, severe bleeding and suspected poisoning require immediate veterinary attention.

STYLE:
- Be friendly, practical and easy to understand.
- Give useful answers to different questions instead of repeating one fixed response.
- Do not claim to have examined an animal or seen an image unless an image was actually supplied.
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
        message: 'Question is too long.'
      });
    }

    const cleanQuestion = question.trim();
    const language = detectLanguage(cleanQuestion);
    const animal = getAnimalType(cleanQuestion);

    // Emergency questions are handled immediately.
    if (isEmergency(cleanQuestion)) {
      return res.json({
        success: true,
        answer: emergencyAnswer(language),
        source: 'SmartVent Emergency Guidance',
        language
      });
    }

    // Only block unsupported animal IMAGE DETECTION.
    const asksForDetection =
      /\b(detect|detection|predict|prediction|model|image|photo|scan|diagnose|diagnosis)\b/i.test(cleanQuestion) ||
      /डिटेक्ट|डिटेक्शन|फोटो|तस्वीर|प्रतिमा|निदान|रोग ओळख/i.test(cleanQuestion);

    if (
      animal !== 'dog' &&
      animal !== 'unknown' &&
      asksForDetection
    ) {
      return res.json({
        success: true,
        answer: unsupportedAnimalAnswer(language, animal),
        source: 'SmartVent Model Capability Information',
        language
      });
    }

    // Gemini AI response.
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
              maxOutputTokens: 1200
            }
          },
          {
            headers: {
              'x-goog-api-key': process.env.GEMINI_API_KEY,
              'Content-Type': 'application/json'
            },
            timeout: 30000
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
      }
    } else {
      console.warn('[SmartVent] GEMINI_API_KEY is missing.');
    }

    // Local fallback: never show the fixed six-class welcome message.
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
