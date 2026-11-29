
from pathlib import Path
import random

import pandas as pd


BASE_DIR = Path(__file__).resolve().parent.parent

INPUT_FILE = BASE_DIR / "data" / "raw" / "BGL.log"
OUTPUT_FILE = BASE_DIR / "data" / "processed" / "bgl_processed.csv"

MAX_LINES = 50_000
RANDOM_STATE = 42


def parse_log_line(line):
    parts = line.strip().split(maxsplit=9)

    if len(parts) != 10:
        return None

    label = 0 if parts[0] == "-" else 1

    return {
        "timestamp": int(parts[1]),
        "level": parts[8],
        "message": parts[9],
        "label": label
    }


def preprocess_logs():
    records = []
    rng = random.Random(RANDOM_STATE)
    valid_count = 0

    print("Начинаем обработку логов...")

    with INPUT_FILE.open("r", encoding="utf-8", errors="replace") as file:
        for line in file:
            record = parse_log_line(line)

            if record is None:
                continue

            valid_count += 1

            if len(records) < MAX_LINES:
                records.append(record)
            else:
                index = rng.randrange(valid_count)

                if index < MAX_LINES:
                    records[index] = record

    df = pd.DataFrame(records)

    df = df.sort_values("timestamp").reset_index(drop=True)

    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)

    df.to_csv(OUTPUT_FILE, index=False)

    print("\nОбработка завершена!")
    print(f"Всего корректных записей: {valid_count}")
    print(f"Записей в выборке: {len(df)}")

    print("\nРаспределение классов:")
    print(df["label"].value_counts())

    print("\nПервые 5 записей:")
    print(df.head())

    print(f"\nФайл сохранён: {OUTPUT_FILE}")


if __name__ == "__main__":
    preprocess_logs()
