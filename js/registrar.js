```javascript
// =============================================
// GateTrack - Registrar Dashboard
// MySQL Version
// File: js/registrar.js
// =============================================

document.addEventListener("DOMContentLoaded", function () {
    initializeRegistrarDashboard();
});


// ---------------------------------------------
// INITIALIZE
// ---------------------------------------------

async function initializeRegistrarDashboard() {
    if (typeof apiRequest !== "function") {
        console.error("api.js must be loaded before registrar.js");
        return;
    }

    if (typeof requireRole !== "function") {
        console.error("requireRole() is missing.");
        return;
    }

    if (!requireRole("registrar")) {
        return;
    }

    await loadRegistrarDashboard();
}


// ---------------------------------------------
// LOAD DASHBOARD
// ---------------------------------------------

async function loadRegistrarDashboard() {
    const app = document.getElementById("app");

    try {
        if (app) {
            app.textContent = "Loading registrar dashboard...";
        }

        const data = await apiRequest("/dashboard");

        if (!data || typeof data !== "object") {
            throw new Error("Invalid dashboard response.");
        }

        renderRegistrarDashboard(data);

    } catch (error) {
        console.error("Registrar dashboard error:", error);

        if (app) {
            app.textContent =
                "Unable to load dashboard: " + error.message;
        }
    }
}


// ---------------------------------------------
// RENDER DASHBOARD
// ---------------------------------------------

function renderRegistrarDashboard(data) {
    const app = document.getElementById("app");

    if (!app) {
        console.error("Element with id 'app' not found.");
        return;
    }

    const submissions = Array.isArray(data.submissions)
        ? data.submissions
        : [];

    app.replaceChildren();

    const heading = document.createElement("h2");
    heading.textContent = "Registrar Dashboard";

    const summary = document.createElement("p");
    summary.textContent =
        "Total submissions: " + submissions.length;

    app.append(heading, summary);

    // Summary cards
    const stats = document.createElement("div");
    stats.className = "g2";

    const guideApproved = submissions.filter(function (item) {
        return item.guide_status === "approved" ||
            item.status === "approved";
    }).length;

    const reviewerCompleted = submissions.filter(function (item) {
        return item.reviewer_status === "completed" ||
            item.reviewer_status === "approved";
    }).length;

    stats.append(
        createRegistrarStat("Total Submissions", submissions.length),
        createRegistrarStat("Guide Approved", guideApproved),
        createRegistrarStat("Reviewer Completed", reviewerCompleted)
    );

    app.appendChild(stats);

    const listHeading = document.createElement("h3");
    listHeading.textContent = "Project Submission Records";
    app.appendChild(listHeading);

    if (submissions.length === 0) {
        const empty = document.createElement("p");
        empty.textContent = "No submission records available.";
        app.appendChild(empty);
        return;
    }

    // Submission table
    const wrapper = document.createElement("div");
    wrapper.className = "tw";

    const table = document.createElement("table");

    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");

    [
        "Submission ID",
        "Team",
        "Gate",
        "Guide Status",
        "Reviewer Status"
    ].forEach(function (headingText) {
        const th = document.createElement("th");
        th.textContent = headingText;
        headerRow.appendChild(th);
    });

    thead.appendChild(headerRow);

    const tbody = document.createElement("tbody");

    submissions.forEach(function (item) {
        const row = document.createElement("tr");

        const values = [
            item.id ?? "—",
            item.team_name || "—",
            item.gate || "—",
            item.guide_status || item.status || "Pending",
            item.reviewer_status || "Pending"
        ];

        values.forEach(function (value) {
            const cell = document.createElement("td");
            cell.textContent = String(value);
            row.appendChild(cell);
        });

        tbody.appendChild(row);
    });

    table.append(thead, tbody);
    wrapper.appendChild(table);
    app.appendChild(wrapper);
}


// ---------------------------------------------
// CREATE STATISTIC CARD
// ---------------------------------------------

function createRegistrarStat(label, value) {
    const card = document.createElement("div");
    card.className = "card";

    const title = document.createElement("p");
    title.textContent = label;

    const number = document.createElement("h2");
    number.textContent = String(value);

    card.append(title, number);

    return card;
}


// ---------------------------------------------
// LOGOUT
// ---------------------------------------------

function registrarLogout() {
    if (typeof logout === "function") {
        logout();
    } else {
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");
        window.location.href = "login.html";
    }
}


// =============================================
// END OF REGISTRAR.JS
// =============================================
```