document.addEventListener("DOMContentLoaded", () => {

    // Элементы пользовательского интерфейса

    const refreshButton = document.getElementById("history-refresh");
    const loadingElement = document.getElementById("history-loading");
    const errorElement = document.getElementById("history-error");
    const pageSizeSelect = document.getElementById("history-page-size");
    const tableBody = document.getElementById("history-table-body");
    const emptyElement = document.getElementById("history-empty");

    const paginationContainer = document.getElementById(
        "history-pagination-container"
    );

    const paginationElement = document.getElementById(
        "history-pagination"
    );

    const pageInfo = document.getElementById("history-page-info");


    // Форматирование данных

    const numberFormatter = new Intl.NumberFormat("ru-RU");

    const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
        dateStyle: "short",
        timeStyle: "medium"
    });


    // Состояние страницы

    let currentPage = 1;
    let pageSize = Number(pageSizeSelect.value);
    let totalSessions = 0;
    let isLoading = false;


    // Получение данных из REST API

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

    function getSourceName(sourceType) {

        const sourceNames = {
            single: "Сообщение",
            batch: "Пакет сообщений",
            file: "Файл журнала"
        };

        return sourceNames[sourceType] || "Неизвестно";

    }

    function getAnomalyRate(session) {

        if (session.total_count === 0) {
            return 0;
        }

        return session.anomaly_count /
            session.total_count * 100;

    }


    // Отображение общей статистики

    function renderStatistics(data) {

        setText(
            "history-total-sessions",
            formatNumber(data.total_sessions)
        );

        setText(
            "history-total-messages",
            formatNumber(data.total_messages)
        );

    }


    // Создание ячейки таблицы

    function createCell(value, className = "") {

        const cell = document.createElement("td");

        cell.textContent = value;

        if (className) {
            cell.className = className;
        }

        return cell;

    }


    // Формирование строки таблицы

    function createSessionRow(session) {

        const row = document.createElement("tr");


        // Идентификатор сеанса

        row.appendChild(
            createCell(`#${session.id}`, "fw-semibold")
        );


        // Дата и время

        row.appendChild(
            createCell(formatDate(session.created_at))
        );


        // Источник анализа

        const sourceCell = document.createElement("td");

        const sourceName = document.createElement("div");

        sourceName.textContent = getSourceName(
            session.source_type
        );

        sourceCell.appendChild(sourceName);

        if (session.filename) {

            const filename = document.createElement("div");

            filename.className = "text-secondary small";

            filename.textContent = session.filename;

            sourceCell.appendChild(filename);

        }

        row.appendChild(sourceCell);


        // Количество сообщений

        row.appendChild(
            createCell(formatNumber(session.total_count))
        );

        row.appendChild(
            createCell(
                formatNumber(session.normal_count),
                "text-success"
            )
        );

        row.appendChild(
            createCell(
                formatNumber(session.anomaly_count),
                "text-danger"
            )
        );


        // Доля аномальных событий

        const anomalyRate = getAnomalyRate(session);

        const rateCell = document.createElement("td");

        const rateText = document.createElement("div");

        rateText.textContent = formatPercent(anomalyRate);

        rateCell.appendChild(rateText);


        // Индикатор доли аномалий

        const progress = document.createElement("div");

        progress.className = "progress mt-2";

        progress.style.height = "6px";

        progress.setAttribute("role", "progressbar");

        progress.setAttribute(
            "aria-label",
            "Доля аномальных событий"
        );

        progress.setAttribute(
            "aria-valuenow",
            anomalyRate.toFixed(2)
        );

        progress.setAttribute("aria-valuemin", "0");
        progress.setAttribute("aria-valuemax", "100");

        const progressBar = document.createElement("div");

        progressBar.className = "progress-bar bg-danger";

        progressBar.style.width = `${anomalyRate}%`;

        progress.appendChild(progressBar);

        rateCell.appendChild(progress);

        row.appendChild(rateCell);


        // Переход к подробностям сеанса

        const actionCell = document.createElement("td");

        const detailsLink = document.createElement("a");

        detailsLink.href = `/history/${session.id}`;

        detailsLink.className =
            "btn btn-outline-primary btn-sm";

        detailsLink.textContent = "Подробнее";

        actionCell.appendChild(detailsLink);

        row.appendChild(actionCell);

        return row;

    }


    // Отображение таблицы истории

    function renderHistory(data) {

        totalSessions = data.total_sessions;

        tableBody.replaceChildren();

        const sessions = data.sessions;

        if (sessions.length === 0) {

            emptyElement.classList.remove("d-none");

            paginationContainer.classList.add("d-none");

            paginationElement.replaceChildren();

            pageInfo.textContent = "Показано записей: 0";

            return;

        }

        emptyElement.classList.add("d-none");

        paginationContainer.classList.remove("d-none");

        for (const session of sessions) {

            tableBody.appendChild(
                createSessionRow(session)
            );

        }

        const firstRecord = data.offset + 1;

        const lastRecord = data.offset + sessions.length;

        pageInfo.textContent =
            `Показано записей: ${firstRecord}–${lastRecord}` +
            ` из ${totalSessions}`;

        renderPagination();

    }


    // Создание элемента пагинации

    function createPageButton(
        label,
        targetPage,
        disabled = false,
        active = false
    ) {

        const item = document.createElement("li");

        item.className = "page-item";

        if (disabled) {
            item.classList.add("disabled");
        }

        if (active) {
            item.classList.add("active");
        }

        const button = document.createElement("button");

        button.type = "button";

        button.className = "page-link";

        button.textContent = label;

        button.disabled = disabled || active;

        if (active) {
            button.setAttribute("aria-current", "page");
        }

        button.addEventListener("click", () => {

            if (isLoading) {
                return;
            }

            currentPage = targetPage;

            loadHistory();

        });

        item.appendChild(button);

        return item;

    }


    // Отображение пагинации

    function renderPagination() {

        paginationElement.replaceChildren();

        const totalPages = Math.ceil(
            totalSessions / pageSize
        );

        if (totalPages <= 1) {
            return;
        }


        // Предыдущая страница

        paginationElement.appendChild(
            createPageButton(
                "Назад",
                currentPage - 1,
                currentPage === 1
            )
        );


        // Ограничиваем количество видимых номеров

        const visiblePages = new Set([
            1,
            totalPages,
            currentPage - 1,
            currentPage,
            currentPage + 1
        ]);

        const pages = Array.from(visiblePages)
            .filter(page => page >= 1 && page <= totalPages)
            .sort((a, b) => a - b);

        let previousPage = 0;

        for (const page of pages) {

            if (previousPage > 0 && page - previousPage > 1) {

                paginationElement.appendChild(
                    createPageButton("…", 0, true)
                );

            }

            paginationElement.appendChild(
                createPageButton(
                    String(page),
                    page,
                    false,
                    page === currentPage
                )
            );

            previousPage = page;

        }


        // Следующая страница

        paginationElement.appendChild(
            createPageButton(
                "Вперёд",
                currentPage + 1,
                currentPage === totalPages
            )
        );

    }


    // Управление состоянием загрузки

    function setLoading(value) {

        isLoading = value;

        refreshButton.disabled = value;

        pageSizeSelect.disabled = value;

        loadingElement.classList.toggle(
            "d-none", !value
        );

    }


    // Загрузка истории и статистики

    async function loadHistory() {

        if (isLoading) {
            return;
        }

        setLoading(true);

        errorElement.classList.add("d-none");

        try {

            const offset = (currentPage - 1) * pageSize;

            const [statistics, initialHistory] =
            await Promise.all([

                fetchJson("/api/statistics"),

                fetchJson(
                    `/api/history?limit=${pageSize}` +
                    `&offset=${offset}`
                )

            ]);

            let history = initialHistory;


            // Корректировка номера страницы,
            // если количество сеансов изменилось

            const totalPages = Math.max(
                1,
                Math.ceil(history.total_sessions / pageSize)
            );

            if (currentPage > totalPages) {

                currentPage = totalPages;

                const correctedOffset =
                    (currentPage - 1) * pageSize;

                history = await fetchJson(
                    `/api/history?limit=${pageSize}` +
                    `&offset=${correctedOffset}`
                );

            }

            renderStatistics(statistics);

            renderHistory(history);

            setText(
                "history-updated-at",
                formatDate(new Date())
            );

        } catch (error) {

            console.error(
                "Ошибка загрузки истории:",
                error
            );

            errorElement.textContent =
                "Не удалось загрузить историю анализов. " +
                "Попробуйте обновить данные.";

            errorElement.classList.remove("d-none");

        } finally {

            setLoading(false);

        }

    }


    // Изменение количества записей на странице

    pageSizeSelect.addEventListener("change", () => {

        pageSize = Number(pageSizeSelect.value);

        currentPage = 1;

        loadHistory();

    });


    // Обновление истории

    refreshButton.addEventListener("click", loadHistory);


    // Первоначальная загрузка

    loadHistory();

});