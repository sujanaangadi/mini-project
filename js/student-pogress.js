```javascript
// =============================================
// GateTrack - Student Progress
// MySQL Version
// File: js/student-progress.js
// =============================================

document.addEventListener("DOMContentLoaded", function () {
    initializeStudentProgress();
});


// ---------------------------------------------
// INITIALIZE
// ---------------------------------------------

async function initializeStudentProgress() {
    if (typeof apiRequest !== "function") {
        console.error("api.js must be loaded before student-progress.js");
        return;
    }

    if (typeof requireRole !== "function") {
        console.error("requireRole() is missing.");
        return;
    }

    if (!requireRole("student")) {
        return;
    }

    await loadStudentProgress();
}


// ---------------------------------------------
// LOAD PROGRESS
// ---------------------------------------------

async function loadStudentProgress() {
    const container = document.getElementById("progressList");
    const message = document.getElementById("progressMessage");

    try {
        if (message) {
            message.textContent = "Loading your project progress...";
        }

        const data = await apiRequest("/dashboard");

        if (!data || typeof data !== "object") {
            throw new Error("Invalid dashboard response.");
        }

        renderStudentProgress(data.submissions || []);

        if (message) {
            message.textContent = "Progress loaded successfully.";
            message.className = "okm";
        }

    } catch (error) {
        console.error("Student progress error:", error);

        if (message) {
            message.textContent = error.message;
            message.className = "err";
        }

        if (container) {
            container.textContent = "Unable to load project progress.";
        }
    }
}


// ---------------------------------------------
// RENDER G0-G5 PROGRESS
// ---------------------------------------------

function renderStudentProgress(submissions) {
    const container = document.getElementById("progressList");

    if (!container) {
        console.error("Element with id 'progressList' was not found.");
        return;
    }

    container.replaceChildren();

    const gates = ["G0", "G1", "G2", "G3", "G4", "G5"];

    if (!Array.isArray(submissions)) {
        submissions = [];
    }

    gates.forEach(function (gate) {
        const gateSubmissions = submissions.filter(function (item) {
            return String(item.gate).toUpperCase() === gate;
        });

        const card = document.createElement("section");
        card.className = "card";

        const heading = document.createElement("h3");
        heading.textContent = gate;

        card.appendChild(heading);

        if (gateSubmissions.length === 0) {
            const pending = document.createElement("p");
            pending.textContent = "Not submitted yet.";
            card.appendChild(pending);
        } else {
            gateSubmissions.forEach(function (item) {
                card.appendChild(createProgressDetails(item));
            });
        }

        container.appendChild(card);
    });
}


// ---------------------------------------------
// DISPLAY INDIVIDUAL SUBMISSION
// ---------------------------------------------

function createProgressDetails(item) {
    const details = document.createElement("div");

    const submitted = document.createElement("p");
    submitted.textContent = "Submission ID: " + item.id;

    const guideStatus = document.createElement("p");
    guideStatus.textContent =
        "Guide Status: " +
        (item.guide_status || item.status || "Pending");

    const reviewerStatus = document.createElement("p");
    reviewerStatus.textContent =
        "Reviewer Status: " +
        (item.reviewer_status || "Pending");

    const guideComment = document.createElement("p");
    guideComment.textContent =
        "Guide Feedback: " +
        (item.guide_comment || "No feedback available.");

    const reviewerComment = document.createElement("p");
    reviewerComment.textContent =
        "Reviewer Feedback: " +
        (item.reviewer_comment || "No feedback available.");

    details.append(
        submitted,
        guideStatus,
        reviewerStatus,
        guideComment,
        reviewerComment
    );

    return details;
}


// =============================================
// END OF STUDENT-PROGRESS.JS
// =============================================
```