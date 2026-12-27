// utils/diseaseAI.js
// AI Disease Detection — Mock service with realistic disease knowledge base
// Replace analyzeImage() with real model calls when Python Flask AI is running

const axios = require('axios');

// ==========================================
// DISEASE KNOWLEDGE BASE
// ==========================================
const DISEASE_DATABASE = {
  Dog: [
    { disease: 'Rabies', confidence: [0.88, 0.97], risk: 'High', symptoms: ['aggression', 'foaming', 'paralysis'] },
    { disease: 'Canine Distemper', confidence: [0.82, 0.94], risk: 'High', symptoms: ['discharge', 'coughing', 'fever'] },
    { disease: 'Parvovirus', confidence: [0.85, 0.95], risk: 'High', symptoms: ['vomiting', 'diarrhea', 'lethargy'] },
    { disease: 'Mange (Scabies)', confidence: [0.78, 0.92], risk: 'Medium', symptoms: ['hair loss', 'itching', 'scabs'] },
    { disease: 'Kennel Cough', confidence: [0.70, 0.88], risk: 'Medium', symptoms: ['coughing', 'runny nose'] },
    { disease: 'Healthy', confidence: [0.90, 0.99], risk: 'Low', symptoms: [] }
  ],
  Cow: [
    { disease: 'Foot and Mouth Disease', confidence: [0.87, 0.96], risk: 'High', symptoms: ['blisters', 'lameness', 'drooling'] },
    { disease: 'Bovine Respiratory Disease', confidence: [0.80, 0.93], risk: 'High', symptoms: ['fever', 'cough', 'nasal discharge'] },
    { disease: 'Mastitis', confidence: [0.83, 0.94], risk: 'Medium', symptoms: ['udder swelling', 'milk abnormality'] },
    { disease: 'Lumpy Skin Disease', confidence: [0.79, 0.91], risk: 'High', symptoms: ['skin nodules', 'fever'] },
    { disease: 'Healthy', confidence: [0.90, 0.99], risk: 'Low', symptoms: [] }
  ],
  Poultry: [
    { disease: 'Avian Influenza (Bird Flu)', confidence: [0.85, 0.96], risk: 'High', symptoms: ['respiratory distress', 'sudden death'] },
    { disease: 'Newcastle Disease', confidence: [0.82, 0.93], risk: 'High', symptoms: ['twisting neck', 'diarrhea'] },
    { disease: 'Coccidiosis', confidence: [0.75, 0.90], risk: 'Medium', symptoms: ['bloody droppings', 'weight loss'] },
    { disease: 'Healthy', confidence: [0.90, 0.99], risk: 'Low', symptoms: [] }
  ],
  Goat: [
    { disease: 'Peste des Petits Ruminants (PPR)', confidence: [0.83, 0.94], risk: 'High', symptoms: ['fever', 'diarrhea', 'mouth sores'] },
    { disease: 'Caprine Arthritis Encephalitis', confidence: [0.78, 0.91], risk: 'Medium', symptoms: ['joint swelling', 'weight loss'] },
    { disease: 'Healthy', confidence: [0.90, 0.99], risk: 'Low', symptoms: [] }
  ],
  Unknown: [
    { disease: 'Possible Skin Infection', confidence: [0.60, 0.80], risk: 'Medium', symptoms: ['skin lesions'] },
    { disease: 'Respiratory Condition', confidence: [0.65, 0.82], risk: 'Medium', symptoms: ['labored breathing'] },
    { disease: 'Healthy', confidence: [0.85, 0.95], risk: 'Low', symptoms: [] }
  ]
};

/**
 * Detect animal type from image filename heuristic
 */
const detectAnimalType = (filename = '') => {
  const lower = filename.toLowerCase();
  if (lower.includes('dog') || lower.includes('canine')) return 'Dog';
  if (lower.includes('cow') || lower.includes('bovine') || lower.includes('cattle')) return 'Cow';
  if (lower.includes('chicken') || lower.includes('poultry') || lower.includes('bird')) return 'Poultry';
  if (lower.includes('goat')) return 'Goat';
  return 'Unknown';
};

/**
 * Mock AI analysis — returns realistic disease prediction
 * In production: call Python Flask /predict endpoint
 */
const mockAnalysis = (filename, animalTypeHint) => {
  const animalType = animalTypeHint || detectAnimalType(filename);
  const diseases = DISEASE_DATABASE[animalType] || DISEASE_DATABASE['Unknown'];

  // Weighted random: 60% chance of Healthy for good demo experience
  let selected;
  const rand = Math.random();
  if (rand < 0.55) {
    selected = diseases.find(d => d.disease === 'Healthy') || diseases[diseases.length - 1];
  } else {
    const nonHealthy = diseases.filter(d => d.disease !== 'Healthy');
    selected = nonHealthy[Math.floor(Math.random() * nonHealthy.length)];
  }

  const [minConf, maxConf] = selected.confidence;
  const confidence = parseFloat((Math.random() * (maxConf - minConf) + minConf).toFixed(4));

  return {
    disease: selected.disease,
    confidence,
    confidencePercent: (confidence * 100).toFixed(1) + '%',
    risk: selected.risk,
    animalType,
    symptoms: selected.symptoms,
    recommendation: getRecommendation(selected.risk, selected.disease),
    modelVersion: 'SmartVent-Mock-v1.0',
    processingTime: Math.floor(Math.random() * 800 + 200) + 'ms'
  };
};

/**
 * Call Python Flask AI service (when available)
 */
const callPythonAI = async (imagePath) => {
  const FormData = require('form-data');
  const fs = require('fs');
  const form = new FormData();
  form.append('image', fs.createReadStream(imagePath));

  const response = await axios.post(
    `${process.env.AI_SERVICE_URL}/predict`,
    form,
    { headers: form.getHeaders(), timeout: 15000 }
  );
  return response.data;
};

/**
 * Main analysis function — tries Python AI, falls back to mock
 */
const analyzeImage = async (imagePath, filename, animalTypeHint) => {
  // Try real Python AI service first
  if (process.env.AI_SERVICE_URL) {
    try {
      console.log('[AI] Attempting Python AI service...');
      const result = await callPythonAI(imagePath);
      console.log('[AI] Python AI response received');
      return { ...result, source: 'TensorFlow' };
    } catch (err) {
      console.warn('[AI] Python AI unavailable, using mock:', err.message);
    }
  }

  // Fallback to mock
  console.log('[AI] Using mock disease detection');
  const result = mockAnalysis(filename, animalTypeHint);
  return { ...result, source: 'Mock' };
};

const getRecommendation = (risk, disease) => {
  if (risk === 'High') {
    return `URGENT: Isolate the animal immediately. Contact a veterinarian for ${disease} treatment. Alert nearby farm owners.`;
  } else if (risk === 'Medium') {
    return `Monitor the animal closely. Schedule a vet appointment within 48 hours for ${disease} evaluation.`;
  }
  return 'Animal appears healthy. Continue regular monitoring and vaccination schedule.';
};

module.exports = { analyzeImage, detectAnimalType };
