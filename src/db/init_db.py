
from src.db.database import Base, engine
from src.db.models import AnalysisSession, LogEntry


def init_db():
    Base.metadata.create_all(bind=engine)
    print("Таблицы базы данных успешно инициализированы.")


if __name__ == "__main__":
    init_db()
