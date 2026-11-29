from pathlib import Path

import joblib
import pandas as pd


BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_FILE = BASE_DIR / "models" / "anomaly_model.joblib"
REPORT_DIR = BASE_DIR / "reports"

TOP_N = 30


def interpret_model():
    model = joblib.load(MODEL_FILE)

    vectorizer = model.named_steps["tfidf"]
    classifier = model.named_steps["classifier"]

    feature_names = vectorizer.get_feature_names_out()
    coefficients = classifier.coef_[0]

    df = pd.DataFrame({
        "feature": feature_names,
        "coefficient": coefficients
    })

    df = df.sort_values(
        "coefficient",
        ascending=False
    ).reset_index(drop=True)

    print("=== ИНФОРМАЦИЯ О МОДЕЛИ ===")
    print(f"Количество признаков: {len(feature_names)}")
    print(f"Классы: {classifier.classes_}")
    print(f"Свободный коэффициент: {classifier.intercept_[0]:.4f}")

    print("\n=== ТОП-30 ПРИЗНАКОВ АНОМАЛИЙ ===")
    print(df.head(TOP_N).to_string(index=False))

    print("\n=== ТОП-30 ПРИЗНАКОВ НОРМЫ ===")
    print(
        df.tail(TOP_N)
        .sort_values("coefficient")
        .to_string(index=False)
    )

    REPORT_DIR.mkdir(parents=True, exist_ok=True)

    output_file = REPORT_DIR / "feature_weights.csv"

    df.to_csv(output_file, index=False)

    print(f"\nОтчёт сохранён: {output_file}")


if __name__ == "__main__":
    interpret_model()