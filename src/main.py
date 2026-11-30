
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from fastapi import (
    FastAPI,
    Request,
    UploadFile,
    File,
    HTTPException,
    Depends,
    Query,
    Path as PathParam
)
from sqlalchemy import text
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError

from src.schemas import (
    PredictionRequest,
    SinglePredictionResponse,
    BatchPredictionRequest,
    BatchPredictionResponse,
    ModelInfoResponse,
    HealthResponse,
    FilePredictionResponse,
    HistoryResponse,
    AnalysisSessionDetailResponse,
    StatisticsResponse
)

from src.services.anomaly_detector import AnomalyDetector

from src.services.log_parser import (
    parse_log_file,
    MAX_FILE_SIZE,
    ALLOWED_EXTENSIONS
)

from src.db.database import engine, get_db

from src.db.repository import (
    save_analysis,
    get_history,
    get_session_details,
    get_statistics,
    count_sessions
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.detector = AnomalyDetector()

    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))

    print("Подключение к PostgreSQL установлено.")
    print("Система анализа журналов запущена.")

    try:
        yield
    finally:
        engine.dispose()
        print("Система анализа журналов остановлена.")


app = FastAPI(
    title="Log Anomaly Detection API",
    description=(
        "Система интеллектуального анализа журналов "
        "событий программных систем для обнаружения аномалий"
    ),
    version="0.2.0",
    lifespan=lifespan
)

BASE_DIR = Path(__file__).resolve().parent

templates = Jinja2Templates(
    directory=str(BASE_DIR / "templates")
)

app.mount(
    "/static",
    StaticFiles(directory=str(BASE_DIR / "static")),
    name="static"
)


@app.get("/api", tags=["System"])
def root():
    return {
        "name": "Log Anomaly Detection System",
        "version": "0.2.0",
        "status": "running",
        "documentation": "/docs"
    }


@app.get(
    "/health",
    response_model=HealthResponse,
    tags=["System"]
)
def health(request: Request):
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="База данных недоступна."
        )

    return {
        "status": "ok",
        "model_loaded": hasattr(
            request.app.state,
            "detector"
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
    response_model=SinglePredictionResponse,
    tags=["Prediction"]
)
def predict(
    data: PredictionRequest,
    request: Request,
    db: Session = Depends(get_db)
):
    detector = request.app.state.detector
    result = detector.predict(data.message)

    try:
        session = save_analysis(
            db=db,
            source_type="single",
            results=[result]
        )
    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="Не удалось сохранить результаты анализа."
        )

    return {
        "session_id": session.id,
        **result
    }


@app.post(
    "/api/predict/batch",
    response_model=BatchPredictionResponse,
    tags=["Prediction"]
)
def predict_batch(
    data: BatchPredictionRequest,
    request: Request,
    db: Session = Depends(get_db)
):
    detector = request.app.state.detector
    results = detector.predict_batch(data.messages)

    try:
        session = save_analysis(
            db=db,
            source_type="batch",
            results=results
        )
    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="Не удалось сохранить результаты анализа."
        )

    return {
        "session_id": session.id,
        "total": session.total_count,
        "normal_count": session.normal_count,
        "anomaly_count": session.anomaly_count,
        "results": results
    }


@app.post(
    "/api/upload",
    response_model=FilePredictionResponse,
    tags=["Prediction"]
)
def upload_file(
    request: Request,
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    filename = file.filename or ""

    try:
        if len(filename) > 255:
            raise HTTPException(
                status_code=400,
                detail="Слишком длинное имя файла."
            )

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

        try:
            session = save_analysis(
                db=db,
                source_type="file",
                results=results,
                filename=filename
            )
        except SQLAlchemyError:
            raise HTTPException(
                status_code=503,
                detail="Не удалось сохранить результаты анализа."
            )

        return {
            "session_id": session.id,
            "filename": filename,
            "total": session.total_count,
            "normal_count": session.normal_count,
            "anomaly_count": session.anomaly_count,
            "results": results
        }

    finally:
        file.file.close()


@app.get(
    "/api/history",
    response_model=HistoryResponse,
    tags=["History"]
)
def history(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db)
):
    try:
        sessions = get_history(
            db=db,
            limit=limit,
            offset=offset
        )

        total_sessions = count_sessions(db)

        return {
            "total_sessions": total_sessions,
            "limit": limit,
            "offset": offset,
            "sessions": sessions
        }

    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="Не удалось получить историю анализа."
        )


@app.get(
    "/api/history/{session_id}",
    response_model=AnalysisSessionDetailResponse,
    tags=["History"]
)
def history_details(
    session_id: int = PathParam(gt=0),
    db: Session = Depends(get_db)
):
    try:
        session = get_session_details(
            db=db,
            session_id=session_id
        )

    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="Не удалось получить данные сеанса."
        )

    if session is None:
        raise HTTPException(
            status_code=404,
            detail="Сеанс анализа не найден."
        )

    return session


@app.get(
    "/api/statistics",
    response_model=StatisticsResponse,
    tags=["Statistics"]
)
def statistics(db: Session = Depends(get_db)):
    try:
        return get_statistics(db)

    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="Не удалось получить статистику."
        )

@app.get(
    "/",
    response_class=HTMLResponse,
    include_in_schema=False
)
def dashboard_page(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="dashboard.html",
        context={
            "active_page": "dashboard",
            "page_title": "Дашборд"
        }
    )


@app.get(
    "/analysis",
    response_class=HTMLResponse,
    include_in_schema=False
)
def analysis_page(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="analysis.html",
        context={
            "active_page": "analysis",
            "page_title": "Анализ журналов"
        }
    )


@app.get(
    "/history",
    response_class=HTMLResponse,
    include_in_schema=False
)
def history_page(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="history.html",
        context={
            "active_page": "history",
            "page_title": "История анализов"
        }
    )

@app.get(
    "/history/{session_id}",
    response_class=HTMLResponse,
    include_in_schema=False
)
def session_details_page(
    request: Request,
    session_id: int = PathParam(gt=0)
):
    return templates.TemplateResponse(
        request=request,
        name="session_details.html",
        context={
            "active_page": "history",
            "page_title": f"Сеанс №{session_id}",
            "session_id": session_id
        }
    )
