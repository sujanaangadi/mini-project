```javascript
// =============================================
// GateTrack - Coordinator Dashboard
// MySQL Version
// File: js/coordinator.js
// =============================================

document.addEventListener("DOMContentLoaded", function () {
    initializeCoordinatorDashboard();
});


// ---------------------------------------------
// INITIALIZE
// ---------------------------------------------

async function initializeCoordinatorDashboard() {
    if (typeof apiRequest !== "function") {
        console.error("api.js must be loaded before coordinator.js");
        return;
    }

    if (!requireRole("coordinator")) {
        return;
    }

    await loadCoordinatorDashboard();
}


// ---------------------------------------------
// LOAD DASHBOARD
// ---------------------------------------------

async function loadCoordinatorDashboard() {
    const app = document.getElementById("app");

    try {
        if (app) {
            app.textContent = "Loading coordinator dashboard...";
        }

        const data = await apiRequest("/dashboard");

        if (!data || typeof data !== "object") {
            throw new Error("Invalid dashboard response.");
        }

        renderCoordinatorDashboard(data);

        await loadReviewers();

    } catch (error) {
        console.error("Coordinator dashboard error:", error);

        if (app) {
            app.textContent =
                "Unable to load dashboard: " + error.message;
        }
    }
}


// ---------------------------------------------
// RENDER DASHBOARD
// ---------------------------------------------

function renderCoordinatorDashboard(data) {
    const app = document.getElementById("app");

    if (!app) {
        console.error("Element with id 'app' not found.");
        return;
    }

    app.replaceChildren();

    const heading = document.createElement("h2");
    heading.textContent = "Coordinator Dashboard";

    const submissions = Array.isArray(data.submissions)
        ? data.submissions
        : [];

    const summary = document.createElement("p");
    summary.textContent =
        "Total submissions: " + submissions.length;

    app.append(heading, summary);

    const assignmentSection = document.createElement("section");
    assignmentSection.className = "card";

    const assignmentHeading = document.createElement("h3");
    assignmentHeading.textContent = "Assign Reviewer";

    const submissionLabel = document.createElement("label");
    submissionLabel.textContent = "Select Submission";

    const submissionSelect = document.createElement("select");
    submissionSelect.id = "coordinatorSubmission";

    const defaultSubmission = document.createElement("option");
    defaultSubmission.value = "";
    defaultSubmission.textContent = "Select a submission";
    submissionSelect.appendChild(defaultSubmission);

    submissions.forEach(function (item) {
        const option = document.createElement("option");
        option.value = item.id;
        option.textContent =
            (item.team_name || "Team") +
            " - " +
            (item.gate || "Gate") +
            " (ID: " + item.id + ")";

        submissionSelect.appendChild(option);
    });

    const reviewerLabel = document.createElement("label");
    reviewerLabel.textContent = "Select Reviewer";

    const reviewerSelect = document.createElement("select");
    reviewerSelect.id = "coordinatorReviewer";

    const defaultReviewer = document.createElement("option");
    defaultReviewer.value = "";
    defaultReviewer.textContent = "Loading reviewers...";
    reviewerSelect.appendChild(defaultReviewer);

    const assignButton = document.createElement("button");
    assignButton.type = "button";
    assignButton.className = "btn";
    assignButton.textContent = "Assign Reviewer";

    assignButton.addEventListener("click", assignReviewer);

    const message = document.createElement("p");
    message.id = "assignmentMessage";

    assignmentSection.append(
        assignmentHeading,
        submissionLabel,
        submissionSelect,
        reviewerLabel,
        reviewerSelect,
        assignButton,
        message
    );

    app.appendChild(assignmentSection);

    const listHeading = document.createElement("h3");
    listHeading.textContent = "Submissions Overview";
    app.appendChild(listHeading);

    if (submissions.length === 0) {
        const empty = document.createElement("p");
        empty.textContent = "No submissions available.";
        app.appendChild(empty);
        return;
    }

    submissions.forEach(function (item) {
        const card = document.createElement("div");
        card.className = "card";

        const title = document.createElement("h4");
        title.textContent =
            (item.team_name || "Team") +
            " - " +
            (item.gate || "Gate");

        const guideStatus = document.createElement("p");
        guideStatus.textContent =
            "Guide Status: " +
            (item.guide_status || item.status || "Pending");

        const reviewerStatus = document.createElement("p");
        reviewerStatus.textContent =
            "Reviewer Status: " +
            (item.reviewer_status || "Pending");

        card.append(title, guideStatus, reviewerStatus);
        app.appendChild(card);
    });
}


// ---------------------------------------------
// LOAD REVIEWERS
// ---------------------------------------------

async function loadReviewers() {
    const select = document.getElementById("coordinatorReviewer");

    if (!select) return;

    try {
        const data = await apiRequest("/reviewers");

        const reviewers = Array.isArray(data.reviewers)
            ? data.reviewers
            : [];

        select.replaceChildren();

        const defaultOption = document.createElement("option");
        defaultOption.value = "";
        defaultOption.textContent = "Select a reviewer";
        select.appendChild(defaultOption);

        reviewers.forEach(function (reviewer) {
            const option = document.createElement("option");
            option.value = reviewer.id;
            option.textContent = reviewer.name;
            select.appendChild(option);
        });

        if (reviewers.length === 0) {
            select.innerHTML =
                '<option value="">No reviewers available</option>';
        }

    } catch (error) {
        console.error("Reviewer loading error:", error);
        select.innerHTML =
            '<option value="">Unable to load reviewers</option>';
    }
}


// ---------------------------------------------
// ASSIGN REVIEWER
// ---------------------------------------------

async function assignReviewer() {
    const submissionSelect =
        document.getElementById("coordinatorSubmission");

    const reviewerSelect =
        document.getElementById("coordinatorReviewer");

    const message =
        document.getElementById("assignmentMessage");

    if (!submissionSelect || !reviewerSelect) {
        alert("Assignment form is unavailable.");
        return;
    }

    const submissionId = submissionSelect.value;
    const reviewerId = reviewerSelect.value;

    if (!submissionId || !reviewerId) {
        if (message) {
            message.textContent =
                "Please select both a submission and a reviewer.";
        }
        return;
    }

    if (!confirm("Confirm reviewer assignment?")) {
        return;
    }

    try {
        if (message) {
            message.textContent = "Assigning reviewer...";
        }

        await apiRequest("/reviewer-assignments", {
            method: "POST",
            body: JSON.stringify({
                submissionId: submissionId,
                reviewerId: reviewerId
            })
        });

        if (message) {
            message.textContent =
                "Reviewer assigned successfully.";
            message.className = "okm";
        }

        await loadCoordinatorDashboard();

    } catch (error) {
        console.error("Reviewer assignment error:", error);

        if (message) {
            message.textContent = error.message;
            message.className = "err";
        }
    }
}


// ---------------------------------------------
// LOGOUT
// ---------------------------------------------

function coordinatorLogout() {
    if (typeof logout === "function") {
        logout();
    } else {
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");
        window.location.href = "login.html";
    }
}


// =============================================
// END OF COORDINATOR.JS
// =============================================
```