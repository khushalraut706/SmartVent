// routes/dashboard.js

const express = require('express');
const router = express.Router();

const SensorData = require('../models/SensorData');
const DiseaseLog = require('../models/DiseaseLog');

const { protect } = require('../middleware/auth');
const { getFullSensorSnapshot } = require('../utils/ventilationAI');
const { sendSensorAlert } = require('../utils/emailAlert');


// ==========================================
// GET /api/dashboard/live
// Get live sensor reading (IoT simulation)
// ==========================================
router.get('/live', protect, async (req, res) => {
  try {

    const snapshot = getFullSensorSnapshot();

    // Save sensor data to DB
    const record = await SensorData.create(snapshot);


    // ==========================================
    // SENSOR ALERTS
    // ==========================================
    if (snapshot.tempAlert || snapshot.aqAlert) {

      for (const alert of snapshot.alerts) {

        const recentAlert = await SensorData.findOne({

          tempAlert:
            alert.type === 'Temperature'
              ? true
              : undefined,

          aqAlert:
            alert.type === 'Air Quality'
              ? true
              : undefined,

          timestamp: {
            $gte: new Date(
              Date.now() - 15 * 60 * 1000
            )
          }

        }).limit(1);


        if (!recentAlert) {

          await sendSensorAlert({

            to: req.user.email,

            type: alert.type,

            value: alert.value,

            threshold: alert.threshold

          });

        }

      }

    }


    // ==========================================
    // RESPONSE
    // ==========================================
    res.json({

      success: true,

      data: {

        temperature:
          parseFloat(
            snapshot.temperature.toFixed(1)
          ),

        humidity:
          parseFloat(
            snapshot.humidity.toFixed(1)
          ),

        airQualityIndex:
          parseFloat(
            snapshot.airQualityIndex.toFixed(0)
          ),

        airQualityLabel:
          snapshot.airQualityLabel,

        co2Level:
          parseFloat(
            snapshot.co2Level.toFixed(0)
          ),

        ammonia:
          parseFloat(
            snapshot.ammonia.toFixed(1)
          ),

        ventilationStatus:
          snapshot.ventilationStatus,

        fanSpeed:
          snapshot.fanSpeed,

        alerts:
          snapshot.alerts,

        source:
          snapshot.source,

        timestamp:
          snapshot.timestamp,

        recordId:
          record._id

      }

    });

  } catch (err) {

    console.error(
      '[Dashboard Live]',
      err
    );

    res.status(500).json({

      success: false,

      message:
        'Error fetching sensor data.'

    });

  }

});



// ==========================================
// GET /api/dashboard/history
// Sensor history for charts
// DO NOT REMOVE THIS ROUTE
// ==========================================
router.get('/history', protect, async (req, res) => {

  try {

    const hours =
      parseInt(req.query.hours) || 24;

    const since =
      new Date(
        Date.now() -
        hours * 60 * 60 * 1000
      );


    const records =
      await SensorData.find({
        timestamp: {
          $gte: since
        }
      })

      .sort({
        timestamp: 1
      })

      .select(
        'temperature humidity airQualityIndex ventilationStatus fanSpeed timestamp'
      )

      .limit(500)

      .lean();


    res.json({

      success: true,

      data: records,

      count: records.length

    });


  } catch (err) {

    console.error(
      '[Sensor History]',
      err
    );

    res.status(500).json({

      success: false,

      message:
        'Error fetching sensor history.'

    });

  }

});



// ==========================================
// GET /api/dashboard/summary
// Dashboard summary
// ==========================================
router.get('/summary', protect, async (req, res) => {

  try {

    const since7d =
      new Date(
        Date.now() -
        7 * 86400000
      );


    const [

      latestSensor,

      totalDetections,

      highRiskCount,

      recentDetections

    ] = await Promise.all([

      // Latest sensor reading
      SensorData
        .findOne()
        .sort({
          timestamp: -1
        })
        .lean(),


      // Total disease detections
      DiseaseLog.countDocuments({
        userId: req.user._id
      }),


      // High-risk detections in last 7 days
      DiseaseLog.countDocuments({

        userId: req.user._id,

        risk: 'High',

        timestamp: {
          $gte: since7d
        }

      }),


      // Recent disease detections
      DiseaseLog
        .find({
          userId: req.user._id
        })

        .sort({
          timestamp: -1
        })

        .limit(5)

        .select(
          'disease risk animalType confidence timestamp'
        )

        .lean()

    ]);


    res.json({

      success: true,

      sensor: latestSensor,

      stats: {

        totalDetections,

        highRiskLast7Days:
          highRiskCount

      },

      recentDetections

    });


  } catch (err) {

    console.error(
      '[Dashboard Summary]',
      err
    );

    res.status(500).json({

      success: false,

      message:
        'Error fetching summary.'

    });

  }

});



// ======================================================
// POST /api/dashboard/disease-history
// Save AI disease detection to MongoDB
// ======================================================
router.post(
  '/disease-history',
  protect,
  async (req, res) => {

    try {

      const {

        imagePath,

        imageOriginalName,

        disease,

        confidence,

        risk,

        animalType,

        notes

      } = req.body;


      // ==========================================
      // VALIDATION
      // ==========================================
      if (
        !disease ||
        confidence === undefined ||
        !risk
      ) {

        return res.status(400).json({

          success: false,

          message:
            'Disease, confidence and risk are required.'

        });

      }


      // ==========================================
      // VALIDATE CONFIDENCE
      // ==========================================
      const confidenceNumber =
        Number(confidence);


      if (
        Number.isNaN(confidenceNumber) ||
        confidenceNumber < 0 ||
        confidenceNumber > 1
      ) {

        return res.status(400).json({

          success: false,

          message:
            'Confidence must be between 0 and 1.'

        });

      }


      // ==========================================
      // VALIDATE RISK
      // ==========================================
      const validRisks = [
        'Low',
        'Medium',
        'High'
      ];


      if (!validRisks.includes(risk)) {

        return res.status(400).json({

          success: false,

          message:
            'Invalid risk value.'

        });

      }


      // ==========================================
      // VALIDATE ANIMAL TYPE
      // ==========================================
      const validAnimals = [
        'Dog',
        'Cow',
        'Poultry',
        'Goat',
        'Unknown'
      ];


      const finalAnimalType =
        validAnimals.includes(animalType)
          ? animalType
          : 'Dog';


      // ==========================================
      // CREATE DISEASE LOG
      // ==========================================
      const log =
        await DiseaseLog.create({

          userId:
            req.user._id,

          imagePath:
            imagePath ||
            imageOriginalName ||
            'ai-detection',

          imageOriginalName:
            imageOriginalName || '',

          disease:

            disease,

          confidence:
            confidenceNumber,

          risk:

            risk,

          animalType:
            finalAnimalType,

          notes:
            notes || ''

        });


      console.log(
        '✅ Disease detection saved:',
        log._id
      );


      // ==========================================
      // RESPONSE
      // ==========================================
      res.status(201).json({

        success: true,

        message:
          'Detection saved to history.',

        data: log

      });


    } catch (err) {

      console.error(
        '[Save Disease History]',
        err
      );

      res.status(500).json({

        success: false,

        message:
          'Error saving disease history.'

      });

    }

  }
);



// ======================================================
// GET /api/dashboard/disease-history
// Get AI disease detection history
// ======================================================
router.get(
  '/disease-history',
  protect,
  async (req, res) => {

    try {

      // ==========================================
      // PAGINATION
      // ==========================================
      const page =
        Math.max(
          parseInt(req.query.page) || 1,
          1
        );


      const limit =
        Math.min(
          Math.max(
            parseInt(req.query.limit) || 15,
            1
          ),
          100
        );


      const skip =
        (page - 1) * limit;


      // ==========================================
      // FILTER
      // ==========================================
      const filter = {

        userId:
          req.user._id

      };


      // Optional risk filter
      if (
        req.query.risk &&
        [
          'Low',
          'Medium',
          'High'
        ].includes(req.query.risk)
      ) {

        filter.risk =
          req.query.risk;

      }


      // ==========================================
      // GET RECORDS + TOTAL
      // ==========================================
      const [
        logs,
        total
      ] = await Promise.all([

        DiseaseLog
          .find(filter)

          .sort({
            timestamp: -1
          })

          .skip(skip)

          .limit(limit)

          .select(
            'disease confidence risk animalType timestamp imageOriginalName'
          )

          .lean(),


        DiseaseLog.countDocuments(
          filter
        )

      ]);


      // ==========================================
      // GET RISK STATISTICS
      // ==========================================
      const [
        high,
        medium,
        low
      ] = await Promise.all([

        DiseaseLog.countDocuments({

          userId:
            req.user._id,

          risk:
            'High'

        }),


        DiseaseLog.countDocuments({

          userId:
            req.user._id,

          risk:
            'Medium'

        }),


        DiseaseLog.countDocuments({

          userId:
            req.user._id,

          risk:
            'Low'

        })

      ]);


      // ==========================================
      // RESPONSE
      // ==========================================
      res.json({

        success: true,

        data:
          logs,

        stats: {

          High:
            high,

          Medium:
            medium,

          Low:
            low

        },

        pagination: {

          page:

            page,

          limit:

            limit,

          total:

            total,

          pages:

            Math.ceil(
              total / limit
            )

        }

      });


    } catch (err) {

      console.error(
        '[Disease History]',
        err
      );

      res.status(500).json({

        success: false,

        message:
          'Error fetching disease history.'

      });

    }

  }
);

  

// ==========================================
// EXPORT ROUTER
// ==========================================
module.exports = router;