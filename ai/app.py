
from flask import Flask, request, jsonify
from flask_cors import CORS

import tensorflow as tf
import numpy as np

from tensorflow.keras.preprocessing import image
from tensorflow.keras.applications.mobilenet_v2 import preprocess_input

import os
import json
import uuid
from werkzeug.utils import secure_filename

# ==========================================
# FLASK APP
# ==========================================

app = Flask(__name__)

CORS(app, resources={r"/*": {"origins": "*"}})

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

MODEL_DIR = os.path.join(BASE_DIR, "model")

UNIFIED_MODEL_PATH = os.path.join(
    MODEL_DIR,
    "unified_animal_disease_model.keras"
)

CLASS_PATH = os.path.join(
    MODEL_DIR,
    "unified_class_names.json"
)

DOG_MODEL_PATH = os.path.join(
    MODEL_DIR,
    "dog_disease_model.keras"
)

# ==========================================
# DOG MODEL CLASSES
# ==========================================

DOG_CLASSES = [
    "Dermatitis",
    "Fungal_infections",
    "Healthy",
    "Hypersensitivity",
    "demodicosis",
    "ringworm"
]

# ==========================================
# DISEASE INFORMATION
# ==========================================

DISEASE_INFO = {
    "Dermatitis": {
        "symptoms": ["Red skin", "Itching", "Inflammation"],
        "treatment": [
            "Keep affected area clean",
            "Consult a veterinarian",
            "Follow veterinary treatment advice"
        ]
    },

    "Fungal_infections": {
        "symptoms": ["Hair loss", "Scaly skin", "Red patches"],
        "treatment": [
            "Consult a veterinarian",
            "Follow prescribed antifungal treatment",
            "Maintain hygiene"
        ]
    },

    "Healthy": {
        "symptoms": ["No disease pattern detected"],
        "treatment": [
            "Maintain good hygiene",
            "Provide balanced nutrition",
            "Follow regular veterinary checkups"
        ]
    },

    "Hypersensitivity": {
        "symptoms": ["Skin irritation", "Scratching", "Redness"],
        "treatment": [
            "Identify possible allergens",
            "Consult a veterinarian",
            "Follow prescribed treatment"
        ]
    },

    "demodicosis": {
        "symptoms": ["Hair loss", "Skin redness", "Skin lesions"],
        "treatment": [
            "Veterinary examination",
            "Follow prescribed mite treatment",
            "Maintain skin hygiene"
        ]
    },

    "ringworm": {
        "symptoms": ["Circular patches", "Hair loss", "Skin irritation"],
        "treatment": [
            "Consult a veterinarian",
            "Follow prescribed antifungal treatment",
            "Maintain hygiene"
        ]
    }
}

# ==========================================
# LOAD MODEL
# ==========================================


# ==========================================
# LOAD MODEL
# ==========================================

model = None
classes = []
model_type = None

if os.path.exists(UNIFIED_MODEL_PATH) and os.path.exists(CLASS_PATH):

    print("Loading Unified Animal Disease Model...")

    model = tf.keras.models.load_model(
        UNIFIED_MODEL_PATH,
        compile=False
    )

    # Load class names from JSON list
    with open(CLASS_PATH, "r", encoding="utf-8") as f:
        classes = json.load(f)

    if not isinstance(classes, list):
        raise ValueError(
            "Invalid class names file. Expected a JSON list."
        )

    model_type = "unified"

    print("Unified Model Loaded Successfully")

elif os.path.exists(DOG_MODEL_PATH):

    print("Unified model not found.")
    print("Loading existing Dog Disease Model...")

    model = tf.keras.models.load_model(
        DOG_MODEL_PATH,
        compile=False
    )

    classes = DOG_CLASSES
    model_type = "dog"

    print("Dog Model Loaded Successfully")

else:

    raise FileNotFoundError(
        "No trained model found. Please check the model files."
    )

print("Model Type:", model_type)
print("Detected Classes:", classes)


# ==========================================
# HOME
# ==========================================

@app.route("/", methods=["GET"])
def home():

    return jsonify({
        "success": True,
        "message": "SmartVent Animal Disease Detection API Running",
        "model_type": model_type,
        "classes": len(classes)
    })


# ==========================================
# HEALTH CHECK
# ==========================================

@app.route("/health", methods=["GET"])
def health():

    return jsonify({
        "success": True,
        "model_loaded": model is not None,
        "model_type": model_type
    })


# ==========================================
# PREDICTION
# ==========================================

@app.route("/predict", methods=["POST"])
def predict():

    filepath = None

    try:

        if "image" not in request.files:
            return jsonify({
                "success": False,
                "error": "No image uploaded"
            }), 400

        file = request.files["image"]

        if not file.filename:
            return jsonify({
                "success": False,
                "error": "Please select an image"
            }), 400

        extension = os.path.splitext(
            secure_filename(file.filename)
        )[1].lower()

        if extension not in [".jpg", ".jpeg", ".png", ".webp"]:
            return jsonify({
                "success": False,
                "error": "Only JPG, JPEG, PNG and WEBP images are supported"
            }), 400

        filename = str(uuid.uuid4()) + extension

        filepath = os.path.join(UPLOAD_DIR, filename)

        file.save(filepath)

        # ==================================
        # IMAGE PREPROCESSING
        # ==================================

        img = image.load_img(
            filepath,
            target_size=(224, 224),
            color_mode="rgb"
        )

        img_array = image.img_to_array(img)

        img_array = img_array.astype("float32")

        if model_type == "unified":
            img_array = preprocess_input(img_array)
        else:
            img_array = img_array / 255.0

        img_array = np.expand_dims(img_array, axis=0)

        # ==================================
        # MODEL PREDICTION
        # ==================================

        prediction = model.predict(
            img_array,
            verbose=0
        )

        predicted_index = int(np.argmax(prediction[0]))

        confidence = float(
            prediction[0][predicted_index] * 100
        )

        predicted_class = classes[predicted_index]

        # ==================================
        # ANIMAL AND DISEASE EXTRACTION
        # ==================================

        if model_type == "unified" and "__" in predicted_class:

            animal_type, disease = predicted_class.split("__", 1)

        else:

            animal_type = "Dog"
            disease = predicted_class

        # ==================================
        # DISEASE INFORMATION
        # ==================================

        info = DISEASE_INFO.get(
            disease,
            {
                "symptoms": [
                    "The model detected a possible disease pattern.",
                    "Clinical symptoms must be checked separately."
                ],
                "treatment": [
                    "Consult a qualified veterinarian.",
                    "Do not start medication based only on this prediction."
                ]
            }
        )

        print("\n" + "=" * 55)
        print("SMARTVENT AI PREDICTION")
        print("=" * 55)

        print("Animal:", animal_type)
        print("Disease:", disease)
        print("Confidence:", round(confidence, 2), "%")

        print("=" * 55)

        return jsonify({

            "success": True,

            "animal": animal_type,

            "disease": disease,

            "confidence": round(confidence, 2),

            "symptoms": info["symptoms"],

            "treatment": info["treatment"],

            "model_type": model_type,

            "warning": "This is an AI screening result, not a confirmed veterinary diagnosis."

        })

    except Exception as e:

        print("Prediction Error:", str(e))

        return jsonify({
            "success": False,
            "error": "Prediction failed. Please check the image and model."
        }), 500

    finally:

        if filepath and os.path.exists(filepath):
            try:
                os.remove(filepath)
            except OSError:
                pass


# ==========================================
# RUN SERVER
# ==========================================

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5001))

    app.run(
        host="0.0.0.0",
        port=port,
        debug=False
    )
