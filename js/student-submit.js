```javascript
// =============================================
// GateTrack - Student Submission
// MySQL Version
// File: js/student-submit.js
// =============================================

document.addEventListener("DOMContentLoaded", function () {
    initializeSubmissionPage();
});


// ---------------------------------------------
// INITIALIZE
// ---------------------------------------------

function initializeSubmissionPage() {
    if (typeof apiRequest !== "function") {
        console.error("api.js must be loaded before student-submit.js");
        return;
    }

    if (typeof requireRole !== "function") {
        console.error("requireRole() is missing.");
        return;
    }

    if (!requireRole("student")) {
        return;
    }

    const form = document.getElementById("submissionForm");

    if (!form) {
        console.error("Form with id 'submissionForm' was not found.");
        return;
    }

    form.addEventListener("submit", handleStudentSubmission);
}


// ---------------------------------------------
// HANDLE SUBMISSION
// ---------------------------------------------

async function handleStudentSubmission(event) {
    event.preventDefault();

    const form = event.target;
    const message = document.getElementById("submissionMessage");
    const submitButton = form.querySelector('[type="submit"]');

    const gate = form.querySelector('[name="gate"]');
    const description = form.querySelector('[name="description"]');
    const file = form.querySelector('[name="file"]');

    if (!gate || !description || !file) {
        showSubmissionMessage(
            "The submission form is missing a required field.",
            "err"
        );
        return;
    }

    if (!gate.value || !description.value.trim() || !file.files.length) {
        showSubmissionMessage(
            "Please select a gate, enter a description, and choose a file.",
            "err"
        );
        return;
    }

    const allowedGates = ["G0", "G1", "G2", "G3", "G4", "G5"];

    if (!allowedGates.includes(gate.value)) {
        showSubmissionMessage("Please select a valid gate.", "err");
        return;
    }

    const selectedFile = file.files[0];

    if (selectedFile.size === 0) {
        showSubmissionMessage("The selected file is empty.", "err");
        return;
    }

    const formData = new FormData();
    formData.append("gate", gate.value);
    formData.append("description", description.value.trim());
    formData.append("file", selectedFile);

    try {
        if (submitButton) submitButton.disabled = true;

        showSubmissionMessage("Uploading your submission...", "");

        await apiRequest("/submissions", {
            method: "POST",
            body: formData
        });

        showSubmissionMessage(
            "Submission uploaded successfully.",
            "okm"
        );

        form.reset();

    } catch (error) {
        console.error("Student submission error:", error);

        showSubmissionMessage(error.message, "err");

    } finally {
        if (submitButton) submitButton.disabled = false;
    }
}


// ---------------------------------------------
// DISPLAY MESSAGE
// ---------------------------------------------

function showSubmissionMessage(messageText, className) {
    const message = document.getElementById("submissionMessage");

    if (!message) {
        alert(messageText);
        return;
    }

    message.textContent = messageText;
    message.className = className;
}


// =============================================
// END OF STUDENT-SUBMIT.JS
// =============================================
```