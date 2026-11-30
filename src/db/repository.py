
from typing import Optional

from sqlalchemy import select, func
from sqlalchemy.orm import Session, selectinload

from src.db.models import AnalysisSession, LogEntry


def save_analysis(
    db: Session,
    source_type: str,
    results: list[dict],
    filename: Optional[str] = None
) -> AnalysisSession:

    if not results:
        raise ValueError("Результаты анализа отсутствуют.")

    if source_type not in {"single", "batch", "file"}:
        raise ValueError("Некорректный тип анализа.")

    if filename is not None and len(filename) > 255:
        raise ValueError("Слишком длинное имя файла.")

    total_count = len(results)

    anomaly_count = sum(
        result["is_anomaly"]
        for result in results
    )

    normal_count = total_count - anomaly_count

    analysis_session = AnalysisSession(
        source_type=source_type,
        filename=filename,
        total_count=total_count,
        normal_count=normal_count,
        anomaly_count=anomaly_count
    )

    analysis_session.log_entries = [
        LogEntry(
            message=result["message"],
            prediction=result["prediction"],
            is_anomaly=result["is_anomaly"],
            anomaly_probability=result["anomaly_probability"]
        )
        for result in results
    ]

    try:
        db.add(analysis_session)
        db.commit()

    except Exception:
        db.rollback()
        raise

    return analysis_session


def get_history(
    db: Session,
    limit: int = 20,
    offset: int = 0
) -> list[AnalysisSession]:

    if not 1 <= limit <= 100:
        raise ValueError("Некорректное значение limit.")

    if offset < 0:
        raise ValueError("Некорректное значение offset.")

    statement = (
        select(AnalysisSession)
        .order_by(
            AnalysisSession.created_at.desc(),
            AnalysisSession.id.desc()
        )
        .limit(limit)
        .offset(offset)
    )

    return list(db.scalars(statement).all())


def get_session_details(
    db: Session,
    session_id: int
) -> Optional[AnalysisSession]:

    statement = (
        select(AnalysisSession)
        .options(
            selectinload(AnalysisSession.log_entries)
        )
        .where(AnalysisSession.id == session_id)
    )

    return db.scalars(statement).one_or_none()


def get_statistics(db: Session) -> dict:

    statement = select(
        func.count(AnalysisSession.id),
        func.coalesce(
            func.sum(AnalysisSession.total_count), 0
        ),
        func.coalesce(
            func.sum(AnalysisSession.normal_count), 0
        ),
        func.coalesce(
            func.sum(AnalysisSession.anomaly_count), 0
        )
    )

    result = db.execute(statement).one()

    total_sessions = int(result[0])
    total_messages = int(result[1])
    normal_count = int(result[2])
    anomaly_count = int(result[3])

    anomaly_rate = (
        anomaly_count / total_messages * 100
        if total_messages > 0
        else 0.0
    )

    return {
        "total_sessions": total_sessions,
        "total_messages": total_messages,
        "normal_count": normal_count,
        "anomaly_count": anomaly_count,
        "anomaly_rate": round(anomaly_rate, 2)
    }

def count_sessions(db: Session) -> int:
    statement = select(
        func.count(AnalysisSession.id)
    )

    return int(db.scalar(statement) or 0)