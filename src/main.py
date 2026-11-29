
from contextlib import asynccontextmanager

from pathlib import Path

from fastapi import (
    FastAPI,
    Request,
    UploadFile,
    File,
    HTTPException
)

from src.schemas import (
    PredictionRequest,
    PredictionResponse,
    BatchPredictionRequest,
    BatchPredictionResponse,
    ModelInfoResponse,
    HealthResponse,
    FilePredictionResponse
)

from src.services.anomaly_detector import AnomalyDetector

from src.services.log_parser import (
    parse_log_file,
    MAX_FILE_SIZE,
    ALLOWED_EXTENSIONS
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.detector = AnomalyDetector()

    print("Система анализа журналов запущена.")

    yield

    print("Система анализа журналов остановлена.")


app = FastAPI(
    title="Log Anomaly Detection API",
    description=(
        "Система интеллектуального анализа журналов "
        "событий программных систем для обнаружения аномалий"
    ),
    version="0.1.0",
    lifespan=lifespan
)


@app.get("/", tags=["System"])
def root():
    return {
        "name": "Log Anomaly Detection System",
        "version": "0.1.0",
        "status": "running",
        "documentation": "/docs"
    }


@app.get(
    "/health",
    response_model=HealthResponse,
    tags=["System"]
)
def health(request: Request):
    return {
        "status": "ok",
        "model_loaded": hasattr(
            request.app.state, "detector"
        )
    }


@app.get(
    "/api/model/info",
    response_model=ModelInfoResponse,
    tags=["Model"]
)
def model_info(request: Request):
    detector = request.app.state.detector

    return detector.get_model_info()


@app.post(
    "/api/predict",
    response_model=PredictionResponse,
    tags=["Prediction"]
)
def predict(
    data: PredictionRequest,
    request: Request
):
    detector = request.app.state.detector

    return detector.predict(data.message)


@app.post(
    "/api/predict/batch",
    response_model=BatchPredictionResponse,
    tags=["Prediction"]
)
def predict_batch(
    data: BatchPredictionRequest,
    request: Request
):
    detector = request.app.state.detector

    results = detector.predict_batch(data.messages)

    anomaly_count = sum(
        result["is_anomaly"]
        for result in results
    )

    return {
        "total": len(results),
        "normal_count": len(results) - anomaly_count,
        "anomaly_count": anomaly_count,
        "results": results
    }



@app.post(
    "/api/upload",
    response_model=FilePredictionResponse,
    tags=["Prediction"]
)
def upload_file(
    request: Request,
    file: UploadFile = File(...)
):
    filename = file.filename or ""

    try:
        extension = Path(filename).suffix.lower()

        if extension not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail="Разрешены только файлы .log и .txt."
            )

        content = file.file.read(MAX_FILE_SIZE + 1)

        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Размер файла превышает 5 МБ."
            )

        try:
            messages = parse_log_file(content)

        except ValueError as error:
            raise HTTPException(
                status_code=400,
                detail=str(error)
            ) from error

        detector = request.app.state.detector

        results = detector.predict_batch(messages)

        anomaly_count = sum(
            result["is_anomaly"]
            for result in results
        )

        return {
            "filename": filename,
            "total": len(results),
            "normal_count": len(results) - anomaly_count,
            "anomaly_count": anomaly_count,
            "results": results
        }

    finally:
        file.file.close()
