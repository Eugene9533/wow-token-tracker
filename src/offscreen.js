chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "play-alert") {
        const audio = new Audio(chrome.runtime.getURL("alert.mp3"));
        audio.volume = 0.8;
        audio.play().catch((e) => console.error("Audio play failed", e));
    }
});
