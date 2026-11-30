from datetime import datetime

from typing import Literal, Annotated

from pydantic import (
    BaseModel,
    Field,
    StringConstraints
)


LogMessage = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=10000
    )
]


class PredictionRequest(BaseModel):
    message: LogMessage = Field(
        description="Текст сообщения системного журнала"
    )


class PredictionResponse(BaseModel):
    message: str

    prediction: Literal[0, 1]

    is_anomaly: bool

    anomaly_probability: float = Field(
        ge=0.0,
        le=1.0,
        description="Некалиброванная оценка аномального класса"
    )


class BatchPredictionRequest(BaseModel):
    messages: list[LogMessage] = Field(
        min_length=1,
        max_length=1000,
        description="Список сообщений для анализа"
    )


class BatchPredictionResponse(BaseModel):
    session_id: int = Field(gt=0)
    total: int = Field(ge=0)
    normal_count: int = Field(ge=0)
    anomaly_count: int = Field(ge=0)
    results: list[PredictionResponse]


class ModelInfoResponse(BaseModel):
    model_name: str

    vectorizer: str

    feature_count: int = Field(gt=0)

    classes: list[int]

    model_loaded: bool


class HealthResponse(BaseModel):
    status: str

    model_loaded: bool

class FilePredictionResponse(BatchPredictionResponse):
    filename: str

class SinglePredictionResponse(PredictionResponse):
    session_id: int = Field(gt=0)


class AnalysisSessionResponse(BaseModel):
    id: int
    source_type: Literal["single", "batch", "file"]
    filename: str | None
    created_at: datetime
    total_count: int = Field(ge=0)
    normal_count: int = Field(ge=0)
    anomaly_count: int = Field(ge=0)

    model_config = {"from_attributes": True}


class LogEntryResponse(PredictionResponse):
    id: int

    model_config = {"from_attributes": True}


class AnalysisSessionDetailResponse(AnalysisSessionResponse):
    log_entries: list[LogEntryResponse]


class HistoryResponse(BaseModel):
    total_sessions: int = Field(ge=0)
    limit: int
    offset: int
    sessions: list[AnalysisSessionResponse]


class StatisticsResponse(BaseModel):
    total_sessions: int = Field(ge=0)
    total_messages: int = Field(ge=0)
    normal_count: int = Field(ge=0)
    anomaly_count: int = Field(ge=0)
    anomaly_rate: float = Field(ge=0, le=100)
