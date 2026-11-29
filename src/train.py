
from pathlib import Path

import pandas as pd
import joblib

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix
)


BASE_DIR = Path(__file__).resolve().parent.parent

DATA_FILE = BASE_DIR / "data" / "processed" / "bgl_processed.csv"
MODEL_FILE = BASE_DIR / "models" / "anomaly_model.joblib"

RANDOM_STATE = 42


def train_model():
    print("Загрузка данных...")

    df = pd.read_csv(DATA_FILE)

    df = df.dropna(subset=["message", "label"])
    df = df.sort_values("timestamp", kind="stable")

    split_index = int(len(df) * 0.8)

    train_df = df.iloc[:split_index]
    test_df = df.iloc[split_index:]

    X_train = train_df["message"]
    y_train = train_df["label"]

    X_test = test_df["message"]
    y_test = test_df["label"]

    print(f"Обучающая выборка: {len(X_train)}")
    print(f"Тестовая выборка: {len(X_test)}")

    print("\nРаспределение классов Train:")
    print(y_train.value_counts())

    print("\nРаспределение классов Test:")
    print(y_test.value_counts())

    if y_train.nunique() < 2:
        raise ValueError("В обучающей выборке отсутствует один из классов")

    model = Pipeline([
        ("tfidf", TfidfVectorizer(
            max_features=10000,
            ngram_range=(1, 2),
            sublinear_tf=True
        )),
        ("classifier", LogisticRegression(
            max_iter=1000,
            class_weight="balanced",
            random_state=RANDOM_STATE
        ))
    ])

    print("\nНачинаем обучение модели...")

    model.fit(X_train, y_train)

    print("Обучение завершено!")

    y_pred = model.predict(X_test)

    print("\nAccuracy:")
    print(accuracy_score(y_test, y_pred))

    print("\nClassification Report:")
    print(classification_report(
        y_test,
        y_pred,
        labels=[0, 1],
        target_names=["Normal", "Anomaly"],
        zero_division=0
    ))

    print("\nConfusion Matrix:")
    print(confusion_matrix(y_test, y_pred, labels=[0, 1]))

    MODEL_FILE.parent.mkdir(parents=True, exist_ok=True)

    joblib.dump(model, MODEL_FILE)

    print(f"\nМодель сохранена: {MODEL_FILE}")


if __name__ == "__main__":
    train_model()
