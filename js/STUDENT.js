```javascript
// =============================================
// GateTrack - Student Dashboard
// =============================================

document.addEventListener("DOMContentLoaded", () => {
    initStudentDashboard();
});


// ---------------------------------------------
// INITIALIZE DASHBOARD
// ---------------------------------------------

async function initStudentDashboard() {

    if (typeof requireRole !== "function" ||
        typeof apiRequest !== "function") {
        console.error("api.js must be loaded before student.js");
        return;
    }

    if (!requireRole("student")) {
        return;
    }

    await loadStudentDashboard();
}


// ---------------------------------------------
// LOAD DASHBOARD DATA FROM MYSQL API
// ---------------------------------------------

async function loadStudentDashboard() {

    const statusElement = document.getElementById("studentMessage");

    try {

        if (statusElement) {
            statusElement.textContent = "Loading dashboard...";
        }

        const data = await apiRequest("/dashboard");

        if (!data || typeof data !== "object") {
            throw new Error("Invalid dashboard response.");
        }

        displayStudentInformation(data);
        displayStudentSubmissions(data.submissions || []);

        if (statusElement) {
            statusElement.textContent = "Dashboard loaded successfully.";
            statusElement.className = "okm";
        }

    } catch (error) {

        console.error("Student dashboard error:", error);

        if (statusElement) {
            statusElement.textContent = error.message;
            statusElement.className = "err";
        }
    }
}


// ---------------------------------------------
// DISPLAY STUDENT AND TEAM INFORMATION
// ---------------------------------------------

function displayStudentInformation(data) {

    const user = getCurrentUser() || {};
    const team = data.team || {};
    const guide = data.guide || {};

    setText("studentName", user.name || "Student");
    setText("studentEmail", user.email || "—");

    setText(
        "teamName",
        team.team_name || team.name || "Not available"
    );

    setText(
        "teamNumber",
        team.team_number || team.team_no || "Not available"
    );

    setText(
        "projectTitle",
        team.project_title || "Not available"
    );

    setText(
        "guideName",
        team.guide_name || guide.name || "Not assigned"
    );
}


// ---------------------------------------------
// DISPLAY GATE-WISE SUBMISSIONS
// ---------------------------------------------

function displayStudentSubmissions(submissions) {

    const container = document.getElementById("submissionList");

    if (!container) {
        console.warn("submissionList element was not found in student.html");
        return;
    }

    container.replaceChildren();

    if (!Array.isArray(submissions) || submissions.length === 0) {

        const message = document.createElement("p");
        message.textContent = "No submissions available yet.";

        container.appendChild(message);

        return;
    }

    submissions.forEach(item => {

        const card = document.createElement("div");
        card.className = "card";

        const heading = document.createElement("h3");
        heading.textContent = item.gate || "Gate";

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
            "Guide Comment: " +
            (item.guide_comment || "No comments");

        const reviewerComment = document.createElement("p");
        reviewerComment.textContent =
            "Reviewer Comment: " +
            (item.reviewer_comment || "No comments");

        card.append(
            heading,
            guideStatus,
            reviewerStatus,
            guideComment,
            reviewerComment
        );

        container.appendChild(card);
    });
}


// ---------------------------------------------
// SAFE TEXT DISPLAY
// ---------------------------------------------

function setText(elementId, value) {

    const element = document.getElementById(elementId);

    if (element) {
        element.textContent = String(value ?? "—");
    }
}


// ---------------------------------------------
// STUDENT LOGOUT
// ---------------------------------------------

function studentLogout() {

    if (typeof logout === "function") {
        logout();
    } else {
        sessionStorage.clear();
        window.location.href = "login.html";
    }
}


// =============================================
// END OF STUDENT DASHBOARD
// =============================================
```