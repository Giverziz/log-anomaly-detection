const singleForm = document.getElementById("single-form");
const batchForm = document.getElementById("batch-form");

const singleMessage = document.getElementById("single-message");
const batchMessages = document.getElementById("batch-messages");

const singleCounter = document.getElementById("single-counter");
const batchCounter = document.getElementById("batch-counter");

const errorBlock = document.getElementById("analysis-error");
const loadingBlock = document.getElementById("analysis-loading");
const resultsBlock = document.getElementById("analysis-results");
const resultSession = document.getElementById("result-session");
const resultFilename = document.getElementById("result-filename");

const resultTotal = document.getElementById("result-total");
const resultNormal = document.getElementById("result-normal");
const resultAnomaly = document.getElementById("result-anomaly");

const resultAnomalyRate = document.getElementById("result-anomaly-rate");
const resultNormalBar = document.getElementById("result-normal-bar");
const resultAnomalyBar = document.getElementById("result-anomaly-bar");

const resultFilter = document.getElementById("result-filter");
const resultTableBody = document.getElementById("result-table-body");
const resultEmpty = document.getElementById("result-empty");
const resultVisibleCount = document.getElementById("result-visible-count");
const resultHistoryLink = document.getElementById("result-history-link");

let currentResults = [];

let isAnalyzing = false;


/* Подготовка сообщений */

function getBatchMessages() {
    return batchMessages.value
        .split(/\r?\n/)
        .map(message => message.trim())
        .filter(message => message.length > 0);
}


/* Счётчики */

function updateSingleCounter() {
    singleCounter.textContent =
        `${singleMessage.value.length} / 10000`;
}

function updateBatchCounter() {
    batchCounter.textContent =
        `Сообщений: ${getBatchMessages().length}`;
}

singleMessage.addEventListener("input", updateSingleCounter);
batchMessages.addEventListener("input", updateBatchCounter);


/* Управление состоянием интерфейса */

function showError(message) {
    resultsBlock.classList.add("d-none");

    errorBlock.textContent = message;
    errorBlock.classList.remove("d-none");
}

function clearError() {
    errorBlock.textContent = "";
    errorBlock.classList.add("d-none");
}

function setLoading(loading) {
    isAnalyzing = loading;

    loadingBlock.classList.toggle("d-none", !loading);

    document.querySelectorAll(
        "#single-form button, #batch-form button, #file-form button, #log-file"
    ).forEach(button => {
        button.disabled = loading;
    });
}


/* Отправка запроса к REST API */

async function sendAnalysisRequest(endpoint, payload) {
    if (isAnalyzing) {
        return;
    }

    clearError();
    resultsBlock.classList.add("d-none");
    setLoading(true);

    try {
        const response = await fetch(endpoint, {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            const message = typeof data.detail === "string" ?
                data.detail :
                `Ошибка запроса: HTTP ${response.status}`;

            throw new Error(message);
        }

        renderResults(data);

    } catch (error) {
        showError(error.message || "Не удалось выполнить анализ.");

    } finally {
        setLoading(false);
    }
}


/* Отображение результатов анализа */

function renderResults(data) {

    // Приведение ответов API к единому формату
    currentResults = Array.isArray(data.results) ?
        data.results : [data];

    const total = currentResults.length;

    const anomalyCount = currentResults.filter(
        result => result.is_anomaly
    ).length;

    const normalCount = total - anomalyCount;

    const anomalyRate = total > 0 ?
        anomalyCount / total * 100 :
        0;

    const normalRate = total > 0 ?
        normalCount / total * 100 :
        0;

    // Сводные показатели
    resultTotal.textContent = total;
    resultNormal.textContent = normalCount;
    resultAnomaly.textContent = anomalyCount;

    resultSession.textContent =
        `Сеанс №${data.session_id}`;

    resultAnomalyRate.textContent =
        `${anomalyRate.toFixed(2)}% аномальных`;

    // Распределение событий
    resultNormalBar.style.width = `${normalRate}%`;
    resultAnomalyBar.style.width = `${anomalyRate}%`;

    // Информация о загруженном файле
    if (data.filename) {
        resultFilename.textContent =
            `Файл: ${data.filename}`;

        resultFilename.classList.remove("d-none");
    } else {
        resultFilename.textContent = "";
        resultFilename.classList.add("d-none");
    }

    // Ссылка на сохранённый сеанс
    resultHistoryLink.href =
        `/history/${data.session_id}`;

    // Сброс фильтра
    resultFilter.value = "all";

    renderResultTable();

    resultsBlock.classList.remove("d-none");
}


/* Формирование таблицы результатов */

function renderResultTable() {

    const filter = resultFilter.value;

    const filteredResults = currentResults
        .map((result, index) => ({
            ...result,
            rowNumber: index + 1
        }))
        .filter(result => {

            if (filter === "normal") {
                return !result.is_anomaly;
            }

            if (filter === "anomaly") {
                return result.is_anomaly;
            }

            return true;
        });

    resultTableBody.replaceChildren();

    filteredResults.forEach(result => {

        const row = document.createElement("tr");

        // Номер сообщения
        const numberCell = document.createElement("td");
        numberCell.textContent = result.rowNumber;

        // Текст сообщения
        const messageCell = document.createElement("td");

        messageCell.className = "result-message";
        messageCell.textContent = result.message;

        // Класс сообщения
        const classCell = document.createElement("td");
        const classBadge = document.createElement("span");

        classBadge.className = result.is_anomaly ?
            "classification-badge classification-anomaly" :
            "classification-badge classification-normal";

        classBadge.textContent = result.is_anomaly ?
            "Аномалия" :
            "Норма";

        classCell.appendChild(classBadge);

        // Оценка аномальности
        const probabilityCell = document.createElement("td");

        const probability = Math.max(
            0,
            Math.min(100, result.anomaly_probability * 100)
        );

        const probabilityText = document.createElement("div");

        probabilityText.className = "small fw-semibold mb-1";
        probabilityText.textContent = `${probability.toFixed(2)}%`;

        const progress = document.createElement("div");
        progress.className = "progress probability-progress";

        const progressBar = document.createElement("div");

        progressBar.className = result.is_anomaly ?
            "progress-bar bg-danger" :
            "progress-bar bg-success";

        progressBar.style.width = `${probability}%`;

        progress.appendChild(progressBar);

        probabilityCell.append(
            probabilityText,
            progress
        );

        row.append(
            numberCell,
            messageCell,
            classCell,
            probabilityCell
        );

        resultTableBody.appendChild(row);
    });

    resultEmpty.classList.toggle(
        "d-none",
        filteredResults.length !== 0
    );

    resultVisibleCount.textContent =
        `Показано сообщений: ${filteredResults.length} из ${currentResults.length}`;
}


/* Фильтрация результатов */

resultFilter.addEventListener("change", renderResultTable);


/* Одиночный анализ */

singleForm.addEventListener("submit", async event => {
    event.preventDefault();

    clearError();

    const message = singleMessage.value.trim();

    if (!message) {
        showError("Введите сообщение для анализа.");
        return;
    }

    if (message.length > 10000) {
        showError("Сообщение превышает 10000 символов.");
        return;
    }

    await sendAnalysisRequest("/api/predict", {
        message: message
    });
});


/* Пакетный анализ */

batchForm.addEventListener("submit", async event => {
    event.preventDefault();

    clearError();

    const messages = getBatchMessages();

    if (messages.length === 0) {
        showError("Введите хотя бы одно сообщение.");
        return;
    }

    if (messages.length > 1000) {
        showError("Допускается не более 1000 сообщений.");
        return;
    }

    if (messages.some(message => message.length > 10000)) {
        showError("Одно из сообщений превышает 10000 символов.");
        return;
    }

    await sendAnalysisRequest("/api/predict/batch", {
        messages: messages
    });
});


/* Очистка форм */

singleForm.addEventListener("reset", () => {
    setTimeout(updateSingleCounter, 0);

    clearError();
    resultsBlock.classList.add("d-none");
});

batchForm.addEventListener("reset", () => {
    setTimeout(updateBatchCounter, 0);

    clearError();
    resultsBlock.classList.add("d-none");
});

updateSingleCounter();
updateBatchCounter();


/* Файловый анализ */

const fileForm = document.getElementById("file-form");
const fileInput = document.getElementById("log-file");

const fileInfo = document.getElementById("file-info");
const fileName = document.getElementById("file-name");
const fileSize = document.getElementById("file-size");

const MAX_FILE_SIZE = 5 * 1024 * 1024;


function formatFileSize(bytes) {
    if (bytes < 1024) {
        return `${bytes} Б`;
    }

    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(2)} КиБ`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} МиБ`;
}


function validateFile(file) {
    if (!file) {
        return "Выберите файл для анализа.";
    }

    if (!/\.(log|txt)$/i.test(file.name)) {
        return "Разрешены только файлы .log и .txt.";
    }

    if (file.size === 0) {
        return "Выбранный файл пуст.";
    }

    if (file.size > MAX_FILE_SIZE) {
        return "Размер файла превышает 5 МиБ.";
    }

    return null;
}


fileInput.addEventListener("change", () => {
    clearError();

    resultsBlock.classList.add("d-none");
    fileInfo.classList.add("d-none");

    const file = fileInput.files[0];

    if (!file) {
        return;
    }

    const validationError = validateFile(file);

    if (validationError) {
        showError(validationError);
        fileInput.value = "";
        return;
    }

    fileName.textContent = file.name;
    fileSize.textContent = formatFileSize(file.size);

    fileInfo.classList.remove("d-none");
});


fileForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (isAnalyzing) {
        return;
    }

    clearError();

    const file = fileInput.files[0];
    const validationError = validateFile(file);

    if (validationError) {
        showError(validationError);
        return;
    }

    const formData = new FormData();

    formData.append("file", file);

    resultsBlock.classList.add("d-none");
    setLoading(true);

    try {
        const response = await fetch("/api/upload", {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            const message = typeof data.detail === "string" ?
                data.detail :
                `Ошибка запроса: HTTP ${response.status}`;

            throw new Error(message);
        }

        renderResults(data);

    } catch (error) {
        showError(
            error.message || "Не удалось выполнить анализ файла."
        );

    } finally {
        setLoading(false);
    }
});


fileForm.addEventListener("reset", () => {
    fileInfo.classList.add("d-none");
    resultsBlock.classList.add("d-none");

    fileName.textContent = "";
    fileSize.textContent = "";

    clearError();
});