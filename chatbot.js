// routes/chatbot.js
const express = require('express');
const router = express.Router();
const axios = require('axios');
const { protect } = require('../middleware/auth');

// ==========================================
// POST /api/chatbot/ask
// AI Chatbot — Animal health Q&A
// ==========================================
router.post('/ask', protect, async (req, res) => {
  try {
    const { question } = req.body;

    if (!question || question.trim().length < 2) {
      return res.status(400).json({ success: false, message: 'Question is required.' });
    }

    // Use Anthropic Claude API if key is available
    if (process.env.ANTHROPIC_API_KEY) {
      const response = await axios.post(
        'https://api.anthropic.com/v1/messages',
        {
          model: 'claude-haiku-4-5-20251001',
          max_tokens: 500,
          system: `You are SmartVent AI, an expert animal health assistant for livestock and pets. 
          Answer questions about animal diseases, symptoms, treatments, and ventilation for animal shelters.
          Keep answers concise, practical, and veterinary-accurate. 
          Always recommend consulting a vet for serious conditions.`,
          messages: [{ role: 'user', content: question }]
        },
        {
          headers: {
            'x-api-key': process.env.ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01',
            'Content-Type': 'application/json'
          }
        }
      );

      const answer = response.data.content[0].text;
      return res.json({ success: true, answer, source: 'Claude AI' });
    }

    // Fallback: rule-based Q&A for common animal health questions
    const answer = getRuleBasedAnswer(question.toLowerCase());
    res.json({ success: true, answer, source: 'Knowledge Base' });

  } catch (err) {
    console.error('[Chatbot]', err.message);
    // Fallback on any error
    const answer = getRuleBasedAnswer(req.body.question?.toLowerCase() || '');
    res.json({ success: true, answer, source: 'Knowledge Base (Fallback)' });
  }
});

// Simple rule-based fallback knowledge base
const getRuleBasedAnswer = (q) => {
  if (q.includes('rabies')) {
    return 'Rabies is a fatal viral disease affecting the nervous system of mammals. Symptoms include aggression, excessive salivation, paralysis, and fear of water. Prevention: vaccinate all dogs and cats. There is no cure once symptoms appear. Immediately contact a veterinarian if exposure is suspected.';
  }
  if (q.includes('foot and mouth') || q.includes('fmd')) {
    return 'Foot and Mouth Disease (FMD) is a highly contagious viral disease of cloven-hoofed animals. Symptoms include blisters on mouth, feet, and teats, fever, and lameness. Isolate affected animals immediately and report to authorities.';
  }
  if (q.includes('bird flu') || q.includes('avian influenza')) {
    return 'Avian Influenza (Bird Flu) spreads rapidly among poultry. Signs include sudden death, respiratory distress, and drops in egg production. Isolate affected flocks immediately and report to animal health authorities.';
  }
  if (q.includes('ventilation')) {
    return 'Good ventilation in animal shelters maintains temperature (18-27°C for most livestock), humidity (50-70%), and removes ammonia and CO2. Poor ventilation increases respiratory disease risk. Install fans and ensure 4-8 air changes per hour.';
  }
  if (q.includes('distemper')) {
    return 'Canine Distemper is a viral disease in dogs causing fever, nasal discharge, coughing, and neurological signs. It is prevented by vaccination. There is no cure; treatment is supportive care.';
  }
  if (q.includes('mastitis')) {
    return 'Mastitis is udder inflammation in dairy cows caused by bacteria. Signs include swollen udder, abnormal milk, and pain. Treatment includes antibiotics and improved hygiene. Prevention: clean milking practices.';
  }
  if (q.includes('parvovirus') || q.includes('parvo')) {
    return 'Canine Parvovirus causes severe vomiting and diarrhea in dogs, especially puppies. It is highly contagious and can be fatal. Vaccination is the best prevention. Immediate veterinary treatment is critical.';
  }
  if (q.includes('temperature') || q.includes('fever')) {
    return 'Normal temperatures: Dog 38-39°C, Cow 38-39.5°C, Poultry 41-42°C, Goat 38.5-39.5°C. Fever indicates infection or stress. Monitor closely and consult a vet if temperature stays elevated.';
  }
  return 'I am SmartVent AI, your animal health assistant. I can answer questions about common livestock diseases (rabies, FMD, bird flu, distemper), symptoms, treatments, and ventilation management. Please ask me a specific question about animal health!';
};

module.exports = router;
