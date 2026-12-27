
import tensorflow as tf
import numpy as np

from tensorflow.keras.preprocessing import image
from tensorflow.keras.applications.mobilenet_v2 import preprocess_input

import os
import sys
import json

# ==========================================
# PATHS
# ==========================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.join(BASE_DIR, "model")

UNIFIED_MODEL_PATH = os.path.join(
    MODEL_DIR,
    "unified_animal_disease_model.keras"
)

CLASS_PATH = os.path.join(
    MODEL_DIR,
    "unified_class_indices.json"
)

DOG_MODEL_PATH = os.path.join(
    MODEL_DIR,
    "dog_disease_model.keras"
)

# ==========================================
# DOG CLASSES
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
# LOAD MODEL
# ==========================================

if (
    os.path.exists(UNIFIED_MODEL_PATH)
    and os.path.exists(CLASS_PATH)
):

    print("Loading Unified Animal Model...")

    model = tf.keras.models.load_model(
        UNIFIED_MODEL_PATH,
        compile=False
    )

    with open(CLASS_PATH, "r") as f:
        class_indices = json.load(f)

    class_names = [
        name
        for name, index in sorted(
            class_indices.items(),
            key=lambda item: item[1]
        )
    ]

    model_type = "unified"

elif os.path.exists(DOG_MODEL_PATH):

    print("Loading Existing Dog Model...")

    model = tf.keras.models.load_model(
        DOG_MODEL_PATH,
        compile=False
    )

    class_names = DOG_CLASSES
    model_type = "dog"

else:
    raise FileNotFoundError("No trained model found.")

print("Model Loaded Successfully")
print("Model Type:", model_type)
print("Classes:", class_names)

# ==========================================
# IMAGE ARGUMENT
# ==========================================

if len(sys.argv) != 2:
    print("\nUsage:")
    print("python predict.py image.jpg")
    sys.exit(1)

img_path = sys.argv[1]

if not os.path.isabs(img_path):
    img_path = os.path.abspath(img_path)

if not os.path.exists(img_path):
    print("Image not found:", img_path)
    sys.exit(1)

# ==========================================
# IMAGE PREPROCESSING
# ==========================================

img = image.load_img(
    img_path,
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

# ==========================================
# PREDICTION
# ==========================================

prediction = model.predict(
    img_array,
    verbose=0
)[0]

if len(prediction) != len(class_names):
    raise ValueError(
        "Model output classes do not match class mapping."
    )

predicted_index = int(np.argmax(prediction))

confidence = float(
    prediction[predicted_index] * 100
)

predicted_class = class_names[predicted_index]

# ==========================================
# ANIMAL AND DISEASE
# ==========================================

if model_type == "unified" and "__" in predicted_class:

    animal, disease = predicted_class.split("__", 1)

else:

    animal = "dog"
    disease = predicted_class

# ==========================================
# DISPLAY SCORES
# ==========================================

print("\n===================================")
print("SMARTVENT AI - PREDICTION SCORES")
print("===================================")

for i, cls in enumerate(class_names):
    print(
        f"{cls:35} : {prediction[i] * 100:.2f}%"
    )

print("\n===================================")
print("FINAL RESULT")
print("===================================")

print("Animal     :", animal)
print("Disease    :", disease)
print("Confidence :", f"{confidence:.2f}%")
print("Model      :", model_type)

if confidence < 70:
    print("\nWARNING: Low confidence prediction.")
    print("Please verify with a qualified veterinarian.")

print("===================================\n")
