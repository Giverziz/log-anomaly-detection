async function checkSystemHealth() {
    const statusText = document.getElementById("system-status");
    const statusDot = document.getElementById("status-dot");

    if (!statusText || !statusDot) {
        return;
    }

    try {
        const response = await fetch("/health", {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Система недоступна");
        }

        const data = await response.json();

        if (data.status !== "ok" || !data.model_loaded) {
            throw new Error("Система не готова");
        }

        statusText.textContent = "Система работает";

        statusDot.classList.remove("offline");
        statusDot.classList.add("online");

    } catch (error) {
        statusText.textContent = "Система недоступна";

        statusDot.classList.remove("online");
        statusDot.classList.add("offline");
    }
}

document.addEventListener("DOMContentLoaded", () => {
    checkSystemHealth();

    setInterval(checkSystemHealth, 30000);
});