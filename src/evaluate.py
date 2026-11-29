
from pathlib import Path

import pandas as pd
import joblib

from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    accuracy_score
)


BASE_DIR = Path(__file__).resolve().parent.parent

DATA_FILE = BASE_DIR / "data/processed/bgl_processed.csv"
MODEL_FILE = BASE_DIR / "models/anomaly_model.joblib"
REPORT_DIR = BASE_DIR / "reports"


def evaluate_model():
    df = pd.read_csv(DATA_FILE)

    df = df.dropna(subset=["message", "label"])
    df = df.sort_values("timestamp", kind="stable")

    split_index = int(len(df) * 0.8)

    train_df = df.iloc[:split_index]
    test_df = df.iloc[split_index:].copy()

    model = joblib.load(MODEL_FILE)

    train_messages = set(train_df["message"])

    test_df["prediction"] = model.predict(test_df["message"])

    test_df["seen_before"] = test_df["message"].isin(
        train_messages
    )

    unseen_df = test_df[~test_df["seen_before"]]

    errors = test_df[
        test_df["label"] != test_df["prediction"]
    ]

    print("=== АНАЛИЗ ДАННЫХ ===")

    print(f"Уникальных сообщений Train: "
          f"{train_df['message'].nunique()}")

    print(f"Уникальных сообщений Test: "
          f"{test_df['message'].nunique()}")

    print(f"Знакомых сообщений: "
          f"{test_df['seen_before'].sum()}")

    print(f"Новых сообщений: {len(unseen_df)}")

    print("\n=== ОБЩАЯ ОЦЕНКА ===")

    report = classification_report(
        test_df["label"],
        test_df["prediction"],
        labels=[0, 1],
        target_names=["Normal", "Anomaly"],
        digits=4,
        zero_division=0
    )

    print(report)

    print("Confusion Matrix:")
    print(confusion_matrix(
        test_df["label"],
        test_df["prediction"],
        labels=[0, 1]
    ))

    print("\n=== ОЦЕНКА НОВЫХ СООБЩЕНИЙ ===")

    if not unseen_df.empty:
        print(classification_report(
            unseen_df["label"],
            unseen_df["prediction"],
            labels=[0, 1],
            target_names=["Normal", "Anomaly"],
            digits=4,
            zero_division=0
        ))

    print("\n=== ОШИБКИ МОДЕЛИ ===")

    print(f"Количество ошибок: {len(errors)}")

    print(errors[
        ["message", "label", "prediction"]
    ].to_string(index=False))

    REPORT_DIR.mkdir(parents=True, exist_ok=True)

    errors.to_csv(
        REPORT_DIR / "prediction_errors.csv",
        index=False
    )

    with (REPORT_DIR / "metrics.txt").open(
        "w", encoding="utf-8"
    ) as file:
        file.write(report)

        file.write(
            f"\nAccuracy: "
            f"{accuracy_score(test_df['label'], test_df['prediction']):.4f}"
        )

        file.write(f"\nTotal errors: {len(errors)}")
        file.write(f"\nUnseen messages: {len(unseen_df)}")

    print("\nОтчёты сохранены в папку reports/")


if __name__ == "__main__":
    evaluate_model()
