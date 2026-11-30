
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Integer,
    String,
    Text,
    Boolean,
    Float,
    DateTime,
    ForeignKey,
    CheckConstraint,
    func
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.db.database import Base


class AnalysisSession(Base):
    __tablename__ = "analysis_sessions"

    __table_args__ = (
        CheckConstraint(
            "source_type IN ('single', 'batch', 'file')",
            name="check_source_type"
        ),
        CheckConstraint(
            "total_count > 0",
            name="check_total_count"
        ),
        CheckConstraint(
            "normal_count >= 0 AND anomaly_count >= 0",
            name="check_nonnegative_counts"
        ),
        CheckConstraint(
            "total_count = normal_count + anomaly_count",
            name="check_session_counts"
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True
    )

    source_type: Mapped[str] = mapped_column(
        String(20),
        nullable=False
    )

    filename: Mapped[Optional[str]] = mapped_column(
        String(255),
        nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True
    )

    total_count: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    normal_count: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    anomaly_count: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    log_entries: Mapped[list["LogEntry"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="LogEntry.id"
    )


class LogEntry(Base):
    __tablename__ = "log_entries"

    __table_args__ = (
        CheckConstraint(
            "prediction IN (0, 1)",
            name="check_prediction"
        ),
        CheckConstraint(
            "anomaly_probability BETWEEN 0 AND 1",
            name="check_anomaly_probability"
        ),
        CheckConstraint(
            "is_anomaly = (prediction = 1)",
            name="check_anomaly_consistency"
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True
    )

    session_id: Mapped[int] = mapped_column(
        ForeignKey(
            "analysis_sessions.id",
            ondelete="CASCADE"
        ),
        nullable=False,
        index=True
    )

    message: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    prediction: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    is_anomaly: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False
    )

    anomaly_probability: Mapped[float] = mapped_column(
        Float,
        nullable=False
    )

    session: Mapped["AnalysisSession"] = relationship(
        back_populates="log_entries"
    )
