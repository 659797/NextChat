
// ======================================
// NEXTCHAT AUTHENTICATION SYSTEM
// ======================================

// Storage keys
const USERS_KEY = "nextchat_users";
const SESSION_KEY = "nextchat_session";

// Get registered users
function getUsers() {
    try {
        return JSON.parse(localStorage.getItem(USERS_KEY)) || [];
    } catch {
        return [];
    }
}

// Save registered users
function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

// Get currently logged-in user
function getCurrentUser() {
    const session =
        localStorage.getItem(SESSION_KEY) ||
        sessionStorage.getItem(SESSION_KEY);

    if (!session) return null;

    try {
        const sessionData = JSON.parse(session);
        return getUsers().find(user => user.id === sessionData.userId) || null;
    } catch {
        return null;
    }
}

// Generate a secure random salt
function generateSalt() {
    const salt = crypto.getRandomValues(new Uint8Array(16));

    return Array.from(salt)
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}

// Derive password hash using PBKDF2
async function hashPassword(password, saltHex) {
    if (!crypto.subtle) {
        throw new Error("Secure browser context required. Run NextChat using localhost.");
    }

    const salt = new Uint8Array(
        saltHex.match(/.{2}/g).map(byte => parseInt(byte, 16))
    );

    const encoder = new TextEncoder();

    const keyMaterial = await crypto.subtle.importKey(
        "raw",
        encoder.encode(password),
        "PBKDF2",
        false,
        ["deriveBits"]
    );

    const derivedBits = await crypto.subtle.deriveBits(
        {
            name: "PBKDF2",
            salt: salt,
            iterations: 310000,
            hash: "SHA-256"
        },
        keyMaterial,
        256
    );

    return Array.from(new Uint8Array(derivedBits))
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}

// Display form messages
function showMessage(element, message, type) {
    if (!element) return;

    element.textContent = message;
    element.className = "form-message " + type;
}

// Create a login session
function createSession(user, rememberMe) {

    const sessionData = {
        userId: user.id,
        loginTime: Date.now()
    };

    // Remove previous sessions
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);

    if (rememberMe) {
        localStorage.setItem(
            SESSION_KEY,
            JSON.stringify(sessionData)
        );
    } else {
        sessionStorage.setItem(
            SESSION_KEY,
            JSON.stringify(sessionData)
        );
    }
}

// Logout
function logout() {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);

    window.location.replace("login.html");
}

// Protect the dashboard
function protectPage() {
    const currentUser = getCurrentUser();

    if (!currentUser) {
        window.location.replace("login.html");
        return null;
    }

    return currentUser;
}

// Show and hide passwords
document.querySelectorAll(".toggle-password").forEach(button => {

    button.addEventListener("click", () => {

        const target = document.getElementById(
            button.dataset.target
        );

        if (!target) return;

        const icon = button.querySelector("i");

        if (target.type === "password") {
            target.type = "text";
            icon.classList.remove("fa-eye");
            icon.classList.add("fa-eye-slash");
        } else {
            target.type = "password";
            icon.classList.remove("fa-eye-slash");
            icon.classList.add("fa-eye");
        }
    });

});

// ======================================
// REGISTRATION
// ======================================

const registerForm = document.getElementById("registerForm");

if (registerForm) {

    // If already logged in, go to dashboard
    if (getCurrentUser()) {
        window.location.replace("index.html");
    }

    registerForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const name = document.getElementById("registerName")
            .value.trim();

        const email = document.getElementById("registerEmail")
            .value.trim().toLowerCase();

        const password = document.getElementById("registerPassword")
            .value;

        const confirmPassword = document.getElementById("confirmPassword")
            .value;

        const message = document.getElementById("registerMessage");
        const submitButton = registerForm.querySelector(".auth-button");

        // Validate name
        if (name.length < 2) {
            showMessage(message, "Please enter a valid full name.", "error");
            return;
        }

        // Validate email
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(email)) {
            showMessage(message, "Please enter a valid email address.", "error");
            return;
        }

        // Validate password
        if (password.length < 8) {
            showMessage(message, "Password must contain at least 8 characters.", "error");
            return;
        }

        // Confirm password
        if (password !== confirmPassword) {
            showMessage(message, "Passwords do not match.", "error");
            return;
        }

        // Check existing users
        const users = getUsers();

        const existingUser = users.find(user => user.email === email);

        if (existingUser) {
            showMessage(message, "An account with this email already exists.", "error");
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Creating account...";

        try {

            const salt = generateSalt();
            const passwordHash = await hashPassword(password, salt);

            const newUser = {
                id: crypto.randomUUID(),
                name: name,
                email: email,
                passwordHash: passwordHash,
                salt: salt,
                createdAt: new Date().toISOString()
            };

            users.push(newUser);

            saveUsers(users);

            showMessage(
                message,
                "Account created successfully! Redirecting to login...",
                "success"
            );

            registerForm.reset();

            setTimeout(() => {
                window.location.href = "login.html";
            }, 1200);

        } catch (error) {

            showMessage(
                message,
                error.message || "Unable to create account.",
                "error"
            );

            submitButton.disabled = false;
            submitButton.innerHTML =
                'Create Account <i class="fa-solid fa-arrow-right"></i>';
        }

    });

}

// ======================================
// LOGIN
// ======================================

const loginForm = document.getElementById("loginForm");

if (loginForm) {

    if (getCurrentUser()) {
        window.location.replace("index.html");
    }

    loginForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const email = document.getElementById("loginEmail")
            .value.trim().toLowerCase();

        const password = document.getElementById("loginPassword")
            .value;

        const rememberMe = document.getElementById("rememberMe")
            .checked;

        const message = document.getElementById("loginMessage");
        const submitButton = loginForm.querySelector(".auth-button");

        if (!email || !password) {
            showMessage(message, "Please enter your email and password.", "error");
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Signing in...";

        try {

            const users = getUsers();

            const user = users.find(account => account.email === email);

            if (!user) {
                showMessage(message, "No account found with this email.", "error");
                return;
            }

            const enteredHash = await hashPassword(
                password,
                user.salt
            );

            if (enteredHash !== user.passwordHash) {
                showMessage(message, "Incorrect password. Please try again.", "error");
                return;
            }

            createSession(user, rememberMe);

            showMessage(
                message,
                "Login successful! Welcome to NextChat.",
                "success"
            );

            setTimeout(() => {
                window.location.href = "index.html";
            }, 700);

        } catch (error) {

            showMessage(
                message,
                error.message || "Something went wrong. Please try again.",
                "error"
            );

        } finally {

            submitButton.disabled = false;
            submitButton.innerHTML =
                'Sign In <i class="fa-solid fa-arrow-right"></i>';

        }

    });

}

// ======================================
// GLOBAL AUTHENTICATION HELPERS
// ======================================

window.NextChatAuth = {
    getCurrentUser,
    protectPage,
    logout
};
