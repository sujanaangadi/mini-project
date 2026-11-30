```javascript
// =============================================
// GateTrack - Guide Dashboard (MySQL Version)
// File: js/guide.js
// =============================================

document.addEventListener("DOMContentLoaded", function () {
    initializeGuideDashboard();
});


// ---------------------------------------------
// INITIALIZE DASHBOARD
// ---------------------------------------------

async function initializeGuideDashboard() {
    if (typeof apiRequest !== "function") {
        console.error("api.js must be loaded before guide.js");
        return;
    }

    if (typeof requireRole !== "function") {
        console.error("api.js must provide requireRole()");
        return;
    }

    if (!requireRole("guide")) {
        return;
    }

    await loadGuideDashboard();
}


// ---------------------------------------------
// LOAD DASHBOARD DATA
// ---------------------------------------------

async function loadGuideDashboard() {
    const app = document.getElementById("app");
    const message = document.getElementById("guideMessage");

    try {
        if (message) message.textContent = "Loading submissions...";

        const data = await apiRequest("/dashboard");

        if (!data || typeof data !== "object") {
            throw new Error("Invalid dashboard response.");
        }

        renderGuideDashboard(data);

        if (message) {
            message.textContent = "Dashboard loaded successfully.";
        }
    } catch (error) {
        console.error("Guide dashboard error:", error);

        if (app) {
            app.textContent = "Unable to load dashboard: " + error.message;
        }

        if (message) message.textContent = error.message;
    }
}


// ---------------------------------------------
// RENDER DASHBOARD
// ---------------------------------------------

function renderGuideDashboard(data) {
    const app = document.getElementById("app");
    if (!app) {
        console.error("Element with id 'app' not found in guide.html");
        return;
    }

    const submissions = Array.isArray(data.submissions)
        ? data.submissions
        : [];

    app.replaceChildren();

    const heading = document.createElement("h2");
    heading.textContent = "Guide Dashboard";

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
        app.appendChild(createSubmissionCard(submission));
    });
}


// ---------------------------------------------
// CREATE SUBMISSION CARD
// ---------------------------------------------

function createSubmissionCard(submission) {
    const card = document.createElement("section");
    card.className = "card";

    const title = document.createElement("h3");
    title.textContent =
        (submission.team_name || "Team") +
        " - " +
        (submission.gate || "Gate");

    const description = document.createElement("p");
    description.textContent =
        submission.description || "No description provided.";

    const submissionId = document.createElement("p");
    submissionId.textContent =
        "Submission ID: " + submission.id;

    const status = document.createElement("p");
    status.textContent =
        "Guide Status: " +
        (submission.guide_status || submission.status || "Pending");

    const commentLabel = document.createElement("label");
    commentLabel.textContent = "Guide feedback";

    const comment = document.createElement("textarea");
    comment.id = "guide-comment-" + submission.id;
    comment.placeholder = "Enter feedback or correction instructions...";
    comment.rows = 3;

    const buttons = document.createElement("div");
    buttons.className = "row";

    const approveButton = document.createElement("button");
    approveButton.type = "button";
    approveButton.className = "btn";
    approveButton.textContent = "Approve";

    approveButton.addEventListener("click", function () {
        submitGuideDecision(submission.id, "approved");
    });

    const correctionButton = document.createElement("button");
    correctionButton.type = "button";
    correctionButton.className = "btn";
    correctionButton.textContent = "Request Correction";

    correctionButton.addEventListener("click", function () {
        submitGuideDecision(submission.id, "correction_required");
    });

    buttons.append(approveButton, correctionButton);

    card.append(
        title,
        description,
        submissionId,
        status,
        commentLabel,
        comment,
        buttons
    );

    return card;
}


// ---------------------------------------------
// SUBMIT GUIDE DECISION
// ---------------------------------------------

async function submitGuideDecision(submissionId, decision) {
    const commentBox = document.getElementById(
        "guide-comment-" + submissionId
    );

    const comment = commentBox ? commentBox.value.trim() : "";

    if (decision === "correction_required" && !comment) {
        alert("Please enter the correction details.");
        return;
    }

    const confirmation =
        decision === "approved"
            ? "Do you want to approve this submission?"
            : "Do you want to request corrections?";

    if (!window.confirm(confirmation)) {
        return;
    }

    try {
        await apiRequest("/submissions/" + submissionId + "/decision", {
            method: "POST",
            body: JSON.stringify({
                decision: decision,
                comment: comment
            })
        });

        alert("Decision submitted successfully.");

        await loadGuideDashboard();
    } catch (error) {
        console.error("Decision submission error:", error);
        alert(error.message);
    }
}


// ---------------------------------------------
// LOGOUT
// ---------------------------------------------

function guideLogout() {
    if (typeof logout === "function") {
        logout();
    } else {
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");
        window.location.href = "login.html";
    }
}


// =============================================
// END OF GUIDE.JS
// =============================================
```