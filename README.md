# SmartVent AI — Full Stack Setup Guide

## Folder Structure
```
smartvent/
├── backend/
│   ├── server.js              # Express entry point
│   ├── .env.example           # Config template
│   ├── package.json
│   ├── models/
│   │   ├── User.js            # MongoDB User schema
│   │   ├── DiseaseLog.js      # Detection log schema
│   │   └── SensorData.js      # IoT sensor schema
│   ├── routes/
│   │   ├── auth.js            # POST /register, POST /login
│   │   ├── disease.js         # POST /upload-image, GET /history
│   │   ├── dashboard.js       # GET /live, GET /history
│   │   ├── admin.js           # Admin panel routes
│   │   └── chatbot.js         # AI chatbot route
│   ├── middleware/
│   │   ├── auth.js            # JWT protect + adminOnly
│   │   └── upload.js          # Multer image upload
│   └── utils/
│       ├── diseaseAI.js       # AI disease detection (mock + Python bridge)
│       ├── ventilationAI.js   # Smart ventilation simulation
│       └── emailAlert.js      # NodeMailer alerts
├── ai-service/
│   ├── app.py                 # Python Flask + TensorFlow
│   └── requirements.txt
└── frontend/
    └── index.html             # Complete frontend (self-contained)
```

---

## Step-by-Step Setup

### 1. Prerequisites
- Node.js v18+
- MongoDB (local via Compass OR Atlas)
- Python 3.9+ (optional, for real AI)
- Git

---

### 2. MongoDB Setup

**Option A — MongoDB Compass (local):**
1. Download from https://www.mongodb.com/try/download/compass
2. Install and open Compass
3. Connect to: `mongodb://localhost:27017`
4. Database `smartvent_db` and collections are auto-created on first run

**Option B — MongoDB Atlas (cloud):**
1. Go to https://cloud.mongodb.com
2. Create free cluster
3. Get connection string → paste in `.env` as `MONGODB_URI`

---

### 3. Backend Setup
```bash
cd smartvent/backend
npm install
cp .env.example .env
# Edit .env with your MongoDB URI and other configs
node server.js
```

Server runs on: http://localhost:5000

**First run auto-creates admin:**
- Username: `admin`
- Password: `Admin@1234`

---

### 4. Frontend Setup
Simply open `frontend/index.html` in your browser.

**IMPORTANT:** If backend is running, update `API_BASE` in the frontend JS:
```javascript
const API_BASE = 'http://localhost:5000/api';
```

The frontend works in **demo mode** even without a backend — all features simulate realistic data.

---

### 5. Python AI Service (Optional)
```bash
cd smartvent/ai-service
pip install flask tensorflow pillow numpy flask-cors
python app.py
```

Service runs on: http://localhost:5001

Set in `.env`:
```
AI_SERVICE_URL=http://localhost:5001
```

---

### 6. Email Alerts (Optional)
In `.env`:
```
EMAIL_USER=your_gmail@gmail.com
EMAIL_PASS=your_app_password    # Gmail App Password (not regular password)
ALERT_EMAIL=admin@example.com
```

Get Gmail App Password: Gmail → Settings → Security → 2-Step Verification → App Passwords

---

## API Reference

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | /api/auth/register | Public | Register new user |
| POST | /api/auth/login | Public | Login, get JWT |
| GET | /api/auth/me | User | Get current user |
| POST | /api/disease/upload-image | User | Upload image for AI detection |
| GET | /api/disease/history | User | Detection history |
| GET | /api/disease/stats | User | Charts data |
| GET | /api/dashboard/live | User | Live sensor reading |
| GET | /api/dashboard/history | User | Sensor history for charts |
| GET | /api/dashboard/summary | User | Dashboard summary |
| POST | /api/chatbot/ask | User | AI health chatbot |
| GET | /api/admin/users | Admin | All users |
| DELETE | /api/admin/users/:id | Admin | Delete user |
| PATCH | /api/admin/users/:id/toggle | Admin | Activate/deactivate |
| GET | /api/admin/reports | Admin | All disease reports |
| GET | /api/admin/system | Admin | System stats |
| GET | /api/health | Public | Health check |

---

## Deployment Guide

### Backend → Railway
1. Push code to GitHub
2. Go to https://railway.app → New Project → Deploy from GitHub
3. Select `smartvent/backend` folder
4. Add environment variables in Railway dashboard
5. Get deployed URL (e.g., `https://smartvent-api.railway.app`)

### Backend → Render
1. Go to https://render.com → New Web Service
2. Connect GitHub repo, set root as `smartvent/backend`
3. Build command: `npm install`
4. Start command: `node server.js`
5. Add all `.env` variables

### Frontend → Netlify
1. Update `API_BASE` in `frontend/index.html` to your deployed backend URL
2. Drag & drop `frontend/` folder to https://netlify.com

### Frontend → Vercel
```bash
cd smartvent/frontend
npx vercel
```

### MongoDB → Atlas
1. Create cluster at https://cloud.mongodb.com
2. Add connection string to backend environment variables

### Python AI → Render
1. Deploy `ai-service/` as a separate Render Web Service
2. Build: `pip install -r requirements.txt`
3. Start: `gunicorn app:app`
4. Set `AI_SERVICE_URL` in backend env to the deployed Python URL

---

## Features Summary

| Feature | Status |
|---------|--------|
| JWT Authentication | ✅ Full |
| bcrypt Password Hashing | ✅ Full |
| Role-based Access (Admin/User) | ✅ Full |
| MongoDB Collections | ✅ Full |
| Image Upload (Multer) | ✅ Full |
| AI Disease Detection (Mock) | ✅ Full |
| Python TensorFlow Integration | ✅ Ready |
| Smart Ventilation AI | ✅ Full |
| Real-time Dashboard | ✅ Full |
| Chart.js Analytics | ✅ Full |
| Email Alerts (NodeMailer) | ✅ Full |
| Admin Panel | ✅ Full |
| Chatbot (AI + Knowledge Base) | ✅ Full |
| Camera Capture | ✅ Full |
| Detection History | ✅ Full |
| Demo Mode (no backend) | ✅ Full |
| Deployment Ready | ✅ Full |
