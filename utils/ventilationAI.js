// utils/ventilationAI.js
// Smart Ventilation AI Logic — simulates IoT-based decision making

const THRESHOLDS = {
  temp: parseFloat(process.env.TEMP_THRESHOLD) || 30,        // °C
  humidity: parseFloat(process.env.HUMIDITY_THRESHOLD) || 80, // %
  aq: parseFloat(process.env.AQ_THRESHOLD) || 150            // AQI
};

/**
 * Simulate realistic IoT sensor data with slight drift over time
 */
let sensorState = {
  temperature: 26,
  humidity: 62,
  airQualityIndex: 45,
  co2Level: 420,
  ammonia: 8
};

const simulateSensorReading = () => {
  // Add realistic random variation (Brownian motion style)
  sensorState.temperature += (Math.random() - 0.48) * 0.8;
  sensorState.humidity += (Math.random() - 0.48) * 1.2;
  sensorState.airQualityIndex += (Math.random() - 0.48) * 5;
  sensorState.co2Level += (Math.random() - 0.48) * 10;
  sensorState.ammonia += (Math.random() - 0.48) * 0.5;

  // Clamp to realistic ranges
  sensorState.temperature = Math.max(18, Math.min(40, sensorState.temperature));
  sensorState.humidity = Math.max(30, Math.min(95, sensorState.humidity));
  sensorState.airQualityIndex = Math.max(5, Math.min(300, sensorState.airQualityIndex));
  sensorState.co2Level = Math.max(380, Math.min(2000, sensorState.co2Level));
  sensorState.ammonia = Math.max(0, Math.min(50, sensorState.ammonia));

  return { ...sensorState };
};

/**
 * AI Ventilation Decision Engine
 * Determines fan speed and ventilation status based on sensor readings
 */
const computeVentilationResponse = (reading) => {
  const { temperature, humidity, airQualityIndex } = reading;

  let fanSpeed = 0;
  let ventilationStatus = 'OFF';
  const alerts = [];

  // --- Temperature Logic ---
  const tempAlert = temperature > THRESHOLDS.temp;
  if (tempAlert) {
    alerts.push({ type: 'Temperature', value: temperature.toFixed(1) + '°C', severity: 'High' });
    fanSpeed = Math.max(fanSpeed, Math.min(100, ((temperature - THRESHOLDS.temp) / 5) * 50 + 60));
  } else if (temperature > THRESHOLDS.temp - 3) {
    fanSpeed = Math.max(fanSpeed, 30);
  }

  // --- Humidity Logic ---
  const humidityAlert = humidity > THRESHOLDS.humidity;
  if (humidityAlert) {
    alerts.push({ type: 'Humidity', value: humidity.toFixed(1) + '%', severity: 'Medium' });
    fanSpeed = Math.max(fanSpeed, 50);
  }

  // --- Air Quality Logic ---
  const aqAlert = airQualityIndex > THRESHOLDS.aq;
  if (aqAlert) {
    alerts.push({ type: 'Air Quality', value: airQualityIndex.toFixed(0) + ' AQI', severity: 'High' });
    fanSpeed = Math.max(fanSpeed, 80);
  }

  // Determine ventilation status
  if (fanSpeed > 0) {
    ventilationStatus = 'ON';
  } else {
    ventilationStatus = 'AUTO';
  }

  // Air quality label
  let airQualityLabel = 'Good';
  if (airQualityIndex > 200) airQualityLabel = 'Hazardous';
  else if (airQualityIndex > 150) airQualityLabel = 'Poor';
  else if (airQualityIndex > 100) airQualityLabel = 'Moderate';

  return {
    ventilationStatus,
    fanSpeed: Math.round(fanSpeed),
    tempAlert,
    humidityAlert,
    aqAlert,
    airQualityLabel,
    alerts
  };
};

/**
 * Get a full sensor snapshot with AI ventilation response
 */
const getFullSensorSnapshot = () => {
  const reading = simulateSensorReading();
  const response = computeVentilationResponse(reading);

  return {
    ...reading,
    ...response,
    source: 'Simulated',
    timestamp: new Date()
  };
};

module.exports = { getFullSensorSnapshot, THRESHOLDS };
