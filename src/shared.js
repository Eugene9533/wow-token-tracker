function formatBadge(gold) {
    if (gold >= 1_000_000) {
        const m = gold / 1_000_000;
        return (m >= 10 ? Math.round(m) : m.toFixed(1).replace(".0", "")) + "M";
    }
    if (gold >= 1000) return Math.round(gold / 1000) + "K";
    return String(gold);
}
function formatGold(gold) {
    if (gold >= 1_000_000) return (gold / 1_000_000).toFixed(1).replace(".0", "") + "M";
    if (gold >= 1000) return (gold / 1000).toFixed(1).replace(".0", "") + "K";
    return String(gold);
}

// Плавный переход зелёный -> красный. step = 20000, range = 160000
function badgeColorForPrice(currentGold, threshold) {
    if (!threshold) return "#ffffff";
    if (currentGold <= threshold) return "#2e8b57";
    const step = 20000;
    const maxSteps = 8;
    const diff = currentGold - threshold;
    const steps = Math.min(maxSteps, Math.floor(diff / step));
    const t = steps / maxSteps;
    const hue = 140 - 140 * t;
    const sat = 55 + 10 * t;
    const light = 42 - 4 * t;
    return `hsl(${hue}, ${sat}%, ${light}%)`;
}

// Поле ввода в тысячах: 400 -> 400000.
function parseThresholdInput(raw) {
    const n = parseFloat(String(raw).replace(",", "."));
    if (isNaN(n) || n <= 0) return null;
    return Math.round(n * 1000);
}

// Обратное преобразование для отображения в поле: 400000 -> "400"
function thresholdToInput(gold) {
    if (!gold) return "";
    return (gold / 1000).toString().replace(/\.0$/, "");
}
