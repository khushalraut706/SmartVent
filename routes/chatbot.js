
const express = require('express');
const axios = require('axios');
const { protect } = require('../middleware/auth');

const router = express.Router();

// =====================================================
// GEMINI CONFIGURATION
// =====================================================

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

const GEMINI_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

// =====================================================
// SMARTVENT CONFIGURATION
// =====================================================

const DOG_DISEASES = [
  'Dermatitis',
  'Fungal_infections',
  'Healthy',
  'Hypersensitivity',
  'demodicosis',
  'ringworm'
];

// Completely unrelated questions
const UNKNOWN_QUESTION_ANSWER =
  "Unknown question. I couldn't find a relevant answer to that question. Please ask me something related to dog health, diseases, symptoms, causes, prevention, nutrition, hygiene or general dog care.";

// Dog-related questions for which an answer is unavailable
const UNKNOWN_DOG_QUESTION_ANSWER = {
  en: "I'm not sure about that particular question. 🐕 Please ask me another question related to dog health, diseases, symptoms, prevention, nutrition or general dog care. For accurate medical advice, please consult a veterinarian.",

  hi: "मुझे इस विशेष सवाल का सही जवाब नहीं मिल पाया। 🐕 कृपया कुत्तों के स्वास्थ्य, बीमारियों, लक्षणों, बचाव, पोषण या देखभाल से संबंधित कोई दूसरा सवाल पूछें। सही चिकित्सा सलाह के लिए पशु चिकित्सक से संपर्क करें।",

  mr: "मला या विशिष्ट प्रश्नाचे योग्य उत्तर देता आले नाही. 🐕 कृपया कुत्र्यांचे आरोग्य, आजार, लक्षणे, प्रतिबंध, पोषण किंवा काळजी याबद्दल दुसरा प्रश्न विचारा. योग्य वैद्यकीय सल्ल्यासाठी पशुवैद्यकांचा सल्ला घ्या."
};

// =====================================================
// DISEASE KNOWLEDGE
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
    care: 'Veterinary examination and testing are needed. Some fungal infections can spread to people and other animals.'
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
    'कुत्र्याची', 'प्रतिबंध', 'काय', 'माझा', 'माझी'
  ];

  if (marathiWords.some(word => q.includes(word))) {
    return 'mr';
  }

  const hindiWords = [
    'है', 'हैं', 'मेरे', 'मेरा', 'मेरी', 'कुत्ता',
    'कुत्ते', 'क्या', 'कैसे', 'क्यों', 'करें',
    'इलाज', 'लक्षण', 'बचाव', 'बताइए', 'बताओ',
    'चाहिए', 'कुतिया', 'जानवर', 'कुत्तों'
  ];

  if (hindiWords.some(word => q.includes(word))) {
    return 'hi';
  }

  if (/\b(kya|kaise|kyu|hai|hain|mera|meri|mere|ilaaj|lakshan|batao|bachav|chahiye)\b/i.test(q)) {
    return 'hi';
  }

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

  if (/\b(dog|puppy|dogs|puppies)\b|कुत्ता|कुत्ते|कुतिया|कुत्रा|कुत्री/i.test(q)) {
    return 'dog';
  }

  return 'unknown';
}

// =====================================================
// ANIMAL HEALTH INTENT DETECTION
// =====================================================

function isAnimalHealthRelated(question) {
  const q = question.toLowerCase();

  const keywords = [
    // Animals
    'dog', 'dogs', 'puppy', 'puppies', 'pet', 'animal',
    'cow', 'cattle', 'calf', 'bull', 'goat', 'sheep',
    'chicken', 'hen', 'poultry', 'bird',

    // General animal health
    'health', 'disease', 'diseases', 'illness', 'sick',
    'symptom', 'symptoms', 'treatment', 'prevention',
    'care', 'medicine', 'medication', 'veterinarian',
    'veterinary', 'vet', 'infection', 'parasite',

    // Dog diseases
    'dermatitis', 'fungal', 'healthy', 'hypersensitivity',
    'demodicosis', 'demodex', 'ringworm', 'rabies',
    'allergy', 'allergic',

    // Dog body and symptoms
    'skin', 'itching', 'itch', 'redness', 'rash',
    'hair loss', 'wound', 'swelling', 'fever',
    'vomiting', 'diarrhea', 'diarrhoea', 'cough',
    'sneeze', 'sneezing', 'breathing', 'bleeding',
    'weakness', 'pain', 'scratch', 'scratching',
    'licking', 'ear', 'eye', 'teeth', 'stomach',
    'appetite', 'weight', 'sleep', 'sleeping',
    'hiccups', 'limping', 'constipation',

    // Dog care
    'vaccination', 'vaccine', 'nutrition', 'food',
    'feeding', 'grooming', 'hygiene', 'ticks',
    'fleas', 'worms', 'exercise', 'training',
    'behaviour', 'behavior', 'bathing', 'water',

    // Hindi
    'कुत्ता', 'कुत्ते', 'कुतिया', 'कुत्तों',
    'गाय', 'बकरी', 'शेळी', 'कोंबडी', 'जानवर',
    'पशु', 'प्राणी', 'बीमारी', 'बीमार', 'रोग',
    'लक्षण', 'इलाज', 'उपचार', 'खुजली', 'खाज',
    'सूजन', 'जखम', 'बुखार', 'खाना', 'भोजन',
    'स्वास्थ्य', 'आरोग्य', 'औषध', 'औषधी',
    'काळजी', 'लक्षणे', 'आजार', 'नींद', 'खून',
    'उल्टी', 'दस्त', 'टीका', 'पोषण',

    // Roman Hindi / Marathi
    'kutte', 'kutta', 'kutri', 'kutra',
    'janwar', 'prani', 'bimari', 'bimar',
    'ilaaj', 'upchar', 'lakshan', 'khujli',
    'khaj', 'sujan', 'bukhar', 'aajar',
    'doggy', 'puppy', 'pet care', 'maza dog',
    'majha kutra', 'majhya kutryala'
  ];

  return keywords.some(keyword => q.includes(keyword));
}

// =====================================================
// UNKNOWN ANSWER HELPERS
// =====================================================

function getUnknownDogAnswer(language) {
  return UNKNOWN_DOG_QUESTION_ANSWER[language] ||
    UNKNOWN_DOG_QUESTION_ANSWER.en;
}

// =====================================================
// UNSUPPORTED ANIMAL IMAGE DETECTION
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
  const q = question.toLowerCase();

  const terms = [
    'cannot breathe',
    'can not breathe',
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
// LOCAL DISEASE KNOWLEDGE FALLBACK
// =====================================================

function getDiseaseFallback(question, language) {
  const q = question.toLowerCase();

  const aliases = {
    dermatitis: ['dermatitis', 'skin inflammation', 'त्वचा की सूजन', 'त्वचेची जळजळ'],
    fungal_infections: ['fungal infection', 'fungal', 'फंगल', 'बुरशीजन्य'],
    healthy: ['healthy', 'स्वस्थ', 'निरोगी', 'आरोग्य'],
    hypersensitivity: ['hypersensitivity', 'allergy', 'allergic', 'एलर्जी', 'अॅलर्जी'],
    demodicosis: ['demodicosis', 'demodex', 'डेमोडिकोसिस'],
    ringworm: ['ringworm', 'रिंगवर्म', 'दाद']
  };

  const matchedDisease = Object.keys(aliases).find(key =>
    aliases[key].some(alias => q.includes(alias))
  );

  if (!matchedDisease) {
    return null;
  }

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

// =====================================================
// GEMINI SYSTEM INSTRUCTIONS
// =====================================================

const SYSTEM_INSTRUCTION = `
You are SmartVent AI, a multilingual dog and animal health education assistant.

SUPPORTED LANGUAGES:
- English
- Hindi
- Marathi
- Understand Roman Hindi and Roman Marathi.
- Reply in the same language as the user's latest question.

SMARTVENT IMAGE MODEL:
SmartVent's current image classification model supports DOG images only.

Its six classes are:
1. Dermatitis
2. Fungal_infections
3. Healthy
4. Hypersensitivity
5. demodicosis
6. ringworm

Do not claim that the image model supports other diseases or animals.

YOUR KNOWLEDGE:
You can answer general dog-health questions beyond these six image classes.
You can also answer general educational questions about other animals.

QUESTION HANDLING:
- Answer the exact question asked.
- Stay within animal health, dog health, animal care and veterinary education.
- Never answer unrelated general-knowledge questions.
- If a question is unrelated to animal health, return exactly:
  "${UNKNOWN_QUESTION_ANSWER}"

UNKNOWN DOG-HEALTH QUESTIONS:
- If the user asks a dog-health-related question and you genuinely cannot provide a reliable answer, return the following message in the user's language:

English:
"${UNKNOWN_DOG_QUESTION_ANSWER.en}"

Hindi:
"${UNKNOWN_DOG_QUESTION_ANSWER.hi}"

Marathi:
"${UNKNOWN_DOG_QUESTION_ANSWER.mr}"

- Do not invent facts to answer an unknown question.
- Do not ask multiple clarification questions.
- If one important detail is missing, ask only one short relevant question.

ANSWER STYLE:
- Be friendly, clear and practical.
- Use headings and bullet points when useful.
- Do not give a generic welcome message for normal questions.
- Do not repeat the list of six diseases in every answer.

MEDICAL SAFETY:
- You are not a veterinarian.
- Do not claim to confirm a diagnosis from symptoms alone.
- Never prescribe medicines or invent dosages.
- Do not recommend unsafe home remedies.
- Recommend veterinary examination for serious or persistent symptoms.
- Breathing difficulty, collapse, seizures, severe bleeding and suspected poisoning require immediate veterinary attention.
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

    // 1. Emergency questions
    if (isEmergency(cleanQuestion)) {
      return res.json({
        success: true,
        answer: emergencyAnswer(language),
        source: 'SmartVent Emergency Guidance',
        language
      });
    }

    // 2. Completely unrelated questions
    if (!isAnimalHealthRelated(cleanQuestion)) {
      return res.json({
        success: true,
        answer: UNKNOWN_QUESTION_ANSWER,
        source: 'SmartVent Assistant',
        language: 'en'
      });
    }

    // 3. Unsupported animal image detection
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

    // 4. Gemini AI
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
              temperature: 0.3,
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

    // 5. Local fallback for known diseases
    const diseaseAnswer = getDiseaseFallback(cleanQuestion, language);

    if (diseaseAnswer) {
      return res.json({
        success: true,
        answer: diseaseAnswer,
        source: 'SmartVent Knowledge Base',
        language
      });
    }

    // 6. Unknown animal-health question
    return res.json({
      success: true,
      answer: getUnknownDogAnswer(language),
      source: 'SmartVent Unknown Question Handler',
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
