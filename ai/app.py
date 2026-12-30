
from flask import Flask, request, jsonify
from flask_cors import CORS

import os
import json
import uuid

import numpy as np
from PIL import Image
from werkzeug.utils import secure_filename
from ai_edge_litert.interpreter import Interpreter


# ==========================================
# FLASK APP
# ==========================================

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})

app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

MODEL_DIR = os.path.join(BASE_DIR, "model")

TFLITE_MODEL_PATH = os.path.join(
    MODEL_DIR,
    "dog_disease_model.tflite"
)

CLASS_PATH = os.path.join(
    MODEL_DIR,
    "dog_class_names.json"
)


# ==========================================
# DISEASE INFORMATION
# ==========================================

DISEASE_INFO = {

    # COW DISEASES

    "dermatophilosis": {
        "symptoms": [
            "Crusty skin lesions",
            "Hair loss",
            "Scabs on the skin"
        ],
        "treatment": [
            "Consult a qualified veterinarian",
            "Keep affected skin clean and dry",
            "Follow prescribed veterinary treatment"
        ],
        "prevention": [
            "Maintain clean and dry housing",
            "Avoid prolonged wet conditions",
            "Isolate affected animals when advised"
        ]
    },

    "fmd": {
        "symptoms": [
            "Blisters around the mouth and feet",
            "Excessive salivation",
            "Lameness and fever"
        ],
        "treatment": [
            "Contact a veterinarian immediately",
            "Follow official veterinary instructions",
            "Provide supportive care as advised"
        ],
        "prevention": [
            "Follow recommended vaccination programs",
            "Restrict movement of suspected infected animals",
            "Maintain farm biosecurity"
        ]
    },

    "cow__healthy": {
        "symptoms": [
            "No disease pattern detected by the model"
        ],
        "treatment": [
            "No disease-specific treatment indicated by this prediction"
        ],
        "prevention": [
            "Provide clean drinking water",
            "Maintain balanced nutrition",
            "Schedule regular veterinary checkups"
        ]
    },

    "lumpy": {
        "symptoms": [
            "Skin nodules",
            "Fever",
            "Swelling of lymph nodes"
        ],
        "treatment": [
            "Seek veterinary examination",
            "Follow prescribed supportive treatment",
            "Report suspected cases according to local rules"
        ],
        "prevention": [
            "Follow recommended vaccination programs",
            "Control biting insects",
            "Maintain farm hygiene and biosecurity"
        ]
    },

    "ringworm": {
        "symptoms": [
            "Circular skin patches",
            "Hair loss",
            "Scaly skin"
        ],
        "treatment": [
            "Consult a veterinarian",
            "Follow prescribed antifungal treatment",
            "Clean contaminated equipment and surroundings"
        ],
        "prevention": [
            "Maintain animal hygiene",
            "Avoid sharing contaminated grooming equipment",
            "Limit contact with infected animals"
        ]
    },


    # DOG DISEASES

    "demodicosis": {
        "symptoms": [
            "Hair loss",
            "Skin redness",
            "Skin lesions"
        ],
        "treatment": [
            "Get a veterinary examination",
            "Follow prescribed mite treatment",
            "Maintain skin hygiene"
        ],
        "prevention": [
            "Maintain regular veterinary checkups",
            "Keep the dog's skin clean",
            "Seek early care for unusual hair loss"
        ]
    },

    "dermatitis": {
        "symptoms": [
            "Red skin",
            "Itching",
            "Inflammation"
        ],
        "treatment": [
            "Keep affected skin clean",
            "Consult a veterinarian",
            "Follow veterinary treatment advice"
        ],
        "prevention": [
            "Maintain regular grooming",
            "Identify and avoid possible irritants",
            "Keep bedding and surroundings clean"
        ]
    },

    "fungal_infections": {
        "symptoms": [
            "Hair loss",
            "Scaly skin",
            "Red patches"
        ],
        "treatment": [
            "Consult a veterinarian",
            "Follow prescribed antifungal treatment",
            "Maintain hygiene"
        ],
        "prevention": [
            "Keep the dog's skin and coat clean",
            "Wash bedding regularly",
            "Avoid sharing contaminated grooming tools"
        ]
    },

    "dog__healthy": {
        "symptoms": [
            "No disease pattern detected by the model"
        ],
        "treatment": [
            "No disease-specific treatment indicated by this prediction"
        ],
        "prevention": [
            "Provide balanced nutrition",
            "Maintain regular exercise and grooming",
            "Schedule routine veterinary checkups"
        ]
    },

    "hypersensitivity": {
        "symptoms": [
            "Skin irritation",
            "Scratching",
            "Redness"
        ],
        "treatment": [
            "Identify possible allergens",
            "Consult a veterinarian",
            "Follow prescribed treatment"
        ],
        "prevention": [
            "Avoid known environmental irritants",
            "Maintain clean bedding",
            "Monitor recurring skin reactions"
        ]
    },


    # POULTRY DISEASES

    "coccidiosis": {
        "symptoms": [
            "Diarrhea",
            "Reduced appetite",
            "Weakness and poor growth"
        ],
        "treatment": [
            "Consult a poultry veterinarian",
            "Follow prescribed treatment",
            "Provide clean water and supportive care"
        ],
        "prevention": [
            "Keep litter clean and dry",
            "Avoid overcrowding",
            "Maintain proper sanitation"
        ]
    },

    "poultry__healthy": {
        "symptoms": [
            "No disease pattern detected by the model"
        ],
        "treatment": [
            "No disease-specific treatment indicated by this prediction"
        ],
        "prevention": [
            "Provide clean water and balanced feed",
            "Maintain proper ventilation",
            "Follow poultry vaccination schedules"
        ]
    },

    "new_castle_disease": {
        "symptoms": [
            "Respiratory difficulties",
            "Nervous signs",
            "Reduced egg production"
        ],
        "treatment": [
            "Contact a poultry veterinarian immediately",
            "Follow veterinary and local animal-health guidance",
            "Separate suspected infected birds"
        ],
        "prevention": [
            "Follow recommended vaccination programs",
            "Maintain strict farm biosecurity",
            "Restrict visitors and bird movement when needed"
        ]
    },

    "salmonella": {
        "symptoms": [
            "Diarrhea",
            "Weakness",
            "Reduced feed intake"
        ],
        "treatment": [
            "Consult a poultry veterinarian",
            "Follow appropriate diagnostic testing",
            "Use medication only under veterinary direction"
        ],
        "prevention": [
            "Maintain clean feed and water",
            "Practice proper sanitation",
            "Follow biosecurity and food-safety practices"
        ]
    }
}


# ==========================================
# LOAD TFLITE / LITERT MODEL
# ==========================================

if not os.path.exists(TFLITE_MODEL_PATH):
    raise FileNotFoundError(
        "TFLite model not found: " + TFLITE_MODEL_PATH
    )

if not os.path.exists(CLASS_PATH):
    raise FileNotFoundError(
        "Class names file not found: " + CLASS_PATH
    )

print("Loading SmartVent LiteRT Model...")

interpreter = Interpreter(
    model_path=TFLITE_MODEL_PATH
)

interpreter.allocate_tensors()

input_details = interpreter.get_input_details()
output_details = interpreter.get_output_details()

with open(CLASS_PATH, "r", encoding="utf-8") as f:
    classes = json.load(f)

if not isinstance(classes, list):
    raise ValueError("Invalid class names file. Expected a JSON list.")

if len(classes) != int(np.prod(output_details[0]["shape"][1:])):
    raise ValueError("Model output count does not match class names.")

INPUT_SHAPE = input_details[0]["shape"]

if len(INPUT_SHAPE) != 4 or INPUT_SHAPE[0] != 1:
    raise ValueError("Unexpected model input shape.")

INPUT_HEIGHT = int(INPUT_SHAPE[1])
INPUT_WIDTH = int(INPUT_SHAPE[2])

print("LiteRT Model Loaded Successfully")
print("Input Shape:", INPUT_SHAPE)
print("Output Shape:", output_details[0]["shape"])
print("Model Type: dog_only")
print("Total Classes:", len(classes))


# ==========================================
# IMAGE PREPROCESSING
# ==========================================

def preprocess_image(filepath):

    img = Image.open(filepath).convert("RGB")

    img = img.resize(
        (INPUT_WIDTH, INPUT_HEIGHT),
        Image.Resampling.BILINEAR
    )

    img_array = np.asarray(
        img,
        dtype=np.float32
    )

    # MobileNetV2 preprocessing:
    # Convert pixel values from 0-255 to -1 to +1

    img_array = (img_array / 127.5) - 1.0

    img_array = np.expand_dims(
        img_array,
        axis=0
    )

    return img_array


# ==========================================
# PREDICTION FUNCTION
# ==========================================

def run_prediction(img_array):

    input_index = input_details[0]["index"]
    output_index = output_details[0]["index"]

    interpreter.set_tensor(
        input_index,
        img_array
    )

    interpreter.invoke()

    prediction = interpreter.get_tensor(
        output_index
    )

    scores = np.asarray(
        prediction[0],
        dtype=np.float32
    )

    if not np.all(np.isfinite(scores)):
        raise ValueError("Model returned invalid prediction values.")

    predicted_index = int(np.argmax(scores))

    confidence = float(
        scores[predicted_index] * 100
    )

    return predicted_index, confidence


# ==========================================
# HOME
# ==========================================

@app.route("/", methods=["GET"])
def home():

    return jsonify({
        "success": True,
        "message": "SmartVent Animal Disease Detection API Running",
        "model_type": "dog_only",
        "classes": len(classes)
    })


# ==========================================
# HEALTH CHECK
# ==========================================

@app.route("/health", methods=["GET"])
def health():

    return jsonify({
        "success": True,
        "model_loaded": interpreter is not None,
        "model_type": "dog_only",
        "classes": len(classes)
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

        filepath = os.path.join(
            UPLOAD_DIR,
            filename
        )

        file.save(filepath)

        # IMAGE PREPROCESSING

        img_array = preprocess_image(filepath)

        # RUN LITERT MODEL

        predicted_index, confidence = run_prediction(
            img_array
        )

        predicted_class = classes[predicted_index]

        # EXTRACT ANIMAL AND DISEASE

        animal_type = "dog"
        disease = predicted_class

        # GET DISEASE INFORMATION
        # GET DISEASE INFORMATION
        info = (
            DISEASE_INFO.get(predicted_class)
            or DISEASE_INFO.get(disease)
            or {
                "symptoms": [
                    "A possible disease pattern was detected.",
                    "Clinical symptoms need separate examination."
                ],
                "treatment": [
                    "Consult a qualified veterinarian.",
                    "Do not start medication based only on this prediction."
                ],
                "prevention": [
                    "Maintain hygiene and proper animal care.",
                    "Follow veterinary guidance."
                ]
            }
        )

        # CONFIDENCE WARNING

        if confidence < 50:
            confidence_note = (
                "Low-confidence prediction. "
                "Please upload a clearer image and seek veterinary advice."
            )
        elif confidence < 75:
            confidence_note = (
                "Moderate-confidence prediction. "
                "Veterinary confirmation is recommended."
            )
        else:
            confidence_note = (
                "Model prediction with high confidence. "
                "Veterinary confirmation is still required."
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

            "prevention": info["prevention"],

            "model_type": "dog_only",

            "confidence_note": confidence_note,

            "warning": (
                "This is an AI screening result, "
                "not a confirmed veterinary diagnosis."
            )

        })

    except Exception as e:

        print("Prediction Error:", str(e))

        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

    finally:

        if filepath and os.path.exists(filepath):

            try:
                os.remove(filepath)

            except OSError:
                pass


# ==========================================
# FILE SIZE ERROR
# ==========================================

@app.errorhandler(413)
def file_too_large(error):

    return jsonify({
        "success": False,
        "error": "Image is too large. Maximum size is 10 MB."
    }), 413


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
