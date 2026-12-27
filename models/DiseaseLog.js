// models/DiseaseLog.js
const mongoose = require('mongoose');

const diseaseLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  imagePath: {
    type: String,
    required: true
  },
  imageOriginalName: String,

  // AI Detection Results
  disease: {
    type: String,
    required: true
  },
  confidence: {
    type: Number, // 0.0 - 1.0
    required: true
  },
  risk: {
    type: String,
    enum: ['Low', 'Medium', 'High'],
    required: true
  },
  animalType: {
    type: String,
    enum: ['Dog', 'Cow', 'Poultry', 'Goat', 'Unknown'],
    default: 'Unknown'
  },

  // Metadata
  location: {
    latitude: Number,
    longitude: Number,
    address: String
  },
  notes: String,
  alertSent: {
    type: Boolean,
    default: false
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

// Index for fast queries
diseaseLogSchema.index({ userId: 1, timestamp: -1 });
diseaseLogSchema.index({ risk: 1, timestamp: -1 });

module.exports = mongoose.model('DiseaseLog', diseaseLogSchema);
