// =====================================
// GateTrack - Authentication Functions
// =====================================

// STUDENT / STAFF LOGIN
async function handleLogin(event) {
    event.preventDefault();

    const message = document.getElementById("loginMessage");

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const role = document.getElementById("role").value;

    if (!email || !password || !role) {
        if (message) message.textContent = "Please fill in all fields.";
        return;
    }

    try {
        if (message) message.textContent = "Logging in...";

        const result = await apiRequest("/auth/login", {
            method: "POST",
            body: JSON.stringify({
                email,
                password,
                role
            })
        });

        if (!result.token || !result.user) {
            throw new Error("Invalid login response from server.");
        }

        saveAuth(result.token, result.user);

        const dashboardPages = {
            student: "student.html",
            guide: "guide.html",
            reviewer: "reviewer.html",
            coordinator: "coordinator.html",
            registrar: "registrar.html"
        };

        const destination = dashboardPages[result.user.role];

        if (!destination) {
            throw new Error("Unknown user role.");
        }

        window.location.href = destination;

    } catch (error) {
        if (message) {
            message.textContent = error.message;
        } else {
            alert(error.message);
        }
    }
}


// STUDENT REGISTRATION
async function handleRegistration(event) {
    event.preventDefault();

    const message = document.getElementById("registerMessage");

    const form = event.target;
    const formData = new FormData(form);

    const registrationData = Object.fromEntries(formData.entries());

    try {
        if (message) message.textContent = "Registering...";

        const result = await apiRequest("/auth/register", {
            method: "POST",
            body: JSON.stringify(registrationData)
        });

        if (!result.token || !result.user) {
            throw new Error("Registration response is incomplete.");
        }

        saveAuth(result.token, result.user);

        alert("Registration successful!");

        window.location.href = "student.html";

    } catch (error) {
        if (message) {
            message.textContent = error.message;
        } else {
            alert(error.message);
        }
    }
}


// LOGOUT
function handleLogout() {
    logout();
}


// LOAD GUIDE LIST
async function loadGuides(selectId = "guideId") {
    const guideSelect = document.getElementById(selectId);

    if (!guideSelect) return;

    guideSelect.innerHTML = '<option value="">Loading guides...</option>';

    try {
        const result = await apiRequest("/auth/guides");

        const guides = Array.isArray(result) ? result : (result.guides || []);

        guideSelect.innerHTML =
            '<option value="">Select your guide</option>';

        if (guides.length === 0) {
            guideSelect.innerHTML =
                '<option value="">No guides available</option>';
            return;
        }

        guides.forEach(guide => {
            const option = document.createElement("option");

            option.value = guide.id;
            option.textContent = guide.name;

            guideSelect.appendChild(option);
        });

    } catch (error) {
        guideSelect.innerHTML =
            '<option value="">Unable to load guides</option>';

        console.error("Guide loading error:", error);
    }
}