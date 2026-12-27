// utils/emailAlert.js
const nodemailer = require('nodemailer');

// Create transporter (configure with your email provider)
const createTransporter = () => {
  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT) || 587,
    secure: false, // TLS
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
};

/**
 * Send disease detection alert email
 */
const sendDiseaseAlert = async ({ to, disease, confidence, risk, animalType, timestamp }) => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.log('[Email] Email not configured, skipping alert.');
    return false;
  }

  try {
    const transporter = createTransporter();
    const riskColor = risk === 'High' ? '#c0392b' : risk === 'Medium' ? '#e67e22' : '#27ae60';

    await transporter.sendMail({
      from: `"SmartVent AI" <${process.env.EMAIL_USER}>`,
      to: to || process.env.ALERT_EMAIL,
      subject: `⚠️ [${risk} Risk] Disease Detected - ${disease}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto">
          <div style="background:#005f73;padding:20px;text-align:center">
            <h2 style="color:white">🐾 SmartVent AI - Disease Alert</h2>
          </div>
          <div style="padding:30px;background:#f9f9f9">
            <h3 style="color:${riskColor}">⚠️ ${risk} Risk Detected</h3>
            <table style="width:100%;border-collapse:collapse;margin-top:15px">
              <tr><td style="padding:8px;font-weight:bold">Disease</td><td>${disease}</td></tr>
              <tr><td style="padding:8px;font-weight:bold">Animal</td><td>${animalType}</td></tr>
              <tr><td style="padding:8px;font-weight:bold">Confidence</td><td>${(confidence * 100).toFixed(1)}%</td></tr>
              <tr><td style="padding:8px;font-weight:bold">Risk Level</td><td style="color:${riskColor}"><b>${risk}</b></td></tr>
              <tr><td style="padding:8px;font-weight:bold">Time</td><td>${new Date(timestamp).toLocaleString()}</td></tr>
            </table>
            <p style="margin-top:20px;color:#666">Please check the animal immediately and consult a veterinarian.</p>
          </div>
          <div style="background:#005f73;padding:15px;text-align:center;color:white;font-size:0.8rem">
            SmartVent AI — Animal Health Monitoring System
          </div>
        </div>
      `
    });

    console.log(`[Email] Alert sent to ${to}`);
    return true;
  } catch (err) {
    console.error('[Email] Failed to send alert:', err.message);
    return false;
  }
};

/**
 * Send ventilation/sensor alert
 */
const sendSensorAlert = async ({ to, type, value, threshold }) => {
  if (!process.env.EMAIL_USER) return false;

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: `"SmartVent AI" <${process.env.EMAIL_USER}>`,
      to: to || process.env.ALERT_EMAIL,
      subject: `🌡️ Sensor Alert: ${type} threshold exceeded`,
      html: `
        <p><strong>${type}</strong> has exceeded safe threshold.</p>
        <p>Current Value: <strong>${value}</strong> | Threshold: <strong>${threshold}</strong></p>
        <p>Automatic ventilation response has been triggered.</p>
      `
    });
    return true;
  } catch (err) {
    console.error('[Email] Sensor alert failed:', err.message);
    return false;
  }
};

module.exports = { sendDiseaseAlert, sendSensorAlert };
