// =============================================
// GateTrack - Common API Configuration
// Frontend API helper for Node.js + MySQL
// =============================================

const API_BASE_URL = "/api";

// ---------------------------------------------
// 1. GET AUTHENTICATION TOKEN
// ---------------------------------------------

function getToken() {
    return sessionStorage.getItem("token");
}

// ---------------------------------------------
// 2. SAVE LOGIN INFORMATION
// ---------------------------------------------

function saveAuth(token, user) {
    sessionStorage.setItem("token", token);
    sessionStorage.setItem("user", JSON.stringify(user));
}

// ---------------------------------------------
// 3. GET CURRENT LOGGED-IN USER
// ---------------------------------------------

function getCurrentUser() {
    const user = sessionStorage.getItem("user");

    if (!user) {
        return null;
    }

    try {
        return JSON.parse(user);
    } catch (error) {
        console.error("Unable to read user information:", error);
        return null;
    }
}

// ---------------------------------------------
// 4. LOGOUT
// ---------------------------------------------

function logout() {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");

    window.location.href = "login.html";
}

// ---------------------------------------------
// 5. COMMON API REQUEST FUNCTION
// ---------------------------------------------

async function apiRequest(endpoint, options = {}) {

    const headers = new Headers(options.headers || {});

    const token = getToken();

    if (token) {
        headers.set("Authorization", "Bearer " + token);
    }

    const isFormData =
        typeof FormData !== "undefined" &&
        options.body instanceof FormData;

    if (
        options.body &&
        !isFormData &&
        !headers.has("Content-Type")
    ) {
        headers.set("Content-Type", "application/json");
    }

    let response;

    try {
        response = await fetch(API_BASE_URL + endpoint, {
            ...options,
            headers: headers
        });
    } catch (error) {
        throw new Error(
            "Cannot connect to GateTrack server. Check whether the backend is running."
        );
    }

    let data;

    const contentType = response.headers.get("content-type") || "";

    try {
        if (contentType.includes("application/json")) {
            data = await response.json();
        } else {
            data = await response.text();
        }
    } catch (error) {
        throw new Error("Invalid response received from the server.");
    }

    if (!response.ok) {

        let errorMessage = "Request failed. Status: " + response.status;

        if (typeof data === "object" && data !== null) {
            errorMessage =
                data.message ||
                data.error ||
                errorMessage;
        } else if (typeof data === "string" && data.trim()) {
            errorMessage = data;
        }

        throw new Error(errorMessage);
    }

    return data;
}

// ---------------------------------------------
// 6. HTML ESCAPING FUNCTION
// ---------------------------------------------

function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, function(character) {

        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });
}

// ---------------------------------------------
// 7. CHECK LOGIN STATUS
// ---------------------------------------------

function requireLogin() {

    const token = getToken();

    if (!token) {
        window.location.href = "login.html";
        return false;
    }

    return true;
}

// ---------------------------------------------
// 8. CHECK USER ROLE
// ---------------------------------------------

function requireRole(...allowedRoles) {

    if (!requireLogin()) {
        return false;
    }

    const user = getCurrentUser();

    if (!user || !allowedRoles.includes(user.role)) {

        alert("You are not authorized to access this page.");

        window.location.href = "login.html";

        return false;
    }

    return true;
}

// ---------------------------------------------
// 9. GET LOGGED-IN USER ROLE
// ---------------------------------------------

function getUserRole() {

    const user = getCurrentUser();

    return user ? user.role : null;
}

// ---------------------------------------------
// 10. CHECK SERVER CONNECTION
// ---------------------------------------------

async function checkServerConnection() {

    try {

        const response = await fetch("/api/auth/guides");

        return response.ok;

    } catch (error) {

        console.error("Server connection failed:", error);

        return false;
    }
}

// =============================================
// END OF GATETRACK API CONFIGURATION
// =============================================
