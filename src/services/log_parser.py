
import re


MAX_FILE_SIZE = 5 * 1024 * 1024
MAX_MESSAGES = 1000
MAX_MESSAGE_LENGTH = 10000

ALLOWED_EXTENSIONS = {".log", ".txt"}


BGL_DATE_PATTERN = re.compile(
    r"^\d{4}\.\d{2}\.\d{2}$"
)

BGL_DATETIME_PATTERN = re.compile(
    r"^\d{4}-\d{2}-\d{2}-\d{2}\.\d{2}\.\d{2}\.\d+$"
)


def extract_message(line: str) -> str:

    line = line.strip()

    parts = line.split(maxsplit=9)

    if (
        len(parts) == 10
        and parts[1].isdigit()
        and BGL_DATE_PATTERN.fullmatch(parts[2])
        and BGL_DATETIME_PATTERN.fullmatch(parts[4])
        and parts[6] == "RAS"
    ):
        return parts[9].strip()

    return line


def parse_log_file(content: bytes) -> list[str]:

    if len(content) > MAX_FILE_SIZE:
        raise ValueError(
            "Размер файла превышает 5 МБ."
        )

    try:
        text = content.decode("utf-8-sig")

    except UnicodeDecodeError as error:
        raise ValueError(
            "Файл должен иметь кодировку UTF-8."
        ) from error

    messages = []

    for line in text.splitlines():

        if not line.strip():
            continue

        message = extract_message(line)

        if not message:
            continue

        if len(message) > MAX_MESSAGE_LENGTH:
            raise ValueError(
                "Длина сообщения превышает 10000 символов."
            )

        messages.append(message)

        if len(messages) > MAX_MESSAGES:
            raise ValueError(
                "Файл содержит более 1000 сообщений."
            )

    if not messages:
        raise ValueError(
            "Файл не содержит сообщений для анализа."
        )

    return messages
