importScripts("config.js", "shared.js");

function base64Encode(str) {
    const bytes = new TextEncoder().encode(str);
    const bin = Array.from(bytes, (b) => String.fromCodePoint(b)).join("");
    return btoa(bin);
}

async function getAccessToken() {
    const { token, tokenExp } = await chrome.storage.local.get(["token", "tokenExp"]);
    if (token && tokenExp && Date.now() < tokenExp) return token;

    const res = await fetch("https://oauth.battle.net/token", {
        method: "POST",
        headers: {
            Authorization: "Basic " + base64Encode(`${CLIENT_ID}:${CLIENT_SECRET}`),
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "grant_type=client_credentials",
    });
    if (!res.ok) throw new Error("Auth failed: " + res.status);
    const data = await res.json();
    const exp = Date.now() + (data.expires_in - 60) * 1000;
    await chrome.storage.local.set({ token: data.access_token, tokenExp: exp });
    return data.access_token;
}

async function fetchTokenPrice() {
    const token = await getAccessToken();
    const res = await fetch("https://eu.api.blizzard.com/data/wow/token/index?namespace=dynamic-eu&locale=en_GB", {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error("API error: " + res.status);
    return res.json();
}

async function ensureOffscreen() {
    if (await chrome.offscreen.hasDocument()) return;
    await chrome.offscreen.createDocument({
        url: "src/offscreen.html",
        reasons: ["AUDIO_PLAYBACK"],
        justification: "Play alert sound for token price threshold",
    });
}

async function checkPrice() {
    try {
        const data = await fetchTokenPrice();
        const gold = Math.floor(data.price / 10000);

        const { threshold, alertEnabled, wasBelowThreshold } = await chrome.storage.local.get([
            "threshold",
            "alertEnabled",
            "wasBelowThreshold",
        ]);

        await chrome.storage.local.set({
            currentPrice: gold,
            lastUpdated: data.last_updated_timestamp || Date.now(),
        });

        // Бейдж + tooltip
        chrome.action.setBadgeText({ text: formatBadge(gold) });
        chrome.action.setBadgeBackgroundColor({ color: badgeColorForPrice(gold, threshold) });
        chrome.action.setBadgeTextColor({ color: "#1a1a1a" });
        chrome.action.setTitle({
            title: `WoW Token EU: ${formatGold(gold)} gold`,
        });

        const below = alertEnabled && threshold && gold <= threshold;

        if (below && !wasBelowThreshold) {
            await ensureOffscreen();
            chrome.runtime.sendMessage({ type: "play-alert" });
            chrome.notifications.create({
                type: "basic",
                iconUrl: chrome.runtime.getURL("icon.png"),
                title: "Цена жетона достигла порога!",
                message: `Текущая цена ${formatGold(gold)} gold (порог: ${formatGold(threshold)} gold)`,
            });
        }

        await chrome.storage.local.set({
            wasBelowThreshold: !!below,
            lastCheck: Date.now(),
        });
    } catch (e) {
        console.error("checkPrice failed", e);
    }
}

chrome.alarms.create("checkToken", { periodInMinutes: 1 });

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "checkToken") checkPrice();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === "force-check") {
        checkPrice().then(() => sendResponse({ ok: true }));
        return true;
    }
});

(async () => {
    const { lastCheck } = await chrome.storage.local.get(["lastCheck"]);
    const now = Date.now();
    if (!lastCheck || now - lastCheck > 60_000) {
        checkPrice();
    }
})();
