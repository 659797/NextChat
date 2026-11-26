
document.addEventListener("DOMContentLoaded", () => {
    const $ = id => document.getElementById(id);

    const settingsModal = $("settingsModal");
    const openButton = $("openSettingsButton");
    const closeButton = $("closeSettingsButton");
    const doneButton = $("doneSettingsButton");
    const resetButton = $("resetSettingsButton");

    const darkModeToggle = $("darkModeToggle");
    const notificationsToggle = $("notificationsToggle");
    const enterToSendToggle = $("enterToSendToggle");
    const onlineStatusToggle = $("onlineStatusToggle");

    const saveStatus = $("settingsSaveStatus");
    const messageInput = $("messageInput");
    const profileStatus = document.querySelector(".profile-details span");

    const STORAGE_KEY = "nextchat_settings";

    const DEFAULT_SETTINGS = {
        darkMode: false,
        notifications: false,
        enterToSend: true,
        onlineStatus: true
    };

    let settings = loadSettings();

    function loadSettings() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));

            return {
                ...DEFAULT_SETTINGS,
                ...(saved && typeof saved === "object" ? saved : {})
            };
        } catch {
            return { ...DEFAULT_SETTINGS };
        }
    }

    function saveSettings() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        saveStatus.textContent = "Preferences saved automatically.";

        applySettings();
    }

    function applySettings() {
        document.body.classList.toggle("dark-theme", settings.darkMode);

        if (profileStatus) {
            profileStatus.textContent = settings.onlineStatus
                ? "Available"
                : "Status hidden";
        }

        darkModeToggle.checked = settings.darkMode;
        notificationsToggle.checked = settings.notifications;
        enterToSendToggle.checked = settings.enterToSend;
        onlineStatusToggle.checked = settings.onlineStatus;

        if (messageInput) {
            messageInput.placeholder = settings.enterToSend
                ? "Type a message..."
                : "Type a message... (Shift + Enter for a new line)";
        }
    }

    function openSettings() {
        settings = loadSettings();
        applySettings();
        settingsModal.hidden = false;
    }

    function closeSettings() {
        settingsModal.hidden = true;
    }

    openButton.addEventListener("click", openSettings);
    closeButton.addEventListener("click", closeSettings);
    doneButton.addEventListener("click", closeSettings);

    settingsModal.addEventListener("click", event => {
        if (event.target === settingsModal) {
            closeSettings();
        }
    });

    darkModeToggle.addEventListener("change", () => {
        settings.darkMode = darkModeToggle.checked;
        saveSettings();
    });

    notificationsToggle.addEventListener("change", async () => {
        if (notificationsToggle.checked) {
            if (!("Notification" in window)) {
                alert("Your browser does not support notifications.");
                notificationsToggle.checked = false;
                return;
            }

            const permission = await Notification.requestPermission();

            if (permission !== "granted") {
                alert("Notification permission was not granted.");
                notificationsToggle.checked = false;
                settings.notifications = false;
                saveSettings();
                return;
            }
        }

        settings.notifications = notificationsToggle.checked;
        saveSettings();
    });

    enterToSendToggle.addEventListener("change", () => {
        settings.enterToSend = enterToSendToggle.checked;
        saveSettings();
    });

    onlineStatusToggle.addEventListener("change", () => {
        settings.onlineStatus = onlineStatusToggle.checked;
        saveSettings();
    });

    resetButton.addEventListener("click", () => {
        const confirmed = confirm(
            "Reset all NextChat preferences to their default settings?"
        );

        if (!confirmed) return;

        settings = { ...DEFAULT_SETTINGS };
        saveSettings();
        applySettings();

        saveStatus.textContent = "Default preferences restored.";
    });

    // Enter-to-send preference.
    // When disabled, Enter creates a new line and Ctrl/Cmd + Enter sends.
    if (messageInput) {
        messageInput.addEventListener("keydown", event => {
            if (event.key !== "Enter") return;

            if (settings.enterToSend) {
                if (!event.shiftKey) {
                    event.preventDefault();

                    const form = $("messageForm");

                    if (form.requestSubmit) {
                        form.requestSubmit();
                    } else {
                        form.dispatchEvent(
                            new Event("submit", {
                                bubbles: true,
                                cancelable: true
                            })
                        );
                    }
                }

                return;
            }

            if (event.ctrlKey || event.metaKey) {
                event.preventDefault();

                const form = $("messageForm");

                if (form.requestSubmit) {
                    form.requestSubmit();
                }
            }
        });
    }

    // Display browser notifications when another tab receives a message.
    window.addEventListener("storage", event => {
        if (!settings.notifications || !event.key) return;

        if (!event.key.startsWith("nextchat_messages_")) return;

        if (!("Notification" in window) ||
            Notification.permission !== "granted") {
            return;
        }

        try {
            const messages = JSON.parse(event.newValue || "[]");

            if (!Array.isArray(messages) || messages.length === 0) return;

            const latestMessage = messages[messages.length - 1];

            const auth = window.NextChatAuth;
            const currentUser = auth?.getCurrentUser?.();

            if (!currentUser) return;

            const myId = String(
                currentUser.id ||
                currentUser.userId ||
                currentUser.email ||
                ""
            );

            if (latestMessage.senderId === myId) return;

            new Notification("New message on NextChat", {
                body: String(latestMessage.text || "You received a message."),
                tag: event.key
            });
        } catch {
            // Ignore invalid or unavailable message data.
        }
    });

    applySettings();
});
