// models/SensorData.js
const mongoose = require('mongoose');

const sensorDataSchema = new mongoose.Schema({
  // Sensor readings
  temperature: {
    type: Number,
    required: true
  },
  humidity: {
    type: Number,
    required: true
  },
  airQualityIndex: {
    type: Number,
    required: true
  },
  co2Level: Number,
  ammonia: Number,

  // Derived fields
  airQualityLabel: {
    type: String,
    enum: ['Good', 'Moderate', 'Poor', 'Hazardous'],
    default: 'Good'
  },

  // Ventilation response
  ventilationStatus: {
    type: String,
    enum: ['ON', 'OFF', 'AUTO'],
    default: 'AUTO'
  },
  fanSpeed: {
    type: Number, // 0-100%
    default: 0
  },

  // Alert flags
  tempAlert: { type: Boolean, default: false },
  humidityAlert: { type: Boolean, default: false },
  aqAlert: { type: Boolean, default: false },

  // Source
  source: {
    type: String,
    enum: ['IoT', 'Simulated'],
    default: 'Simulated'
  },

  timestamp: {
    type: Date,
    default: Date.now
  }
});

// Only keep last 7 days of data for performance
sensorDataSchema.index({ timestamp: 1 }, { expireAfterSeconds: 604800 });

module.exports = mongoose.model('SensorData', sensorDataSchema);
