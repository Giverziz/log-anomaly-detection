
from pathlib import Path

import joblib


BASE_DIR = Path(__file__).resolve().parents[2]

MODEL_FILE = BASE_DIR / "models" / "anomaly_model.joblib"


class AnomalyDetector:

    def __init__(self, model_path: Path = MODEL_FILE):
        self.model_path = model_path

        if not self.model_path.is_file():
            raise FileNotFoundError(
                f"Файл модели не найден: {self.model_path}"
            )

        self.model = joblib.load(self.model_path)

        print("Модель успешно загружена.")

    def predict(self, message: str) -> dict:
        return self.predict_batch([message])[0]

    def predict_batch(self, messages: list[str]) -> list[dict]:

        if not messages:
            raise ValueError("Список сообщений пуст.")

        if any(not message.strip() for message in messages):
            raise ValueError("Сообщение не может быть пустым.")

        messages = [message.strip() for message in messages]

        predictions = self.model.predict(messages)

        probabilities = self.model.predict_proba(messages)

        anomaly_index = list(self.model.classes_).index(1)

        results = []

        for message, prediction, probability in zip(
            messages,
            predictions,
            probabilities
        ):
            results.append({
                "message": message,
                "prediction": int(prediction),
                "is_anomaly": bool(prediction == 1),
                "anomaly_probability": round(
                    float(probability[anomaly_index]), 4
                )
            })

        return results

    def get_model_info(self) -> dict:

        vectorizer = self.model.named_steps["tfidf"]

        classifier = self.model.named_steps["classifier"]

        return {
            "model_name": type(classifier).__name__,
            "vectorizer": type(vectorizer).__name__,
            "feature_count": len(
                vectorizer.get_feature_names_out()
            ),
            "classes": classifier.classes_.tolist(),
            "model_loaded": True
        }
