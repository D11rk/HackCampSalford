import { apiRequest } from "../services/api.js";

// Keeps authentication disabled until the backend
// endpoints and response formats are confirmed.

const AUTH_ENABLED = false;

// Proposed authentication endpoints.

const AUTH_ENDPOINTS = {
    login: "/auth/login",
    register: "/auth/register",
    logout: "/auth/logout",
    session: "/auth/me"
};


// Display a message to the user.

function showMessage(element, message, type = "info") {

    if (!element) {
        return;
    }

    element.className = `alert alert-${type}`;
    element.textContent = message;

}


// Hides an existing message.

function clearMessage(element) {

    if (!element) {
        return;
    }

    element.className = "alert hidden";
    element.textContent = "";

}


// Redirect users according to their assigned role.

function redirectToDashboard(user) {

    if (!user || !user.role) {

        throw new Error(
            "Unable to determine the account role."
        );

    }

    if (user.role === "admin") {

        window.location.replace(
            "admin-dashboard.html"
        );

    } else if (user.role === "contestant") {

        window.location.replace(
            "player-dashboard.html"
        );

    } else {

        throw new Error(
            "The account role is not recognised."
        );

    }

}


// Sends login details to the backend.

export async function login(email, password) {

    if (!AUTH_ENABLED) {

        throw new Error(
            "Authentication is not yet connected."
        );

    }

    return await apiRequest(
        AUTH_ENDPOINTS.login,
        "POST",
        {
            email: email.trim(),
            password
        }
    );

}


// Registers a new contestant.

export async function register(
    firstName,
    lastName,
    email,
    password,
    acceptRules
) {

    if (!AUTH_ENABLED) {

        throw new Error(
            "Registration is not yet connected."
        );

    }

    return await apiRequest(
        AUTH_ENDPOINTS.register,
        "POST",
        {
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: email.trim(),
            password,
            acceptRules
        }
    );

}


// Retrieves the authenticated user.

export async function getCurrentUser() {

    if (!AUTH_ENABLED) {
        return null;
    }

    try {

        const response = await apiRequest(
            AUTH_ENDPOINTS.session,
            "GET"
        );

        return response.user;

    } catch (error) {

        if (error.status === 401) {
            return null;
        }

        throw error;

    }

}


// Ends the current session.

export async function logout() {

    if (!AUTH_ENABLED) {

        throw new Error(
            "Authentication is not yet connected."
        );

    }

    await apiRequest(
        AUTH_ENDPOINTS.logout,
        "POST"
    );

    window.location.replace("login.html");

}


// Checks whether a user is authorised
// to access a protected page.

export async function requireAuthentication(
    requiredRole = null
) {

    if (!AUTH_ENABLED) {

        throw new Error(
            "Authentication is not yet connected."
        );

    }

    const user = await getCurrentUser();

    if (!user) {

        window.location.replace("login.html");

        return null;

    }

    if (
        requiredRole &&
        user.role !== requiredRole
    ) {

        redirectToDashboard(user);

        return null;

    }

    return user;

}


// Initialises the login page.

function initialiseLoginForm() {

    const form = document.getElementById(
        "login-form"
    );

    if (!form) {
        return;
    }

    const emailInput = document.getElementById(
        "email"
    );

    const passwordInput = document.getElementById(
        "password"
    );

    const button = document.getElementById(
        "login-button"
    );

    const message = document.getElementById(
        "login-message"
    );

    const status = document.getElementById(
        "login-status"
    );

    button.disabled = !AUTH_ENABLED;

    if (status) {

        status.textContent = AUTH_ENABLED
            ? ""
            : "Authentication is not yet connected.";

    }

    form.addEventListener(
        "submit",
        async function (event) {

            event.preventDefault();

            if (!AUTH_ENABLED) {
                return;
            }

            clearMessage(message);

            if (!form.reportValidity()) {
                return;
            }

            button.disabled = true;
            button.textContent = "Logging in...";

            try {

                const response = await login(
                    emailInput.value,
                    passwordInput.value
                );

                redirectToDashboard(response.user);

            } catch (error) {

                showMessage(
                    message,
                    error.status === 401
                        ? "Invalid email or password."
                        : "Unable to log in. Please try again.",
                    "danger"
                );

            } finally {

                passwordInput.value = "";

                button.disabled = false;
                button.textContent = "Log in";

            }

        }
    );

}


// Initialises the registration page.

function initialiseRegistrationForm() {

    const form = document.getElementById(
        "register-form"
    );

    if (!form) {
        return;
    }

    const firstName = document.getElementById(
        "first-name"
    );

    const lastName = document.getElementById(
        "last-name"
    );

    const email = document.getElementById(
        "email"
    );

    const password = document.getElementById(
        "password"
    );

    const confirmPassword = document.getElementById(
        "confirm-password"
    );

    const acceptRules = document.getElementById(
        "accept-rules"
    );

    const button = document.getElementById(
        "register-button"
    );

    const message = document.getElementById(
        "register-message"
    );

    const status = document.getElementById(
        "register-status"
    );

    button.disabled = !AUTH_ENABLED;

    if (status) {

        status.textContent = AUTH_ENABLED
            ? ""
            : "Registration is not yet connected.";

    }


    // Validates matching passwords.

    function validatePasswords() {

        if (
            password.value !== confirmPassword.value
        ) {

            confirmPassword.setCustomValidity(
                "Passwords do not match."
            );

        } else {

            confirmPassword.setCustomValidity("");

        }

    }

    password.addEventListener(
        "input",
        validatePasswords
    );

    confirmPassword.addEventListener(
        "input",
        validatePasswords
    );


    // Handles registration submission.

    form.addEventListener(
        "submit",
        async function (event) {

            event.preventDefault();

            if (!AUTH_ENABLED) {
                return;
            }

            clearMessage(message);

            validatePasswords();

            if (!form.reportValidity()) {
                return;
            }

            if (
                !firstName.value.trim() ||
                !lastName.value.trim()
            ) {

                showMessage(
                    message,
                    "Please enter your first and last name.",
                    "danger"
                );

                return;

            }

            if (password.value.length < 12) {

                showMessage(
                    message,
                    "Your password must contain at least 12 characters.",
                    "danger"
                );

                return;

            }

            if (!acceptRules.checked) {

                showMessage(
                    message,
                    "Please accept the challenge rules.",
                    "danger"
                );

                return;

            }

            button.disabled = true;
            button.textContent = "Creating account...";

            try {

                await register(
                    firstName.value,
                    lastName.value,
                    email.value,
                    password.value,
                    acceptRules.checked
                );

                form.reset();

                window.location.replace("login.html");

            } catch (error) {

                showMessage(
                    message,
                    "Unable to create your account. Please check your details or contact the organiser.",
                    "danger"
                );

            } finally {

                password.value = "";
                confirmPassword.value = "";

                button.disabled = false;
                button.textContent = "Create Account";

            }

        }
    );

}


// Initialises the logout button.

function initialiseLogoutButton() {

    const button = document.getElementById(
        "logout-button"
    );

    if (!button) {
        return;
    }

    button.disabled = !AUTH_ENABLED;

    button.addEventListener(
        "click",
        async function () {

            if (!AUTH_ENABLED) {
                return;
            }

            button.disabled = true;

            try {

                await logout();

            } catch (error) {

                window.alert(
                    "Unable to log out. Please try again."
                );

                button.disabled = false;

            }

        }
    );

}


// Initialises authentication controls.

function initialiseAuthentication() {

    initialiseLoginForm();

    initialiseRegistrationForm();

    initialiseLogoutButton();

}


// Waits until the HTML document is ready.

if (typeof document !== "undefined") {

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initialiseAuthentication
        );

    } else {

        initialiseAuthentication();

    }

}
