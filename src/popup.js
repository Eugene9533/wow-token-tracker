function base64Encode(str) {
    const bytes = new TextEncoder().encode(str);
    const bin = Array.from(bytes, (b) => String.fromCodePoint(b)).join("");
    return btoa(bin);
}

async function fetchPriceDirect() {
    const { token, tokenExp } = await chrome.storage.local.get(["token", "tokenExp"]);
    let access = token;
    if (!access || !tokenExp || Date.now() >= tokenExp) {
        const r = await fetch("https://oauth.battle.net/token", {
            method: "POST",
            headers: {
                Authorization: "Basic " + base64Encode(`${CLIENT_ID}:${CLIENT_SECRET}`),
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: "grant_type=client_credentials",
        });
        const d = await r.json();
        access = d.access_token;
        await chrome.storage.local.set({
            token: access,
            tokenExp: Date.now() + (d.expires_in - 60) * 1000,
        });
    }
    const res = await fetch("https://eu.api.blizzard.com/data/wow/token/index?namespace=dynamic-eu&locale=en_GB", {
        headers: { Authorization: `Bearer ${access}` },
    });
    if (!res.ok) throw new Error("API " + res.status);
    return res.json();
}

function renderPrice(gold, ts) {
    const content = document.getElementById("content");
    content.className = "price";
    content.textContent = formatGold(gold) + " gold";
    document.getElementById("updated").textContent = "Обновлено: " + new Date(ts).toLocaleString("ru-RU");
}

let statusTimer = null;

function showStatus(text, color = "#6bd66b") {
    const status = document.getElementById("status");
    status.style.color = color;
    status.textContent = text;
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
        status.textContent = "";
    }, 3000);
}

async function init() {
    const cached = await chrome.storage.local.get(["currentPrice", "lastUpdated", "threshold"]);
    if (cached.currentPrice) renderPrice(cached.currentPrice, cached.lastUpdated);
    if (cached.threshold) {
        document.getElementById("threshold").value = thresholdToInput(cached.threshold);
    }

    // Первичная загрузка напрямую
    try {
        const data = await fetchPriceDirect();
        const gold = Math.floor(data.price / 10000);
        const ts = data.last_updated_timestamp || Date.now();
        renderPrice(gold, ts);
        await chrome.storage.local.set({ currentPrice: gold, lastUpdated: ts });
    } catch (e) {
        if (!cached.currentPrice) {
            document.getElementById("content").className = "error";
            document.getElementById("content").textContent = "Ошибка загрузки";
        }
        console.error(e);
    }

    // Живое обновление из фона
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "local") return;
        if (changes.currentPrice || changes.lastUpdated) {
            chrome.storage.local.get(["currentPrice", "lastUpdated"], (data) => {
                if (data.currentPrice) renderPrice(data.currentPrice, data.lastUpdated);
            });
        }
        if (changes.threshold) {
            document.getElementById("threshold").value = thresholdToInput(changes.threshold.newValue);
        }
    });

    // Только цифры, максимум 4 символа
    const thresholdInput = document.getElementById("threshold");
    thresholdInput.addEventListener("input", () => {
        const cleaned = thresholdInput.value.replace(/\D/g, "").slice(0, 4);
        if (thresholdInput.value !== cleaned) thresholdInput.value = cleaned;
    });

    // Сохранение порога (ввод в тысячах -> в storage в голде)
    document.getElementById("saveBtn").addEventListener("click", async () => {
        const raw = document.getElementById("threshold").value.trim();
        const gold = parseThresholdInput(raw);
        const status = document.getElementById("status");
        if (!gold) {
            showStatus("Введите корректное число", "#ff6b6b");
            return;
        }
        await chrome.storage.local.set({
            threshold: gold,
            alertEnabled: true,
            wasBelowThreshold: false,
        });
        showStatus(`Порог ${formatGold(gold)} gold сохранён`);

        // Мгновенно перекрасить бейдж по кэшированной цене
        const { currentPrice } = await chrome.storage.local.get(["currentPrice"]);
        if (currentPrice) {
            chrome.action.setBadgeBackgroundColor({
                color: badgeColorForPrice(currentPrice, gold),
            });
        }

        chrome.runtime.sendMessage({ type: "force-check" });
    });

    // Сброс порога
    document.getElementById("resetBtn").addEventListener("click", async () => {
        await chrome.storage.local.remove(["threshold", "alertEnabled", "wasBelowThreshold"]);
        document.getElementById("threshold").value = "";
        showStatus("Порог сброшен", "#aaa");

        // Вернуть бейдж в нейтральный цвет
        const { currentPrice } = await chrome.storage.local.get(["currentPrice"]);
        if (currentPrice) {
            chrome.action.setBadgeBackgroundColor({
                color: badgeColorForPrice(currentPrice, null),
            });
            chrome.action.setBadgeTextColor({ color: "#1a1a1a" });
        }

        chrome.runtime.sendMessage({ type: "force-check" });
    });
}

document.addEventListener("DOMContentLoaded", init);
