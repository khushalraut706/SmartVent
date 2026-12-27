
const express = require('express');
const { protect } = require('../middleware/auth');

const router = express.Router();

const diseases = [
  {
    keys: ['dermatophilosis', 'rain rot'],
    name: 'Cow - Dermatophilosis',
    info: `Symptoms: Crusty scabs, matted hair and skin lesions.
Prevention: Keep the animal dry, maintain clean housing and avoid sharing grooming tools.
Vet advice: Veterinary examination is needed to confirm the cause.`
  },
  {
    keys: ['fmd', 'foot and mouth', 'foot-and-mouth'],
    name: 'Cow - Foot and Mouth Disease',
    info: `Symptoms: Fever, mouth blisters, excessive saliva, foot lesions and lameness.
Prevention: Isolate suspected animals, restrict movement and follow veterinary vaccination guidance.
Urgent: Contact a veterinarian and local animal-health authorities immediately.`
  },
  {
    keys: ['lumpy skin', 'lumpy', 'lsd'],
    name: 'Cow - Lumpy Skin Disease',
    info: `Symptoms: Firm skin lumps, fever, swollen lymph nodes and reduced appetite.
Prevention: Follow vaccination guidance, control biting insects and maintain biosecurity.
Vet advice: Isolate suspected animals and contact a veterinarian.`
  },
  {
    keys: ['cow ringworm', 'ringworm in cow', 'ringworm'],
    name: 'Ringworm',
    info: `Symptoms: Circular hairless patches, scaling and crusty skin.
Prevention: Clean shared equipment, avoid sharing brushes and wash hands after handling.
Note: Ringworm can spread to people. Ask a veterinarian to confirm the infection.`
  },
  {
    keys: ['demodicosis', 'demodectic mange', 'demodex'],
    name: 'Dog - Demodicosis',
    info: `Symptoms: Patchy hair loss, redness, scaling and sometimes secondary skin infection.
Prevention: Maintain good nutrition and clean bedding and grooming equipment.
Vet advice: A veterinarian may need skin tests to confirm the cause.`
  },
  {
    keys: ['dermatitis', 'dog skin inflammation'],
    name: 'Dog - Dermatitis',
    info: `Symptoms: Redness, itching, scratching, licking and sometimes hair loss.
Prevention: Use suitable grooming products and keep bedding clean.
Vet advice: The underlying cause should be identified before treatment.`
  },
  {
    keys: ['fungal infections', 'fungal infection', 'dog fungus'],
    name: 'Dog - Fungal Infections',
    info: `Symptoms: Itching, redness, scaling, skin irritation or hair loss.
Prevention: Keep skin and bedding clean and dry. Avoid sharing grooming equipment.
Vet advice: Veterinary examination is needed to identify the infection.`
  },
  {
    keys: ['hypersensitivity', 'allergy', 'allergic reaction'],
    name: 'Dog - Hypersensitivity',
    info: `Symptoms: Itching, redness, repeated licking and ear irritation.
Prevention: Note possible triggers and discuss them with a veterinarian.
Emergency: Facial swelling, breathing difficulty or collapse needs immediate veterinary care.`
  },
  {
    keys: ['coccidiosis', 'cocci'],
    name: 'Poultry - Coccidiosis',
    info: `Symptoms: Diarrhea, sometimes bloody, weakness, reduced feed intake and poor growth.
Prevention: Keep litter dry, clean drinkers and feeders and avoid overcrowding.
Vet advice: Contact a poultry veterinarian, especially if several birds are affected.`
  },
  {
    keys: ['newcastle', 'new castle', 'newcastle disease'],
    name: 'Poultry - Newcastle Disease',
    info: `Symptoms: Coughing, gasping, diarrhea, weakness, nervous signs and sometimes sudden deaths.
Prevention: Follow the local vaccination programme and maintain flock biosecurity.
Urgent: Contact a veterinarian and local animal-health authorities immediately.`
  },
  {
    keys: ['salmonella', 'salmonellosis'],
    name: 'Poultry - Salmonella',
    info: `Symptoms: Diarrhea, weakness, reduced feed intake and poor flock performance.
Prevention: Maintain clean feed and water, control rodents and practise hand hygiene.
Note: Salmonella can spread to people. Contact a veterinarian for testing and guidance.`
  }
];

function getAnswer(question) {
  const q = question.toLowerCase().replace(/[_-]/g, ' ');

  if (
    q.includes('breathing difficulty') ||
    q.includes('cannot breathe') ||
    q.includes('collapse') ||
    q.includes('severe bleeding') ||
    q.includes('sudden death')
  ) {
    return `URGENT VETERINARY ATTENTION REQUIRED.

Keep the animal safe, avoid unnecessary handling and contact a veterinarian immediately. Do not wait for a chatbot response.`;
  }

  if (
    q.includes('ventilation') ||
    q.includes('humidity') ||
    q.includes('air quality') ||
    q.includes('farm temperature')
  ) {
    return `SmartVent Ventilation Guidance:

- Provide suitable fresh-air exchange.
- Keep housing dry and remove excess moisture.
- Avoid overcrowding.
- Clean fans and air inlets regularly.
- Monitor animals for heat or cold stress.

Exact environmental targets depend on species, age and housing.`;
  }

  if (
    q.includes('normal temperature') ||
    q.includes('body temperature') ||
    q.includes('dog temperature')
  ) {
    return `Normal body temperature depends on the animal species and measurement method.

For an adult dog, a commonly used reference range is approximately 38.3-39.2°C.

If the dog seems unwell or its temperature is outside the expected range, contact a veterinarian.`;
  }

  if (q.includes('rabies')) {
    return `Rabies is a serious viral disease that can affect mammals and people. Avoid contact with a suspected animal, do not handle its saliva and seek urgent veterinary and public-health guidance after a possible exposure.`;
  }

  if (q.includes('parvo')) {
    return `Canine parvovirus may cause severe vomiting, diarrhea, weakness and dehydration. It requires urgent veterinary attention.`;
  }

  const match = diseases.find(d =>
    d.keys.some(key => q.includes(key))
  );

  if (match) {
    return `${match.name}\n\n${match.info}\n\nNote: This is general educational guidance, not a confirmed diagnosis or prescription.`;
  }

  if (q.includes('healthy')) {
    return `Healthy is a model classification, not a guarantee that the animal is disease-free. Continue monitoring appetite, activity, breathing, skin and behaviour. Consult a veterinarian if symptoms are present.`;
  }

  return `Namaste! I am SmartVent Animal Health Assistant.

I can help with:

COW: Dermatophilosis, FMD, Healthy, Lumpy Skin Disease, Ringworm.

DOG: Demodicosis, Dermatitis, Fungal Infections, Healthy, Hypersensitivity, Ringworm.

POULTRY: Coccidiosis, Healthy, Newcastle Disease, Salmonella.

Aap animal type aur disease name batayein. Main symptoms, prevention, hygiene aur veterinary guidance bata sakta hoon.

I cannot confirm a diagnosis or prescribe medicines.`;
}

router.post('/ask', protect, async (req, res) => {
  try {
    const question = req.body?.question;

    if (typeof question !== 'string' || question.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid question.'
      });
    }

    if (question.length > 1000) {
      return res.status(400).json({
        success: false,
        message: 'Question is too long.'
      });
    }

    return res.json({
      success: true,
      answer: getAnswer(question.trim()),
      source: 'SmartVent Animal Disease Knowledge Base'
    });
  } catch (error) {
    console.error('Chatbot error:', error);

    return res.status(500).json({
      success: false,
      message: 'Chatbot server error.'
    });
  }
});

module.exports = router;
