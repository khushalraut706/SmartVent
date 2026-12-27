// routes/disease.js
const express = require('express');
const router = express.Router();
const path = require('path');
const DiseaseLog = require('../models/DiseaseLog');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { analyzeImage } = require('../utils/diseaseAI');
const { sendDiseaseAlert } = require('../utils/emailAlert');

// ==========================================
// POST /api/disease/upload-image
// Upload and analyze image for disease
// ==========================================
router.post('/upload-image', protect, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image uploaded.' });
    }

    const { animalType, notes, latitude, longitude } = req.body;

    // Run AI analysis
    console.log(`[Disease] Analyzing: ${req.file.filename}`);
    const aiResult = await analyzeImage(
      req.file.path,
      req.file.originalname,
      animalType
    );

    // Build location if provided
    const location = (latitude && longitude)
      ? { latitude: parseFloat(latitude), longitude: parseFloat(longitude) }
      : undefined;

    // Save to database
    const log = await DiseaseLog.create({
      userId: req.user._id,
      imagePath: req.file.filename,
      imageOriginalName: req.file.originalname,
      disease: aiResult.disease,
      confidence: aiResult.confidence,
      risk: aiResult.risk,
      animalType: aiResult.animalType,
      location,
      notes,
      timestamp: new Date()
    });

    // Send email alert for High risk
    if (aiResult.risk === 'High') {
      const alertSent = await sendDiseaseAlert({
        to: req.user.email,
        disease: aiResult.disease,
        confidence: aiResult.confidence,
        risk: aiResult.risk,
        animalType: aiResult.animalType,
        timestamp: log.timestamp
      });
      await DiseaseLog.findByIdAndUpdate(log._id, { alertSent });
    }

    res.status(201).json({
      success: true,
      message: 'Image analyzed successfully.',
      result: {
        logId: log._id,
        disease: aiResult.disease,
        confidence: aiResult.confidence,
        confidencePercent: aiResult.confidencePercent,
        risk: aiResult.risk,
        animalType: aiResult.animalType,
        symptoms: aiResult.symptoms,
        recommendation: aiResult.recommendation,
        modelVersion: aiResult.modelVersion,
        processingTime: aiResult.processingTime,
        source: aiResult.source,
        timestamp: log.timestamp
      }
    });
  } catch (err) {
    console.error('[Disease Upload]', err);
    res.status(500).json({ success: false, message: 'Error analyzing image.' });
  }
});

// ==========================================
// GET /api/disease/history
// Get disease detection history for current user
// ==========================================
router.get('/history', protect, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const filter = { userId: req.user._id };
    if (req.query.risk) filter.risk = req.query.risk;
    if (req.query.animalType) filter.animalType = req.query.animalType;

    const [logs, total] = await Promise.all([
      DiseaseLog.find(filter)
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      DiseaseLog.countDocuments(filter)
    ]);

    // Summary stats
    const stats = await DiseaseLog.aggregate([
      { $match: { userId: req.user._id } },
      { $group: { _id: '$risk', count: { $sum: 1 } } }
    ]);

    res.json({
      success: true,
      data: logs,
      stats: stats.reduce((acc, s) => { acc[s._id] = s.count; return acc; }, {}),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    console.error('[Disease History]', err);
    res.status(500).json({ success: false, message: 'Error fetching history.' });
  }
});

// ==========================================
// GET /api/disease/stats
// Disease stats (for charts)
// ==========================================
router.get('/stats', protect, async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [byRisk, byAnimal, byDay] = await Promise.all([
      // By risk level
      DiseaseLog.aggregate([
        { $match: { userId: req.user._id, timestamp: { $gte: since } } },
        { $group: { _id: '$risk', count: { $sum: 1 } } }
      ]),
      // By animal type
      DiseaseLog.aggregate([
        { $match: { userId: req.user._id, timestamp: { $gte: since } } },
        { $group: { _id: '$animalType', count: { $sum: 1 } } }
      ]),
      // By day (last 7 days)
      DiseaseLog.aggregate([
        { $match: { userId: req.user._id, timestamp: { $gte: new Date(Date.now() - 7 * 86400000) } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
            count: { $sum: 1 },
            highRisk: { $sum: { $cond: [{ $eq: ['$risk', 'High'] }, 1, 0] } }
          }
        },
        { $sort: { _id: 1 } }
      ])
    ]);

    res.json({
      success: true,
      byRisk: byRisk.reduce((a, x) => { a[x._id] = x.count; return a; }, {}),
      byAnimal: byAnimal.reduce((a, x) => { a[x._id] = x.count; return a; }, {}),
      byDay
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching stats.' });
  }
});

module.exports = router;
