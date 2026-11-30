```javascript
// =============================================
// GateTrack - Student Messages
// MySQL Version
// File: js/student-messages.js
// =============================================

document.addEventListener("DOMContentLoaded", function () {
    initializeStudentMessages();
});


// ---------------------------------------------
// INITIALIZE
// ---------------------------------------------

async function initializeStudentMessages() {
    if (typeof apiRequest !== "function") {
        console.error("api.js must be loaded before student-messages.js");
        return;
    }

    if (typeof requireRole !== "function") {
        console.error("requireRole() is missing.");
        return;
    }

    if (!requireRole("student")) {
        return;
    }

    await loadStudentMessages();
}


// ---------------------------------------------
// LOAD MESSAGES
// ---------------------------------------------

async function loadStudentMessages() {
    const container = document.getElementById("messageList");
    const status = document.getElementById("messagesStatus");

    try {
        if (status) {
            status.textContent = "Loading feedback messages...";
        }

        const data = await apiRequest("/dashboard");

        if (!data || typeof data !== "object") {
            throw new Error("Invalid dashboard response.");
        }

        const submissions = Array.isArray(data.submissions)
            ? data.submissions
            : [];

        renderStudentMessages(submissions);

        if (status) {
            status.textContent = "Messages loaded successfully.";
            status.className = "okm";
        }

    } catch (error) {
        console.error("Student messages error:", error);

        if (status) {
            status.textContent = error.message;
            status.className = "err";
        }

        if (container) {
            container.textContent = "Unable to load messages.";
        }
    }
}


// ---------------------------------------------
// RENDER MESSAGES
// ---------------------------------------------

function renderStudentMessages(submissions) {
    const container = document.getElementById("messageList");

    if (!container) {
        console.error("Element with id 'messageList' was not found.");
        return;
    }

    container.replaceChildren();

    if (!Array.isArray(submissions) || submissions.length === 0) {
        const empty = document.createElement("p");
        empty.textContent = "No messages available yet.";
        container.appendChild(empty);
        return;
    }

    let messageCount = 0;

    submissions.forEach(function (item) {
        const guideComment = item.guide_comment;
        const reviewerComment = item.reviewer_comment;

        if (guideComment) {
            container.appendChild(
                createMessageCard(
                    item,
                    "Guide",
                    guideComment,
                    item.guide_status
                )
            );
            messageCount++;
        }

        if (reviewerComment) {
            container.appendChild(
                createMessageCard(
                    item,
                    "Reviewer",
                    reviewerComment,
                    item.reviewer_status
                )
            );
            messageCount++;
        }
    });

    if (messageCount === 0) {
        const empty = document.createElement("p");
        empty.textContent = "No feedback messages have been received yet.";
        container.appendChild(empty);
    }
}


// ---------------------------------------------
// CREATE MESSAGE CARD
// ---------------------------------------------

function createMessageCard(item, sender, comment, decision) {
    const card = document.createElement("section");
    card.className = "card";

    const heading = document.createElement("h3");
    heading.textContent =
        sender + " Feedback - " + (item.gate || "Gate");

    const submission = document.createElement("p");
    submission.textContent = "Submission ID: " + item.id;

    const status = document.createElement("p");
    status.textContent = "Decision: " + (decision || "Pending");

    const feedback = document.createElement("p");
    feedback.textContent = "Message: " + comment;

    card.append(heading, submission, status, feedback);

    return card;
}


// =============================================
// END OF STUDENT-MESSAGES.JS
// =============================================
```