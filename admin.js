// routes/admin.js
const express = require('express');
const router = express.Router();
const User = require('../models/User');
const DiseaseLog = require('../models/DiseaseLog');
const SensorData = require('../models/SensorData');
const { protect, adminOnly } = require('../middleware/auth');

// All admin routes require auth + admin role
router.use(protect, adminOnly);

// ==========================================
// GET /api/admin/users — List all users
// ==========================================
router.get('/users', async (req, res) => {
  try {
    const users = await User.find({})
      .select('-password')
      .sort({ createdAt: -1 })
      .lean();

    // Enrich with detection count
    const enriched = await Promise.all(users.map(async (u) => ({
      ...u,
      detectionCount: await DiseaseLog.countDocuments({ userId: u._id })
    })));

    res.json({ success: true, data: enriched, total: enriched.length });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching users.' });
  }
});

// ==========================================
// DELETE /api/admin/users/:id — Delete user
// ==========================================
router.delete('/users/:id', async (req, res) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot delete yourself.' });
    }

    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    // Also remove their disease logs
    await DiseaseLog.deleteMany({ userId: req.params.id });

    res.json({ success: true, message: 'User and associated data deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error deleting user.' });
  }
});

// ==========================================
// PATCH /api/admin/users/:id/toggle — Activate/deactivate
// ==========================================
router.patch('/users/:id/toggle', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    user.isActive = !user.isActive;
    await user.save();

    res.json({ success: true, message: `User ${user.isActive ? 'activated' : 'deactivated'}.`, isActive: user.isActive });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error updating user.' });
  }
});

// ==========================================
// GET /api/admin/reports — All disease logs
// ==========================================
router.get('/reports', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;

    const [logs, total] = await Promise.all([
      DiseaseLog.find({})
        .populate('userId', 'username email')
        .sort({ timestamp: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      DiseaseLog.countDocuments({})
    ]);

    res.json({
      success: true,
      data: logs,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching reports.' });
  }
});

// ==========================================
// GET /api/admin/system — System overview
// ==========================================
router.get('/system', async (req, res) => {
  try {
    const [totalUsers, totalDetections, highRisk, latestSensor, sensorCount] = await Promise.all([
      User.countDocuments({}),
      DiseaseLog.countDocuments({}),
      DiseaseLog.countDocuments({ risk: 'High' }),
      SensorData.findOne().sort({ timestamp: -1 }).lean(),
      SensorData.countDocuments({})
    ]);

    res.json({
      success: true,
      system: {
        totalUsers,
        totalDetections,
        highRiskDetections: highRisk,
        sensorReadings: sensorCount,
        latestSensor,
        serverTime: new Date(),
        uptime: process.uptime()
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error fetching system stats.' });
  }
});

module.exports = router;
