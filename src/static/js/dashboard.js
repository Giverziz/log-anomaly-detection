document.addEventListener("DOMContentLoaded", () => {
    const refreshButton = document.getElementById("dashboard-refresh");
    const loadingElement = document.getElementById("dashboard-loading");
    const errorElement = document.getElementById("dashboard-error");
    const historyBody = document.getElementById("dashboard-history-body");

    const numberFormatter = new Intl.NumberFormat("ru-RU");

    const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
        dateStyle: "short",
        timeStyle: "medium"
    });

    let isLoading = false;
    let eventsChart = null;


    // Получение данных из API

    async function fetchJson(url) {
        const response = await fetch(url, {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error(`Ошибка HTTP: ${response.status}`);
        }

        return await response.json();
    }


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

    // Построение диаграммы распределения событий
    function renderEventsChart(data) {

        const canvas = document.getElementById("events-chart");

        const emptyElement = document.getElementById(
            "dashboard-chart-empty"
        );

        const errorElement = document.getElementById(
            "dashboard-chart-error"
        );

        emptyElement.classList.add("d-none");
        errorElement.classList.add("d-none");

        // Проверка наличия данных
        if (data.total_messages === 0) {

            if (eventsChart) {
                eventsChart.destroy();
                eventsChart = null;
            }

            emptyElement.classList.remove("d-none");

            return;
        }

        // Проверка доступности библиотеки Chart.js
        if (typeof Chart === "undefined") {

            errorElement.classList.remove("d-none");

            return;
        }

        const values = [
            data.normal_count,
            data.anomaly_count
        ];

        try {

            // Обновление существующей диаграммы
            if (eventsChart) {

                eventsChart.data.datasets[0].data = values;
                eventsChart.update();

                return;
            }

            // Создание новой диаграммы
            eventsChart = new Chart(canvas, {

                type: "doughnut",

                data: {

                    labels: [
                        "Нормальные",
                        "Аномальные"
                    ],

                    datasets: [{
                        data: values,

                        backgroundColor: [
                            "#198754",
                            "#dc3545"
                        ],

                        borderWidth: 0,
                        hoverOffset: 4
                    }]
                },

                options: {

                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: "76%",

                    layout: {
                        padding: 5
                    },

                    animation: {
                        duration: 500
                    },

                    plugins: {

                        legend: {
                            display: false
                        },

                        tooltip: {

                            callbacks: {

                                label: function(context) {

                                    const count = context.raw;

                                    const total =
                                        context.dataset.data.reduce(
                                            (sum, value) => sum + value,
                                            0
                                        );

                                    const percent = total > 0 ?
                                        count / total * 100 :
                                        0;

                                    return `${context.label}: ` +
                                        `${formatNumber(count)} ` +
                                        `(${formatPercent(percent)})`;
                                }
                            }
                        }
                    }
                }
            });

        } catch (error) {

            console.error(
                "Ошибка построения диаграммы:",
                error
            );

            if (eventsChart) {
                eventsChart.destroy();
                eventsChart = null;
            }

            errorElement.classList.remove("d-none");
        }
    }

    // Отображение общей статистики

    function renderStatistics(data) {
        setText(
            "dashboard-total-sessions",
            formatNumber(data.total_sessions)
        );

        setText(
            "dashboard-total-messages",
            formatNumber(data.total_messages)
        );

        setText(
            "dashboard-normal-count",
            formatNumber(data.normal_count)
        );

        setText(
            "dashboard-anomaly-count",
            formatNumber(data.anomaly_count)
        );

        const normalPercent = data.total_messages > 0 ?
            data.normal_count / data.total_messages * 100 :
            0;

        const anomalyPercent = data.total_messages > 0 ?
            data.anomaly_count / data.total_messages * 100 :
            0;

        setText(
            "dashboard-anomaly-rate",
            formatPercent(anomalyPercent)
        );

        setText(
            "dashboard-normal-percent",
            formatPercent(normalPercent)
        );

        setText(
            "dashboard-anomaly-percent",
            formatPercent(anomalyPercent)
        );

        renderEventsChart(data);
    }


    // Отображение информации о модели

    function renderModelInfo(data) {
        setText("dashboard-model-name", data.model_name);
        setText("dashboard-vectorizer", data.vectorizer);

        setText(
            "dashboard-feature-count",
            formatNumber(data.feature_count)
        );

        setText(
            "dashboard-class-count",
            data.classes.length
        );

        const status = document.getElementById(
            "dashboard-model-status"
        );

        status.className = data.model_loaded ?
            "badge text-bg-success" :
            "badge text-bg-danger";

        status.textContent = data.model_loaded ?
            "Загружена" :
            "Не загружена";
    }


    // Названия источников анализа

    function getSourceName(sourceType) {
        const sourceNames = {
            single: "Сообщение",
            batch: "Пакет сообщений",
            file: "Файл журнала"
        };

        return sourceNames[sourceType] || "Неизвестно";
    }


    // Создание ячейки таблицы

    function appendCell(row, value, className = "") {
        const cell = document.createElement("td");

        cell.textContent = value;
        cell.className = className;

        row.appendChild(cell);

        return cell;
    }


    // Отображение последних сеансов

    function renderHistory(data) {
        historyBody.replaceChildren();

        if (data.sessions.length === 0) {
            const row = document.createElement("tr");

            const cell = appendCell(
                row,
                "История анализов пока пуста.",
                "text-center text-secondary py-4"
            );

            cell.colSpan = 8;
            historyBody.appendChild(row);

            return;
        }

        for (const session of data.sessions) {
            const row = document.createElement("tr");

            appendCell(
                row,
                `#${session.id}`,
                "fw-semibold"
            );

            appendCell(
                row,
                formatDate(session.created_at),
                "dashboard-session-date"
            );

            const sourceCell = appendCell(
                row,
                getSourceName(session.source_type),
                "dashboard-session-source"
            );

            if (session.filename) {
                const filename = document.createElement("div");

                filename.className = "text-secondary small mt-1";
                filename.textContent = session.filename;

                sourceCell.appendChild(filename);
            }

            appendCell(
                row,
                formatNumber(session.total_count)
            );

            appendCell(
                row,
                formatNumber(session.normal_count),
                "text-success"
            );

            appendCell(
                row,
                formatNumber(session.anomaly_count),
                "text-danger"
            );

            const anomalyRate = session.total_count > 0 ?
                session.anomaly_count / session.total_count * 100 :
                0;

            const rateCell = appendCell(
                row,
                formatPercent(anomalyRate),
                "dashboard-session-rate"
            );

            const progress = document.createElement("div");
            progress.className = "progress";

            progress.setAttribute("role", "progressbar");
            progress.setAttribute("aria-label", "Доля аномалий");
            progress.setAttribute("aria-valuemin", "0");
            progress.setAttribute("aria-valuemax", "100");
            progress.setAttribute(
                "aria-valuenow",
                String(anomalyRate)
            );

            const progressBar = document.createElement("div");

            progressBar.className = "progress-bar bg-danger";
            progressBar.style.width = `${anomalyRate}%`;

            progress.appendChild(progressBar);
            rateCell.appendChild(progress);

            const actionCell = document.createElement("td");
            const link = document.createElement("a");

            link.href = `/history/${session.id}`;
            link.className = "btn btn-outline-primary btn-sm";
            link.textContent = "Подробнее";

            actionCell.appendChild(link);
            row.appendChild(actionCell);

            historyBody.appendChild(row);
        }
    }


    // Загрузка данных дашборда

    async function loadDashboard() {
        if (isLoading) {
            return;
        }

        isLoading = true;

        refreshButton.disabled = true;
        loadingElement.classList.remove("d-none");
        errorElement.classList.add("d-none");

        try {
            const [statistics, modelInfo, history] =
            await Promise.all([
                fetchJson("/api/statistics"),
                fetchJson("/api/model/info"),
                fetchJson("/api/history?limit=5&offset=0")
            ]);

            renderStatistics(statistics);
            renderModelInfo(modelInfo);
            renderHistory(history);

            setText(
                "dashboard-updated-at",
                formatDate(new Date())
            );

        } catch (error) {
            console.error("Ошибка загрузки дашборда:", error);

            errorElement.textContent =
                "Не удалось загрузить данные. Попробуйте обновить страницу.";

            errorElement.classList.remove("d-none");

        } finally {
            isLoading = false;

            refreshButton.disabled = false;
            loadingElement.classList.add("d-none");
        }
    }


    // Обработчик кнопки обновления

    refreshButton.addEventListener("click", loadDashboard);


    // Первоначальная загрузка

    loadDashboard();
});