document.addEventListener("DOMContentLoaded", () => {

    // Элементы страницы

    const root = document.getElementById("session-details");

    const sessionId = Number(root.dataset.sessionId);

    const refreshButton = document.getElementById(
        "session-refresh"
    );

    const loadingElement = document.getElementById(
        "session-loading"
    );

    const errorElement = document.getElementById(
        "session-error"
    );

    const contentElement = document.getElementById(
        "session-content"
    );

    const resultsBody = document.getElementById(
        "session-results-body"
    );

    const emptyElement = document.getElementById(
        "session-results-empty"
    );

    const searchInput = document.getElementById(
        "session-search"
    );

    const filterSelect = document.getElementById(
        "session-filter"
    );

    const resetButton = document.getElementById(
        "session-reset-filters"
    );


    // Форматирование данных

    const numberFormatter = new Intl.NumberFormat("ru-RU");

    const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
        dateStyle: "short",
        timeStyle: "medium"
    });


    // Состояние страницы

    let logEntries = [];

    let isLoading = false;


    // Вспомогательные функции

    function setText(id, value) {

        document.getElementById(id).textContent = value;

    }


    function formatNumber(value) {

        return numberFormatter.format(value);

    }


    function formatPercent(value) {

        return `${Number(value).toFixed(2)}%`;

    }


    function formatDate(value) {

        return dateFormatter.format(new Date(value));

    }


    function getSourceName(sourceType) {

        const sourceNames = {
            single: "Сообщение",
            batch: "Пакет сообщений",
            file: "Файл журнала"
        };

        return sourceNames[sourceType] || "Неизвестно";

    }


    // Получение данных из REST API

    async function fetchSession() {

        const response = await fetch(
            `/api/history/${sessionId}`, {
                cache: "no-store"
            }
        );

        if (response.status === 404) {

            throw new Error(
                "Сеанс анализа не найден."
            );

        }

        if (!response.ok) {

            throw new Error(
                `Ошибка получения данных: HTTP ${response.status}`
            );

        }

        return await response.json();

    }


    // Отображение статистических карточек

    function renderStatistics(data) {

        const anomalyRate = data.total_count > 0 ?
            data.anomaly_count / data.total_count * 100 :
            0;

        setText(
            "session-total-count",
            formatNumber(data.total_count)
        );

        setText(
            "session-normal-count",
            formatNumber(data.normal_count)
        );

        setText(
            "session-anomaly-count",
            formatNumber(data.anomaly_count)
        );

        setText(
            "session-anomaly-rate",
            formatPercent(anomalyRate)
        );

    }


    // Отображение информации о сеансе

    function renderSessionInfo(data) {

        setText(
            "session-id",
            `#${data.id}`
        );

        setText(
            "session-created-at",
            formatDate(data.created_at)
        );

        setText(
            "session-source-type",
            getSourceName(data.source_type)
        );

        setText(
            "session-filename",
            data.filename || "—"
        );

    }


    // Отображение распределения событий

    function renderDistribution(data) {

        const normalPercent = data.total_count > 0 ?
            data.normal_count / data.total_count * 100 :
            0;

        const anomalyPercent = data.total_count > 0 ?
            data.anomaly_count / data.total_count * 100 :
            0;

        const normalBar = document.getElementById(
            "session-normal-bar"
        );

        const anomalyBar = document.getElementById(
            "session-anomaly-bar"
        );

        normalBar.style.width = `${normalPercent}%`;

        anomalyBar.style.width = `${anomalyPercent}%`;

        setText(
            "session-normal-percent",
            formatPercent(normalPercent)
        );

        setText(
            "session-anomaly-percent",
            formatPercent(anomalyPercent)
        );

    }


    // Создание обозначения класса сообщения

    function createResultBadge(isAnomaly) {

        const badge = document.createElement("span");

        badge.className = isAnomaly ?
            "session-result-badge session-result-anomaly" :
            "session-result-badge session-result-normal";

        const icon = document.createElement("i");

        icon.className = isAnomaly ?
            "bi bi-exclamation-triangle" :
            "bi bi-check-circle";

        icon.setAttribute("aria-hidden", "true");

        const label = document.createElement("span");

        label.textContent = isAnomaly ?
            "Аномалия" :
            "Норма";

        badge.appendChild(icon);

        badge.appendChild(label);

        return badge;

    }


    // Создание индикатора оценки аномалии

    function createScore(entry) {

        const probability = Number(
            entry.anomaly_probability
        );

        const percent = Math.max(
            0,
            Math.min(100, probability * 100)
        );

        const container = document.createElement("div");

        container.className = "session-score";

        const value = document.createElement("div");

        value.className = "session-score-value";

        value.textContent = formatPercent(percent);

        const progress = document.createElement("div");

        progress.className = "progress";

        progress.setAttribute("role", "progressbar");

        progress.setAttribute(
            "aria-label",
            "Оценка аномалии"
        );

        progress.setAttribute(
            "aria-valuenow",
            percent.toFixed(2)
        );

        progress.setAttribute("aria-valuemin", "0");

        progress.setAttribute("aria-valuemax", "100");

        const progressBar = document.createElement("div");

        progressBar.className = entry.is_anomaly ?
            "progress-bar bg-danger" :
            "progress-bar bg-success";

        progressBar.style.width = `${percent}%`;

        progress.appendChild(progressBar);

        container.appendChild(value);

        container.appendChild(progress);

        return container;

    }


    // Поиск и фильтрация сообщений

    function getFilteredEntries() {

        const query = searchInput.value
            .trim()
            .toLowerCase();

        const filter = filterSelect.value;

        return logEntries
            .map((entry, index) => ({
                entry: entry,
                position: index + 1
            }))
            .filter(({ entry }) => {

                const matchesSearch = entry.message
                    .toLowerCase()
                    .includes(query);

                let matchesFilter = true;

                if (filter === "normal") {

                    matchesFilter = !entry.is_anomaly;

                } else if (filter === "anomaly") {

                    matchesFilter = entry.is_anomaly;

                }

                return matchesSearch && matchesFilter;

            });

    }


    // Отображение таблицы результатов

    function renderResults() {

        const filteredEntries = getFilteredEntries();

        resultsBody.replaceChildren();

        emptyElement.classList.toggle(
            "d-none",
            filteredEntries.length !== 0
        );

        const fragment = document.createDocumentFragment();

        for (const { entry, position }
            of filteredEntries) {

            const row = document.createElement("tr");


            // Порядковый номер сообщения

            const numberCell = document.createElement("td");

            numberCell.className = "text-secondary";

            numberCell.textContent = position;

            row.appendChild(numberCell);


            // Текст сообщения журнала

            const messageCell = document.createElement("td");

            const message = document.createElement("div");

            message.className = "session-log-message";

            message.textContent = entry.message;

            messageCell.appendChild(message);

            row.appendChild(messageCell);


            // Результат классификации

            const resultCell = document.createElement("td");

            resultCell.appendChild(
                createResultBadge(entry.is_anomaly)
            );

            row.appendChild(resultCell);


            // Оценка аномалии

            const scoreCell = document.createElement("td");

            scoreCell.appendChild(
                createScore(entry)
            );

            row.appendChild(scoreCell);

            fragment.appendChild(row);

        }

        resultsBody.appendChild(fragment);

        setText(
            "session-results-count",
            `Показано сообщений: ${
                formatNumber(filteredEntries.length)
            } из ${
                formatNumber(logEntries.length)
            }`
        );

    }


    // Сброс параметров поиска и фильтрации

    function resetFilters() {

        searchInput.value = "";

        filterSelect.value = "all";

        renderResults();

    }


    // Загрузка данных страницы

    async function loadSession() {

        if (isLoading) {

            return;

        }

        isLoading = true;

        refreshButton.disabled = true;

        loadingElement.classList.remove("d-none");

        errorElement.classList.add("d-none");

        try {

            const data = await fetchSession();

            logEntries = data.log_entries;

            renderStatistics(data);

            renderSessionInfo(data);

            renderDistribution(data);

            renderResults();

            setText(
                "session-updated-at",
                formatDate(new Date())
            );

            contentElement.classList.remove("d-none");

        } catch (error) {

            console.error(
                "Ошибка загрузки сеанса:",
                error
            );

            contentElement.classList.add("d-none");

            errorElement.textContent =
                error.message === "Сеанс анализа не найден." ?
                error.message :
                "Не удалось загрузить результаты анализа. " +
                "Попробуйте обновить страницу.";

            errorElement.classList.remove("d-none");

        } finally {

            isLoading = false;

            refreshButton.disabled = false;

            loadingElement.classList.add("d-none");

        }

    }


    // Обработчики событий

    refreshButton.addEventListener(
        "click",
        loadSession
    );

    searchInput.addEventListener(
        "input",
        renderResults
    );

    filterSelect.addEventListener(
        "change",
        renderResults
    );

    resetButton.addEventListener(
        "click",
        resetFilters
    );


    // Первоначальная загрузка страницы

    loadSession();

});