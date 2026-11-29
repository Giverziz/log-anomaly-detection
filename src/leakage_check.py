from pathlib import Path
import re

import joblib
import numpy as np
import pandas as pd

from sklearn.base import clone
from sklearn.dummy import DummyClassifier
from sklearn.metrics import (
    classification_report,
    confusion_matrix
)


BASE_DIR = Path(__file__).resolve().parent.parent

DATA_FILE = (
    BASE_DIR / "data/processed/bgl_processed.csv"
)

MODEL_FILE = (
    BASE_DIR / "models/anomaly_model.joblib"
)

RANDOM_STATE = 42


def normalize_message(message):
    message = message.lower()

    # Замена шестнадцатеричных значений
    message = re.sub(
        r"\b0x[0-9a-f]+\b",
        "<HEX>",
        message
    )

    # Замена путей файловой системы
    message = re.sub(
        r"/[^\s]+",
        "<PATH>",
        message
    )

    # Замена числовых значений
    message = re.sub(
        r"\d+",
        "<NUM>",
        message
    )

    # Удаление лишних пробелов
    message = re.sub(r"\s+", " ", message)

    return message.strip()


def print_metrics(title, y_true, y_pred):
    print(f"\n=== {title} ===")

    print(classification_report(
        y_true,
        y_pred,
        labels=[0, 1],
        target_names=["Normal", "Anomaly"],
        digits=4,
        zero_division=0
    ))

    print("Confusion Matrix:")

    print(confusion_matrix(
        y_true,
        y_pred,
        labels=[0, 1]
    ))


def check_leakage():
    df = pd.read_csv(DATA_FILE)

    df = df.dropna(
        subset=["message", "label"]
    )

    df = df.sort_values(
        "timestamp",
        kind="stable"
    )

    split_index = int(len(df) * 0.8)

    train_df = df.iloc[:split_index].copy()
    test_df = df.iloc[split_index:].copy()

    X_train = train_df["message"]
    y_train = train_df["label"]

    X_test = test_df["message"]
    y_test = test_df["label"]

    model = joblib.load(MODEL_FILE)

    test_df["prediction"] = model.predict(X_test)

    # 1. Базовый классификатор

    dummy = DummyClassifier(
        strategy="most_frequent"
    )

    dummy.fit(X_train, y_train)

    print_metrics(
        "DUMMY CLASSIFIER",
        y_test,
        dummy.predict(X_test)
    )

    # 2. Уникальные сообщения

    unique_test = test_df.drop_duplicates(
        subset=["message", "label"]
    )

    print("\nУникальных пар текст-метка:",
          len(unique_test))

    print_metrics(
        "UNIQUE MESSAGES",
        unique_test["label"],
        unique_test["prediction"]
    )

    # 3. Нормализация шаблонов

    train_df["template"] = (
        train_df["message"].apply(normalize_message)
    )

    test_df["template"] = (
        test_df["message"].apply(normalize_message)
    )

    train_templates = set(train_df["template"])

    test_df["seen_template"] = (
        test_df["template"].isin(train_templates)
    )

    unseen = test_df[~test_df["seen_template"]]

    print("\n=== TEMPLATE ANALYSIS ===")

    print("Уникальных шаблонов Train:",
          train_df["template"].nunique())

    print("Уникальных шаблонов Test:",
          test_df["template"].nunique())

    print("Записей со знакомыми шаблонами:",
          test_df["seen_template"].sum())

    print("Записей с незнакомыми шаблонами:",
          len(unseen))

    print("Аномалий с незнакомыми шаблонами:",
          (unseen["label"] == 1).sum())

    # 4. Оценка незнакомых шаблонов

    if not unseen.empty:
        print_metrics(
            "UNSEEN TEMPLATES",
            unseen["label"],
            unseen["prediction"]
        )

    # 5. Перемешивание обучающих меток

    rng = np.random.default_rng(RANDOM_STATE)

    shuffled_labels = rng.permutation(
        y_train.to_numpy()
    )

    shuffled_model = clone(model)

    shuffled_model.fit(
        X_train,
        shuffled_labels
    )

    shuffled_predictions = (
        shuffled_model.predict(X_test)
    )

    print_metrics(
        "SHUFFLED LABELS",
        y_test,
        shuffled_predictions
    )

    print("\nПроверка завершена.")


if __name__ == "__main__":
    check_leakage()