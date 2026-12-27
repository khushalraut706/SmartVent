# ai-service/app.py
# SmartVent AI — Python Flask Disease Detection Service
# Uses TensorFlow/Keras for real image classification
# Run: pip install flask tensorflow pillow numpy && python app.py

from flask import Flask, request, jsonify
import numpy as np
import os
import time
from PIL import Image
import io

app = Flask(__name__)

# ==========================================
# TensorFlow Model Loading
# Comment out if TensorFlow not installed
# ==========================================
MODEL_LOADED = False
model = None

try:
    import tensorflow as tf
    # Option 1: Load a pre-trained MobileNetV2 (general image classification)
    # For production: replace with your fine-tuned animal disease model
    model = tf.keras.applications.MobileNetV2(weights='imagenet', include_top=True)
    MODEL_LOADED = True
    print("✅ TensorFlow MobileNetV2 model loaded")
except Exception as e:
    print(f"⚠️ TensorFlow not available, using mock: {e}")

# Disease mapping (for mock / post-processing)
DISEASE_PROFILES = {
    'dog': [
        {'disease': 'Rabies', 'confidence_range': (0.88, 0.97), 'risk': 'High'},
        {'disease': 'Canine Distemper', 'confidence_range': (0.82, 0.94), 'risk': 'High'},
        {'disease': 'Mange', 'confidence_range': (0.78, 0.92), 'risk': 'Medium'},
        {'disease': 'Kennel Cough', 'confidence_range': (0.70, 0.88), 'risk': 'Medium'},
        {'disease': 'Healthy', 'confidence_range': (0.90, 0.99), 'risk': 'Low'},
    ],
    'cow': [
        {'disease': 'Foot and Mouth Disease', 'confidence_range': (0.87, 0.96), 'risk': 'High'},
        {'disease': 'Mastitis', 'confidence_range': (0.83, 0.94), 'risk': 'Medium'},
        {'disease': 'Lumpy Skin Disease', 'confidence_range': (0.79, 0.91), 'risk': 'High'},
        {'disease': 'Healthy', 'confidence_range': (0.90, 0.99), 'risk': 'Low'},
    ]
}

def preprocess_image(image_bytes):
    """Preprocess image for model input"""
    img = Image.open(io.BytesIO(image_bytes)).convert('RGB')
    img = img.resize((224, 224))
    img_array = np.array(img) / 255.0
    return np.expand_dims(img_array, axis=0)

def mock_predict(filename=''):
    """Mock prediction when model not available"""
    import random
    fname = filename.lower()
    
    if 'dog' in fname or 'canine' in fname:
        profiles = DISEASE_PROFILES['dog']
    elif 'cow' in fname or 'cattle' in fname:
        profiles = DISEASE_PROFILES['cow']
    else:
        profiles = DISEASE_PROFILES['dog']  # default
    
    # 55% chance of healthy
    if random.random() < 0.55:
        selected = next(p for p in profiles if p['disease'] == 'Healthy')
    else:
        non_healthy = [p for p in profiles if p['disease'] != 'Healthy']
        selected = random.choice(non_healthy)
    
    min_c, max_c = selected['confidence_range']
    confidence = round(random.uniform(min_c, max_c), 4)
    
    return {
        'disease': selected['disease'],
        'confidence': confidence,
        'confidencePercent': f"{confidence * 100:.1f}%",
        'risk': selected['risk'],
        'source': 'Mock'
    }

@app.route('/health', methods=['GET'])
def health():
    return jsonify({
        'status': 'SmartVent Python AI Service Running',
        'model_loaded': MODEL_LOADED,
        'timestamp': time.time()
    })

@app.route('/predict', methods=['POST'])
def predict():
    """Main prediction endpoint"""
    start = time.time()
    
    if 'image' not in request.files:
        return jsonify({'error': 'No image provided'}), 400
    
    file = request.files['image']
    image_bytes = file.read()
    filename = file.filename or ''
    
    try:
        if MODEL_LOADED and model:
            # Real TensorFlow prediction
            img_array = preprocess_image(image_bytes)
            predictions = model.predict(img_array, verbose=0)
            
            # Decode ImageNet predictions
            decoded = tf.keras.applications.mobilenet_v2.decode_predictions(predictions, top=3)[0]
            top_label = decoded[0][1].replace('_', ' ').title()
            top_conf = float(decoded[0][2])
            
            # Map ImageNet label to animal disease (simplified)
            result = {
                'disease': map_to_disease(top_label),
                'confidence': round(top_conf, 4),
                'confidencePercent': f"{top_conf * 100:.1f}%",
                'risk': 'High' if top_conf > 0.85 else 'Medium' if top_conf > 0.6 else 'Low',
                'source': 'TensorFlow-MobileNetV2',
                'rawLabel': top_label
            }
        else:
            result = mock_predict(filename)
    except Exception as e:
        print(f"Prediction error: {e}")
        result = mock_predict(filename)
    
    elapsed = round((time.time() - start) * 1000)
    result['processingTime'] = f"{elapsed}ms"
    result['animalType'] = detect_animal(filename)
    result['recommendation'] = get_recommendation(result['risk'], result['disease'])
    result['symptoms'] = get_symptoms(result['disease'])
    result['modelVersion'] = 'SmartVent-TF-v1.0' if MODEL_LOADED else 'SmartVent-Mock-v1.0'
    
    return jsonify(result)

def map_to_disease(label):
    label_lower = label.lower()
    mapping = {
        'labrador': 'Healthy', 'golden': 'Healthy', 'bulldog': 'Possible Skin Infection',
        'cattle': 'Healthy', 'ox': 'Healthy', 'hen': 'Healthy',
    }
    for k, v in mapping.items():
        if k in label_lower:
            return v
    return 'Condition Detected - Vet Evaluation Required'

def detect_animal(filename):
    f = filename.lower()
    if 'dog' in f or 'canine' in f: return 'Dog'
    if 'cow' in f or 'cattle' in f: return 'Cow'
    if 'chicken' in f or 'poultry' in f: return 'Poultry'
    if 'goat' in f: return 'Goat'
    return 'Unknown'

def get_recommendation(risk, disease):
    if risk == 'High':
        return f'URGENT: Isolate the animal. Contact a vet immediately for {disease}.'
    elif risk == 'Medium':
        return f'Monitor closely. Schedule vet appointment for {disease} evaluation.'
    return 'Animal appears healthy. Continue regular monitoring.'

def get_symptoms(disease):
    symptoms_map = {
        'Rabies': ['aggression', 'foaming', 'paralysis'],
        'Foot and Mouth Disease': ['blisters', 'lameness', 'drooling'],
        'Mastitis': ['udder swelling', 'abnormal milk'],
        'Healthy': []
    }
    return symptoms_map.get(disease, ['visible abnormality'])

if __name__ == '__main__':
    print("🚀 SmartVent Python AI Service starting on port 5001...")
    app.run(host='0.0.0.0', port=5001, debug=False)
