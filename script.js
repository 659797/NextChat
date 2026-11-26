
document.addEventListener("DOMContentLoaded", () => {
    const auth = window.NextChatAuth;

    if (!auth) {
        alert("Authentication system could not be loaded. Check auth.js.");
        return;
    }

    if (typeof auth.protectPage === "function") auth.protectPage();

    let currentUser = auth.getCurrentUser();

    if (!currentUser) {
        window.location.href = "login.html";
        return;
    }

    let selectedUser = null;
    let newProfilePicture = currentUser.profilePicture || "";
    let replyToMessage = null;
    let openReactionPickerId = null;
    let pendingAttachment = null;

    const $ = id => document.getElementById(id);

    const el = {
        profileName: $("profileName"),
        profileAvatar: $("profileAvatar"),
        editProfileButton: $("editProfileButton"),
        logoutButton: $("logoutButton"),
        chatList: $("chatList"),
        searchChats: $("searchChats"),
        contactCount: $("contactCount"),
        chatPlaceholder: $("chatPlaceholder"),
        conversation: $("conversation"),
        contactName: $("contactName"),
        contactEmail: $("contactEmail"),
        contactAvatar: $("contactAvatar"),
        messages: $("messages"),
        messageForm: $("messageForm"),
        messageInput: $("messageInput"),
        emojiButton: $("emojiButton"),
        emojiPicker: $("emojiPicker"),
        clearChatButton: $("clearChatButton"),
        profileModal: $("profileModal"),
        closeProfileModal: $("closeProfileModal"),
        cancelProfileButton: $("cancelProfileButton"),
        profileForm: $("profileForm"),
        profileDisplayName: $("profileDisplayName"),
        profileEmail: $("profileEmail"),
        profileImageInput: $("profileImageInput"),
        profilePreview: $("profilePreview"),
        removePictureButton: $("removePictureButton"),
        toggleMessageSearch: $("toggleMessageSearch"),
        messageSearchBar: $("messageSearchBar"),
        messageSearchInput: $("messageSearchInput"),
        searchResultCount: $("searchResultCount"),
        closeMessageSearch: $("closeMessageSearch"),
        replyPreview: $("replyPreview"),
        replyToName: $("replyToName"),
        replyToText: $("replyToText"),
        cancelReply: $("cancelReply"),
        attachButton: $("attachButton"),
        attachmentInput: $("attachmentInput"),
        attachmentPreview: $("attachmentPreview"),
        attachmentPreviewInfo: $("attachmentPreviewInfo"),
        cancelAttachment: $("cancelAttachment")
    };

    const EMOJIS = [
        "😀", "😂", "😍", "🥰", "😊", "😎", "😭", "😡",
        "❤️", "🔥", "👍", "👏", "🎉", "🙏", "💯", "🤝",
        "😇", "🤔", "😘", "🤣", "🙌", "💪", "✨", "😉"
    ];

    const REACTIONS = ["❤️", "😂", "👍", "😮", "😢", "🔥"];

    const MAX_FILE_SIZE = 2 * 1024 * 1024;

    function userId(user) {
        return String(user.id || user.userId || user.email || "");
    }

    function userName(user) {
        return user.name || user.fullName || user.full_name ||
            user.username || user.email || "Unknown User";
    }

    function getUsers() {
        try {
            const users = JSON.parse(localStorage.getItem("nextchat_users")) || [];
            return Array.isArray(users) ? users : [];
        } catch {
            return [];
        }
    }

    function saveUsers(users) {
        localStorage.setItem("nextchat_users", JSON.stringify(users));
    }

    function conversationKey(user) {
        const ids = [userId(currentUser), userId(user)].sort();

        return "nextchat_messages_" +
            encodeURIComponent(ids[0]) + "_" +
            encodeURIComponent(ids[1]);
    }

    function getMessages(user) {
        if (!user) return [];

        try {
            const data = JSON.parse(
                localStorage.getItem(conversationKey(user))
            ) || [];

            return Array.isArray(data) ? data : [];
        } catch {
            return [];
        }
    }

    function saveMessages(user, messages) {
        if (!user) return;

        try {
            localStorage.setItem(
                conversationKey(user),
                JSON.stringify(messages)
            );
        } catch (error) {
            console.error(error);
            alert("Storage is full. Please delete some old attachments or messages.");
        }
    }

    function initials(name) {
        return String(name || "U").trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(part => part[0])
            .join("")
            .toUpperCase();
    }

    function setAvatar(element, user) {
        element.replaceChildren();

        if (user.profilePicture?.startsWith("data:image/")) {
            const img = document.createElement("img");
            img.src = user.profilePicture;
            img.alt = userName(user);
            element.appendChild(img);
        } else {
            element.textContent = initials(userName(user));
        }
    }

    function formatTime(value) {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "";

        const today = new Date();

        if (date.toDateString() === today.toDateString()) {
            return date.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit"
            });
        }

        return date.toLocaleDateString([], {
            day: "2-digit",
            month: "short"
        });
    }

    function formatSize(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    function contacts() {
        const myId = userId(currentUser);

        return getUsers().filter(user =>
            userId(user) && userId(user) !== myId
        );
    }

    function unreadCount(messages) {
        const myId = userId(currentUser);

        return messages.filter(message => {
            const readBy = Array.isArray(message.readBy)
                ? message.readBy : [];

            return message.senderId !== myId &&
                !readBy.includes(myId);
        }).length;
    }

    function markAsRead(user) {
        const messages = getMessages(user);
        const myId = userId(currentUser);
        let changed = false;

        messages.forEach(message => {
            if (message.senderId === myId) return;

            if (!Array.isArray(message.readBy)) message.readBy = [];

            if (!message.readBy.includes(myId)) {
                message.readBy.push(myId);
                changed = true;
            }
        });

        if (changed) saveMessages(user, messages);
    }

    function messagePreview(message) {
        if (!message) return "Start a conversation";
        if (message.attachment) {
            return message.attachment.kind === "image"
                ? "📷 Photo"
                : "📎 " + message.attachment.name;
        }
        return message.text || "";
    }

    function renderProfile() {
        el.profileName.textContent = userName(currentUser);
        setAvatar(el.profileAvatar, currentUser);
    }

    function renderContacts() {
        const query = el.searchChats.value.trim().toLowerCase();
        const list = contacts();

        el.contactCount.textContent =
            `${list.length} contact${list.length === 1 ? "" : "s"}`;

        const sorted = list.map(user => {
            const messages = getMessages(user);
            const last = [...messages].sort(
                (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
            )[0];

            return { user, last, unread: unreadCount(messages) };
        }).sort((a, b) =>
            new Date(b.last?.createdAt || 0) -
            new Date(a.last?.createdAt || 0)
        );

        const filtered = sorted.filter(item =>
            userName(item.user).toLowerCase().includes(query) ||
            String(item.user.email || "").toLowerCase().includes(query)
        );

        el.chatList.replaceChildren();

        if (!filtered.length) {
            const empty = document.createElement("p");
            empty.className = "empty-chat";
            empty.textContent = query
                ? "No contacts found."
                : "No other registered users yet.";
            el.chatList.appendChild(empty);
            return;
        }

        filtered.forEach(item => {
            const { user, last, unread } = item;

            const button = document.createElement("button");
            button.type = "button";
            button.className = "contact-item";

            if (selectedUser && userId(selectedUser) === userId(user)) {
                button.classList.add("active");
            }

            const avatar = document.createElement("div");
            avatar.className = "avatar";
            setAvatar(avatar, user);

            const info = document.createElement("div");
            info.className = "contact-info";

            const top = document.createElement("div");
            top.className = "contact-topline";

            const name = document.createElement("h3");
            name.textContent = userName(user);

            const time = document.createElement("span");
            time.className = "contact-time";
            time.textContent = last ? formatTime(last.createdAt) : "";

            top.append(name, time);

            const bottom = document.createElement("div");
            bottom.className = "contact-bottomline";

            const preview = document.createElement("p");
            preview.className = "contact-preview";
            preview.textContent = last
                ? (last.senderId === userId(currentUser) ? "You: " : "") +
                    messagePreview(last)
                : "Start a conversation";

            bottom.appendChild(preview);

            if (unread > 0) {
                const badge = document.createElement("span");
                badge.className = "unread-badge";
                badge.textContent = unread > 99 ? "99+" : unread;
                bottom.appendChild(badge);
            }

            info.append(top, bottom);
            button.append(avatar, info);
            button.addEventListener("click", () => openConversation(user));

            el.chatList.appendChild(button);
        });
    }

    function openConversation(user) {
        selectedUser = user;
        replyToMessage = null;
        openReactionPickerId = null;
        pendingAttachment = null;

        markAsRead(user);

        el.chatPlaceholder.hidden = true;
        el.conversation.hidden = false;
        el.contactName.textContent = userName(user);
        el.contactEmail.textContent = user.email || "NextChat contact";

        setAvatar(el.contactAvatar, user);

        el.messageSearchInput.value = "";
        el.messageSearchBar.hidden = true;
        el.emojiPicker.hidden = true;

        updateReplyPreview();
        updateAttachmentPreview();
        renderMessages();
        renderContacts();

        el.messageInput.focus();
    }

    function getReplyAuthor(message) {
        return message.senderId === userId(currentUser)
            ? "You"
            : userName(selectedUser);
    }

    function updateReplyPreview() {
        if (!replyToMessage) {
            el.replyPreview.hidden = true;
            return;
        }

        el.replyPreview.hidden = false;
        el.replyToName.textContent = getReplyAuthor(replyToMessage);
        el.replyToText.textContent = replyToMessage.text ||
            (replyToMessage.attachment?.kind === "image" ? "Photo" : "Attachment");
    }

    function cancelReply() {
        replyToMessage = null;
        updateReplyPreview();
    }

    function setReply(message) {
        replyToMessage = message;
        updateReplyPreview();
        el.messageInput.focus();
    }

    function updateAttachmentPreview() {
        el.attachmentPreviewInfo.replaceChildren();

        if (!pendingAttachment) {
            el.attachmentPreview.hidden = true;
            return;
        }

        el.attachmentPreview.hidden = false;

        const icon = document.createElement("span");
        icon.textContent = pendingAttachment.kind === "image" ? "🖼️" : "📄";

        const details = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = pendingAttachment.name;

        const size = document.createElement("span");
        size.textContent = formatSize(pendingAttachment.size);

        details.append(name, size);
        el.attachmentPreviewInfo.append(icon, details);
    }

    function renderAttachment(message, bubble) {
        const attachment = message.attachment;
        if (!attachment) return;

        if (attachment.kind === "image") {
            const link = document.createElement("a");
            link.href = attachment.data;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.className = "message-attachment";

            const img = document.createElement("img");
            img.src = attachment.data;
            img.alt = attachment.name || "Shared image";
            img.loading = "lazy";

            link.appendChild(img);
            bubble.appendChild(link);
            return;
        }

        const card = document.createElement("div");
        card.className = "file-card";

        const icon = document.createElement("div");
        icon.className = "file-icon";
        icon.textContent = "📄";

        const info = document.createElement("div");
        info.className = "file-info";

        const name = document.createElement("strong");
        name.textContent = attachment.name;

        const size = document.createElement("span");
        size.textContent = formatSize(attachment.size);

        info.append(name, size);

        const download = document.createElement("a");
        download.className = "file-download";
        download.href = attachment.data;
        download.download = attachment.name;
        download.textContent = "⬇";
        download.title = "Download file";

        card.append(icon, info, download);
        bubble.appendChild(card);
    }

    function renderMessages() {
        if (!selectedUser) return;

        const messages = getMessages(selectedUser);
        const myId = userId(currentUser);
        const query = el.messageSearchInput.value.trim().toLowerCase();

        el.messages.replaceChildren();

        const matches = query
            ? messages.filter(message =>
                String(message.text || "").toLowerCase().includes(query) ||
                String(message.attachment?.name || "").toLowerCase().includes(query)
            )
            : messages;

        el.searchResultCount.textContent = query
            ? `${matches.length} result${matches.length === 1 ? "" : "s"}`
            : "";

        if (!matches.length) {
            const empty = document.createElement("div");
            empty.className = "empty-chat";
            empty.textContent = query
                ? "No matching messages found."
                : "No messages yet. Say hello!";
            el.messages.appendChild(empty);
            return;
        }

        matches.forEach(message => {
            const sent = message.senderId === myId;

            const row = document.createElement("div");
            row.className = "message-row" + (sent ? " sent" : "");

            if (query) row.classList.add("search-match");

            const bubble = document.createElement("div");
            bubble.className = "message-bubble";

            if (message.replyTo) {
                const quote = document.createElement("div");
                quote.className = "reply-quote";

                const author = document.createElement("strong");
                author.textContent = message.replyTo.senderName || "Message";

                const quotedText = document.createElement("p");
                quotedText.textContent = message.replyTo.text || "Attachment";

                quote.append(author, quotedText);
                bubble.appendChild(quote);
            }

            if (message.text) {
                const text = document.createElement("span");
                text.textContent = message.text;
                bubble.appendChild(text);
            }

            if (message.attachment) {
                renderAttachment(message, bubble);
            }

            const meta = document.createElement("div");
            meta.className = "message-meta";

            const time = document.createElement("span");
            time.textContent = formatTime(message.createdAt);
            meta.appendChild(time);

            if (sent) {
                const status = document.createElement("span");
                status.className = "message-status";

                const readBy = Array.isArray(message.readBy) ? message.readBy : [];
                const read = readBy.includes(userId(selectedUser));

                status.textContent = read ? "✓✓" : "✓";
                if (read) status.classList.add("read");
                status.title = read ? "Read" : "Sent";

                meta.appendChild(status);
            }

            row.append(bubble, meta);

            const reactions = document.createElement("div");
            reactions.className = "message-reactions";

            Object.entries(message.reactions || {}).forEach(([emoji, users]) => {
                if (!Array.isArray(users) || users.length === 0) return;

                const chip = document.createElement("button");
                chip.type = "button";
                chip.className = "reaction-chip";

                if (users.includes(myId)) chip.classList.add("mine");

                chip.textContent = `${emoji} ${users.length}`;
                chip.addEventListener("click", () => toggleReaction(message.id, emoji));

                reactions.appendChild(chip);
            });

            if (reactions.childElementCount) row.appendChild(reactions);

            const actions = document.createElement("div");
            actions.className = "message-actions";

            const replyButton = document.createElement("button");
            replyButton.type = "button";
            replyButton.className = "message-action-button";
            replyButton.textContent = "↩ Reply";
            replyButton.addEventListener("click", () => setReply(message));

            const reactionButton = document.createElement("button");
            reactionButton.type = "button";
            reactionButton.className = "message-action-button";
            reactionButton.textContent = "☺ React";

            reactionButton.addEventListener("click", () => {
                openReactionPickerId =
                    openReactionPickerId === message.id ? null : message.id;
                renderMessages();
            });

            actions.append(replyButton, reactionButton);

            if (sent) {
                const deleteButton = document.createElement("button");
                deleteButton.type = "button";
                deleteButton.className = "message-action-button";
                deleteButton.textContent = "Delete";
                deleteButton.addEventListener("click", () => deleteMessage(message.id));
                actions.appendChild(deleteButton);
            }

            row.appendChild(actions);

            if (openReactionPickerId === message.id) {
                const picker = document.createElement("div");
                picker.className = "reaction-picker";

                REACTIONS.forEach(emoji => {
                    const button = document.createElement("button");
                    button.type = "button";
                    button.textContent = emoji;
                    button.addEventListener("click", () => toggleReaction(message.id, emoji));
                    picker.appendChild(button);
                });

                row.appendChild(picker);
            }

            el.messages.appendChild(row);
        });

        if (!query) el.messages.scrollTop = el.messages.scrollHeight;
    }

    function sendMessage(event) {
        event.preventDefault();

        if (!selectedUser) return;

        const text = el.messageInput.value.trim();

        if (!text && !pendingAttachment) return;

        const messages = getMessages(selectedUser);

        const newMessage = {
            id: window.crypto?.randomUUID
                ? window.crypto.randomUUID()
                : String(Date.now()) + Math.random().toString(16).slice(2),
            senderId: userId(currentUser),
            text,
            createdAt: new Date().toISOString(),
            readBy: [],
            reactions: {},
            attachment: pendingAttachment,
            replyTo: replyToMessage ? {
                id: replyToMessage.id,
                senderId: replyToMessage.senderId,
                senderName: getReplyAuthor(replyToMessage),
                text: replyToMessage.text || messagePreview(replyToMessage)
            } : null
        };

        messages.push(newMessage);

        try {
            localStorage.setItem(conversationKey(selectedUser), JSON.stringify(messages));
        } catch (error) {
            alert("Unable to save this message. Browser storage may be full. Delete old attachments and try again.");
            return;
        }

        el.messageInput.value = "";
        el.messageInput.style.height = "auto";
        pendingAttachment = null;
        replyToMessage = null;
        openReactionPickerId = null;

        updateReplyPreview();
        updateAttachmentPreview();
        renderMessages();
        renderContacts();
    }

    function toggleReaction(messageId, emoji) {
        const messages = getMessages(selectedUser);
        const message = messages.find(item => item.id === messageId);

        if (!message) return;

        if (!message.reactions || typeof message.reactions !== "object") {
            message.reactions = {};
        }

        const myId = userId(currentUser);

        Object.keys(message.reactions).forEach(existingEmoji => {
            const users = message.reactions[existingEmoji];

            if (Array.isArray(users)) {
                message.reactions[existingEmoji] =
                    users.filter(id => id !== myId);
            }

            if (message.reactions[existingEmoji]?.length === 0) {
                delete message.reactions[existingEmoji];
            }
        });

        const alreadyReacted =
            Array.isArray(message.reactions[emoji]) &&
            message.reactions[emoji].includes(myId);

        if (!alreadyReacted) {
            if (!Array.isArray(message.reactions[emoji])) {
                message.reactions[emoji] = [];
            }
            message.reactions[emoji].push(myId);
        }

        saveMessages(selectedUser, messages);
        openReactionPickerId = null;
        renderMessages();
    }

    function deleteMessage(id) {
        if (!confirm("Are you sure you want to delete this message?")) return;

        const messages = getMessages(selectedUser);

        const updated = messages.filter(message =>
            !(message.id === id && message.senderId === userId(currentUser))
        );

        saveMessages(selectedUser, updated);

        if (replyToMessage?.id === id) {
            replyToMessage = null;
            updateReplyPreview();
        }

        renderMessages();
        renderContacts();
    }

    function clearConversation() {
        if (!selectedUser) return;

        if (!confirm("Are you sure you want to clear this conversation?")) return;

        saveMessages(selectedUser, []);
        replyToMessage = null;
        pendingAttachment = null;
        openReactionPickerId = null;

        updateReplyPreview();
        updateAttachmentPreview();
        renderMessages();
        renderContacts();
    }

    function renderEmojiPicker() {
        el.emojiPicker.replaceChildren();

        EMOJIS.forEach(emoji => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "emoji-option";
            button.textContent = emoji;

            button.addEventListener("click", () => {
                const input = el.messageInput;
                const start = input.selectionStart ?? input.value.length;
                const end = input.selectionEnd ?? input.value.length;

                input.value = input.value.slice(0, start) +
                    emoji + input.value.slice(end);

                const cursor = start + emoji.length;
                input.focus();
                input.setSelectionRange(cursor, cursor);
            });

            el.emojiPicker.appendChild(button);
        });
    }

    // Attachment selection and validation.

    function selectAttachment(event) {
        const file = event.target.files[0];
        if (!file) return;

        if (file.size > MAX_FILE_SIZE) {
            alert("Please choose a file smaller than 2 MB.");
            event.target.value = "";
            return;
        }

        const isImage = file.type.startsWith("image/");

        const allowedTypes = [
            "image/jpeg", "image/png", "image/gif", "image/webp",
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "text/plain",
            "text/csv",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "application/zip"
        ];

        if (!isImage && !allowedTypes.includes(file.type)) {
            alert("This file type is not supported.");
            event.target.value = "";
            return;
        }

        const reader = new FileReader();

        reader.onload = () => {
            pendingAttachment = {
                name: file.name,
                type: file.type || "application/octet-stream",
                size: file.size,
                kind: isImage ? "image" : "file",
                data: reader.result
            };

            updateAttachmentPreview();
        };

        reader.onerror = () => {
            alert("Unable to read this file. Please try again.");
        };

        reader.readAsDataURL(file);
    }

    function cancelAttachment() {
        pendingAttachment = null;
        el.attachmentInput.value = "";
        updateAttachmentPreview();
    }

    // Profile management.

    function updateProfilePreview(picture) {
        el.profilePreview.replaceChildren();

        if (picture?.startsWith("data:image/")) {
            const img = document.createElement("img");
            img.src = picture;
            img.alt = "Profile preview";
            el.profilePreview.appendChild(img);
        } else {
            el.profilePreview.textContent =
                initials(el.profileDisplayName.value || userName(currentUser));
        }
    }

    function openProfileModal() {
        newProfilePicture = currentUser.profilePicture || "";
        el.profileDisplayName.value = userName(currentUser);
        el.profileEmail.value = currentUser.email || "";
        updateProfilePreview(newProfilePicture);
        el.profileModal.hidden = false;
    }

    function closeProfileModal() {
        el.profileModal.hidden = true;
        el.profileImageInput.value = "";
    }

    function saveProfile(event) {
        event.preventDefault();

        const name = el.profileDisplayName.value.trim();

        if (!name) {
            alert("Please enter your display name.");
            return;
        }

        const myId = userId(currentUser);

        const updatedUsers = getUsers().map(user => {
            if (userId(user) !== myId) return user;

            return {
                ...user,
                name,
                profilePicture: newProfilePicture
            };
        });

        saveUsers(updatedUsers);

        currentUser = updatedUsers.find(user =>
            userId(user) === myId
        ) || { ...currentUser, name, profilePicture: newProfilePicture };

        renderProfile();
        renderContacts();
        closeProfileModal();

        alert("Your profile has been updated!");
    }

    function uploadProfileImage(event) {
        const file = event.target.files[0];
        if (!file) return;

        const allowed = ["image/jpeg", "image/png", "image/webp"];

        if (!allowed.includes(file.type)) {
            alert("Please select a JPG, PNG, or WebP image.");
            event.target.value = "";
            return;
        }

        if (file.size > 1.5 * 1024 * 1024) {
            alert("Please choose an image smaller than 1.5 MB.");
            event.target.value = "";
            return;
        }

        const reader = new FileReader();

        reader.onload = () => {
            newProfilePicture = reader.result;
            updateProfilePreview(newProfilePicture);
        };

        reader.readAsDataURL(file);
    }

    // Event listeners.

    el.messageForm.addEventListener("submit", sendMessage);
    el.searchChats.addEventListener("input", renderContacts);
    el.clearChatButton.addEventListener("click", clearConversation);

    el.emojiButton.addEventListener("click", () => {
        el.emojiPicker.hidden = !el.emojiPicker.hidden;
    });

    el.attachButton.addEventListener("click", () => {
        el.attachmentInput.click();
    });

    el.attachmentInput.addEventListener("change", selectAttachment);
    el.cancelAttachment.addEventListener("click", cancelAttachment);

    el.messageInput.addEventListener("input", () => {
        el.messageInput.style.height = "auto";
        el.messageInput.style.height =
            Math.min(el.messageInput.scrollHeight, 110) + "px";
    });

    el.toggleMessageSearch.addEventListener("click", () => {
        el.messageSearchBar.hidden = !el.messageSearchBar.hidden;

        if (el.messageSearchBar.hidden) {
            el.messageSearchInput.value = "";
            renderMessages();
        } else {
            el.messageSearchInput.focus();
        }
    });

    el.messageSearchInput.addEventListener("input", renderMessages);

    el.closeMessageSearch.addEventListener("click", () => {
        el.messageSearchInput.value = "";
        el.messageSearchBar.hidden = true;
        renderMessages();
    });

    el.cancelReply.addEventListener("click", cancelReply);

    el.editProfileButton.addEventListener("click", openProfileModal);
    el.closeProfileModal.addEventListener("click", closeProfileModal);
    el.cancelProfileButton.addEventListener("click", closeProfileModal);

    el.profileForm.addEventListener("submit", saveProfile);
    el.profileImageInput.addEventListener("change", uploadProfileImage);

    el.removePictureButton.addEventListener("click", () => {
        newProfilePicture = "";
        el.profileImageInput.value = "";
        updateProfilePreview("");
    });

    el.profileDisplayName.addEventListener("input", () => {
        if (!newProfilePicture) updateProfilePreview("");
    });

    el.profileModal.addEventListener("click", event => {
        if (event.target === el.profileModal) closeProfileModal();
    });

    el.logoutButton.addEventListener("click", () => {
        if (!confirm("Are you sure you want to log out?")) return;

        if (typeof auth.logout === "function") {
            auth.logout();
        } else {
            window.location.href = "login.html";
        }
    });

    document.addEventListener("click", event => {
        if (!el.emojiPicker.contains(event.target) &&
            event.target !== el.emojiButton) {
            el.emojiPicker.hidden = true;
        }
    });

    window.addEventListener("storage", event => {
        if (
            event.key === "nextchat_users" ||
            (event.key && event.key.startsWith("nextchat_messages_"))
        ) {
            renderContacts();

            if (selectedUser) {
                const updated = contacts().find(
                    user => userId(user) === userId(selectedUser)
                );

                if (updated) {
                    selectedUser = updated;
                    markAsRead(updated);
                    renderMessages();
                    renderContacts();
                }
            }
        }
    });

    // Initial setup.

    renderEmojiPicker();
    renderProfile();
    renderContacts();
});
