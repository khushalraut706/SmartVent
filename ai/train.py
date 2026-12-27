
import os
import json
import numpy as np
import tensorflow as tf

from tensorflow.keras.preprocessing.image import ImageDataGenerator
from tensorflow.keras.applications import MobileNetV2
from tensorflow.keras.applications.mobilenet_v2 import preprocess_input
from tensorflow.keras.layers import Dense, GlobalAveragePooling2D, Dropout
from tensorflow.keras.models import Model, load_model
from tensorflow.keras.optimizers import Adam
from tensorflow.keras.callbacks import (
    ModelCheckpoint,
    EarlyStopping,
    ReduceLROnPlateau
)

# ==========================================
# SMARTVENT UNIFIED TRAINING: 15 CLASSES
# Cow + Dog + Poultry
# ==========================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "dataset", "Unified")
MODEL_DIR = os.path.join(BASE_DIR, "model")

TRAIN_DIR = os.path.join(DATA_DIR, "train")
VALID_DIR = os.path.join(DATA_DIR, "valid")
TEST_DIR = os.path.join(DATA_DIR, "test")

MODEL_PATH = os.path.join(
    MODEL_DIR, "unified_animal_disease_model.keras"
)
CLASS_PATH = os.path.join(
    MODEL_DIR, "unified_class_names.json"
)

IMG_SIZE = (224, 224)
BATCH_SIZE = 16
HEAD_EPOCHS = 8
FINE_TUNE_EPOCHS = 12
SEED = 42

tf.keras.utils.set_random_seed(SEED)
os.makedirs(MODEL_DIR, exist_ok=True)

# ==========================================
# VERIFY DATASET FOLDERS
# ==========================================

for folder in [TRAIN_DIR, VALID_DIR, TEST_DIR]:
    if not os.path.isdir(folder):
        raise FileNotFoundError(f"Dataset folder missing: {folder}")

# MobileNetV2 preprocessing expects RGB pixels in 0-255 range.
train_datagen = ImageDataGenerator(
    preprocessing_function=preprocess_input,
    rotation_range=20,
    zoom_range=0.15,
    width_shift_range=0.10,
    height_shift_range=0.10,
    horizontal_flip=True,
    fill_mode="nearest"
)

eval_datagen = ImageDataGenerator(
    preprocessing_function=preprocess_input
)

train_gen = train_datagen.flow_from_directory(
    TRAIN_DIR,
    target_size=IMG_SIZE,
    batch_size=BATCH_SIZE,
    class_mode="categorical",
    shuffle=True,
    seed=SEED
)

valid_gen = eval_datagen.flow_from_directory(
    VALID_DIR,
    target_size=IMG_SIZE,
    batch_size=BATCH_SIZE,
    class_mode="categorical",
    shuffle=False
)

test_gen = eval_datagen.flow_from_directory(
    TEST_DIR,
    target_size=IMG_SIZE,
    batch_size=BATCH_SIZE,
    class_mode="categorical",
    shuffle=False
)

class_names = list(train_gen.class_indices.keys())

if len(class_names) != 15:
    raise ValueError(
        f"Expected 15 classes, found {len(class_names)}: {class_names}"
    )

if train_gen.class_indices != valid_gen.class_indices:
    raise ValueError("Train and validation class mappings do not match.")

if train_gen.class_indices != test_gen.class_indices:
    raise ValueError("Train and test class mappings do not match.")

print("\nCLASS MAPPING:")
for name, index in train_gen.class_indices.items():
    print(f"{index}: {name}")

with open(CLASS_PATH, "w", encoding="utf-8") as f:
    json.dump(class_names, f, indent=4)

# ==========================================
# CLASS WEIGHTS FOR IMBALANCED DATA
# ==========================================

counts = np.bincount(
    train_gen.classes,
    minlength=len(class_names)
).astype(np.float32)

class_weights = {}

for index, count in enumerate(counts):
    weight = np.sqrt(len(train_gen.classes) / (len(class_names) * count))
    class_weights[index] = float(min(weight, 4.0))

print("\nCLASS COUNTS:")
for index, name in enumerate(class_names):
    print(f"{name}: {int(counts[index])} images")

# ==========================================
# BUILD MOBILENETV2 MODEL
# ==========================================

base_model = MobileNetV2(
    weights="imagenet",
    include_top=False,
    input_shape=(224, 224, 3)
)

# First train only the new classification head.
base_model.trainable = False

x = base_model.output
x = GlobalAveragePooling2D()(x)
x = Dropout(0.35)(x)
x = Dense(256, activation="relu")(x)
x = Dropout(0.30)(x)

output = Dense(
    len(class_names),
    activation="softmax",
    name="disease_predictions"
)(x)

model = Model(
    inputs=base_model.input,
    outputs=output
)

model.compile(
    optimizer=Adam(learning_rate=0.001),
    loss="categorical_crossentropy",
    metrics=["accuracy"]
)

checkpoint = ModelCheckpoint(
    MODEL_PATH,
    monitor="val_accuracy",
    save_best_only=True,
    mode="max",
    verbose=1
)

early_stop = EarlyStopping(
    monitor="val_loss",
    patience=4,
    restore_best_weights=True,
    verbose=1
)

reduce_lr = ReduceLROnPlateau(
    monitor="val_loss",
    factor=0.3,
    patience=2,
    min_lr=1e-7,
    verbose=1
)

callbacks = [checkpoint, early_stop, reduce_lr]

# ==========================================
# PHASE 1: TRAIN CLASSIFICATION HEAD
# ==========================================

print("\n========== PHASE 1: CLASSIFICATION HEAD ==========")

model.fit(
    train_gen,
    validation_data=valid_gen,
    epochs=HEAD_EPOCHS,
    class_weight=class_weights,
    callbacks=callbacks
)

# Load best checkpoint before fine-tuning.
model = load_model(MODEL_PATH)

# ==========================================
# PHASE 2: FINE-TUNE LAST 30 LAYERS
# ==========================================

print("\n========== PHASE 2: FINE-TUNING ==========")

base_model = model.get_layer("mobilenetv2_1.00_224")
base_model.trainable = True

for layer in base_model.layers[:-30]:
    layer.trainable = False

# Keep Batch Normalization layers frozen for stability.
for layer in base_model.layers:
    if isinstance(layer, tf.keras.layers.BatchNormalization):
        layer.trainable = False

model.compile(
    optimizer=Adam(learning_rate=1e-5),
    loss="categorical_crossentropy",
    metrics=["accuracy"]
)

model.fit(
    train_gen,
    validation_data=valid_gen,
    epochs=FINE_TUNE_EPOCHS,
    class_weight=class_weights,
    callbacks=callbacks
)

# ==========================================
# FINAL MODEL: BEST VALIDATION CHECKPOINT
# ==========================================

model = load_model(MODEL_PATH)

print("\n========== INDEPENDENT TEST EVALUATION ==========")

test_gen.reset()
test_loss, test_accuracy = model.evaluate(test_gen, verbose=1)

probabilities = model.predict(test_gen, verbose=1)
predicted_classes = np.argmax(probabilities, axis=1)
true_classes = test_gen.classes

print(f"\nTest Loss: {test_loss:.4f}")
print(f"Test Accuracy: {test_accuracy * 100:.2f}%")

print("\nPER-CLASS TEST ACCURACY:")

for index, name in enumerate(class_names):
    mask = true_classes == index
    total = int(np.sum(mask))

    if total == 0:
        print(f"{name}: No test images")
        continue

    correct = int(np.sum(predicted_classes[mask] == index))
    accuracy = correct / total * 100

    print(
        f"{name}: {correct}/{total} correct "
        f"({accuracy:.2f}%)"
    )

print("\nUNIFIED MODEL SAVED:")
print(MODEL_PATH)
print("CLASS LABELS SAVED:")
print(CLASS_PATH)
print("\nTRAINING AND TEST EVALUATION COMPLETED.")
