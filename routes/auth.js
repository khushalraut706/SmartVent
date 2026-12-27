const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// ==========================================
// TOKEN GENERATOR
// ==========================================
const generateToken = (id) => {
  return jwt.sign(
    { id },
    process.env.JWT_SECRET,
    {
      expiresIn: '7d',
    }
  );
};

// ==========================================
// REGISTER USER
// ==========================================
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Validation
    if (!username || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required',
      });
    }

    // Check duplicate username OR email
    const existingUser = await User.findOne({
      $or: [
        { username: username },
        { email: email },
      ],
    });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Username or email already exists',
      });
    }

    // Create user
    const user = await User.create({
      username,
      email,
      password,
    });

    // Safe user response
    const safeUser = {
      _id: user._id,
      username: user.username,
      email: user.email,
    };

    // Generate REAL JWT
    const token = generateToken(user._id);

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
      user: safeUser,
    });

  } catch (err) {
    console.error('❌ Register Error:', err);

    return res.status(500).json({
      success: false,
      message: err.message || 'Server Error',
    });
  }
});

// ==========================================
// LOGIN USER
// ==========================================
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    // Validation
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username/email and password are required',
      });
    }

    // Login using USERNAME OR EMAIL
    const user = await User.findOne({
      $or: [
        { username: username },
        { email: username },
      ],
    }).select('+password');

    // User not found
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username/email or password',
      });
    }

    // Check password
    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username/email or password',
      });
    }

    // Safe user response
    const safeUser = {
      _id: user._id,
      username: user.username,
      email: user.email,
    };

    // Generate REAL JWT
    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: safeUser,
    });

  } catch (err) {
    console.error('❌ Login Error:', err);

    return res.status(500).json({
      success: false,
      message: err.message || 'Server Error',
    });
  }
});

// ==========================================
// TEST ROUTE
// ==========================================
router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Auth route working ✅',
  });
});

module.exports = router;