```javascript
// =============================================
// GateTrack - Reviewer Dashboard (MySQL Version)
// File: js/reviewer.js
// =============================================

document.addEventListener("DOMContentLoaded", function () {
    initializeReviewerDashboard();
});


// ---------------------------------------------
// INITIALIZE
// ---------------------------------------------

async function initializeReviewerDashboard() {
    if (typeof apiRequest !== "function") {
        console.error("api.js must be loaded before reviewer.js");
        return;
    }

    if (typeof requireRole !== "function") {
        console.error("requireRole() is missing.");
        return;
    }

    if (!requireRole("reviewer")) {
        return;
    }

    await loadReviewerDashboard();
}


// ---------------------------------------------
// LOAD REVIEWER DASHBOARD
// ---------------------------------------------

async function loadReviewerDashboard() {
    const app = document.getElementById("app");

    try {
        if (app) app.textContent = "Loading assigned submissions...";

        const data = await apiRequest("/dashboard");

        if (!data || typeof data !== "object") {
            throw new Error("Invalid dashboard response.");
        }

        renderReviewerDashboard(data);

    } catch (error) {
        console.error("Reviewer dashboard error:", error);

        if (app) {
            app.textContent = "Unable to load dashboard: " + error.message;
        }
    }
}


// ---------------------------------------------
// DISPLAY REVIEWER DASHBOARD
// ---------------------------------------------

function renderReviewerDashboard(data) {
    const app = document.getElementById("app");

    if (!app) {
        console.error("Element with id 'app' was not found.");
        return;
    }

    const submissions = Array.isArray(data.submissions)
        ? data.submissions
        : [];

    app.replaceChildren();

    const heading = document.createElement("h2");
    heading.textContent = "Reviewer Dashboard";

    const summary = document.createElement("p");
    summary.textContent =
        "Total assigned submissions: " + submissions.length;

    app.append(heading, summary);

    if (submissions.length === 0) {
        const empty = document.createElement("p");
        empty.textContent = "No submissions assigned to you yet.";
        app.appendChild(empty);
        return;
    }

    submissions.forEach(function (submission) {
        app.appendChild(createReviewerCard(submission));
    });
}


// ---------------------------------------------
// CREATE SUBMISSION CARD
// ---------------------------------------------

function createReviewerCard(submission) {
    const card = document.createElement("section");
    card.className = "card";

    const heading = document.createElement("h3");
    heading.textContent =
        (submission.team_name || "Team") +
        " - " +
        (submission.gate || "Gate");

    const description = document.createElement("p");
    description.textContent =
        submission.description || "No description available.";

    const guideStatus = document.createElement("p");
    guideStatus.textContent =
        "Guide Status: " +
        (submission.guide_status || submission.status || "Pending");

    const reviewerStatus = document.createElement("p");
    reviewerStatus.textContent =
        "Reviewer Status: " +
        (submission.reviewer_status || "Pending");

    card.append(
        heading,
        description,
        guideStatus,
        reviewerStatus
    );

    if (submission.guide_status === "approved" ||
        submission.status === "approved") {

        const evaluateLink = document.createElement("a");
        evaluateLink.href =
            "review-sheet.html?submissionId=" +
            encodeURIComponent(submission.id);

        evaluateLink.className = "btn";
        evaluateLink.textContent = "Evaluate Submission";

        card.appendChild(evaluateLink);

    } else {
        const waiting = document.createElement("p");
        waiting.textContent =
            "Evaluation is available after guide approval.";

        card.appendChild(waiting);
    }

    return card;
}


// ---------------------------------------------
// LOGOUT
// ---------------------------------------------

function reviewerLogout() {
    if (typeof logout === "function") {
        logout();
    } else {
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");
        window.location.href = "login.html";
    }
}


// =============================================
// END OF REVIEWER.JS
// =============================================
```