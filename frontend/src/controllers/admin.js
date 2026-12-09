import {
    fetchTeams,
    fetchCheckpoints,
    fetchCurrentEvent,
    saveEvent,
    startEventAPI,
    endEventAPI,
    fetchDippingRecords
} from "../services/api.js";

import {
    getEventDuration,
    watchEventTimer,
    stopWatchingTimer
} from "../services/timer.js";

import {
    requireAuthentication
} from "./auth.js";


// Enables only after backend integration.

const ADMIN_ENABLED = false;

let currentEvent = null;
let timerId = null;
let teams = [];
let checkpoints = [];
let busy = false;


// Retrieves an HTML element.

function getElement(id) {

    return document.getElementById(id);

}


// Updates an element's text.

function setText(id, value) {

    const element = getElement(id);

    if (element) {
        element.textContent = value;
    }

}


// Enables or disable a control.

function setDisabled(id, disabled) {

    const element = getElement(id);

    if (element) {
        element.disabled = disabled;
    }

}


// Displays an administrator message.

function showMessage(message, type = "info") {

    const element = getElement("event-message");

    if (!element) {
        return;
    }

    element.className = `alert alert-${type}`;
    element.textContent = message;

}


// Clears the administrator message.

function clearMessage() {

    const element = getElement("event-message");

    if (element) {

        element.className = "alert hidden";
        element.textContent = "";

    }

}


// Formats date and time.

function formatDateTime(value) {

    if (!value) {
        return "--";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "--";
    }

    return date.toLocaleString("en-GB");

}


// Updates dashboard statistics.

async function loadStatistics() {

    const results = await Promise.all([
        fetchTeams(),
        fetchCheckpoints()
    ]);

    teams = results[0];
    checkpoints = results[1];

    if (
        !Array.isArray(teams) ||
        !Array.isArray(checkpoints)
    ) {

        throw new Error(
            "Unexpected dashboard data format."
        );

    }

    setText("team-count", teams.length);

    setText(
        "checkpoint-count",
        checkpoints.length
    );

    const puzzleCount = checkpoints.filter(
        checkpoint =>
            checkpoint.puzzle ||
            checkpoint.hasPuzzle === true
    ).length;

    setText("puzzle-count", puzzleCount);

    // A user management endpoint is still required.

    setText("user-count", "--");

}


// Stops an existing event timer.

function stopTimer() {

    if (timerId !== null) {

        stopWatchingTimer(timerId);

        timerId = null;

    }

}


// Updates the event timer.

function updateTimer() {

    stopTimer();

    if (!currentEvent || !currentEvent.startTime) {

        setText("event-timer", "00:00:00");

        return;

    }

    if (currentEvent.status === "active") {

        timerId = watchEventTimer(
            currentEvent.startTime,
            duration => {

                setText(
                    "event-timer",
                    duration
                );

            }
        );

    } else if (currentEvent.finishTime) {

        setText(
            "event-timer",
            getEventDuration(
                currentEvent.startTime,
                currentEvent.finishTime
            )
        );

    } else {

        setText("event-timer", "00:00:00");

    }

}


// Updates the event status badge.

function updateEventStatus() {

    const badge = getElement("event-status");

    if (!badge) {
        return;
    }

    if (!ADMIN_ENABLED) {

        badge.className = "badge badge-neutral";
        badge.textContent = "Not connected";

        return;

    }

    if (!currentEvent) {

        badge.className = "badge badge-neutral";
        badge.textContent = "No event created";

        return;

    }

    switch (currentEvent.status) {

        case "pending":

            badge.className = "badge badge-warning";
            badge.textContent = "Ready to start";

            break;

        case "active":

            badge.className = "badge badge-success";
            badge.textContent = "Event active";

            break;

        case "completed":

            badge.className = "badge badge-neutral";
            badge.textContent = "Event completed";

            break;

        default:

            badge.className = "badge badge-neutral";
            badge.textContent = "Unknown status";

    }

}


// Updates available event controls.

function updateEventControls() {

    const status = currentEvent?.status;

    const disabled = !ADMIN_ENABLED || busy;

    setDisabled(
        "event-name",
        disabled ||
        status === "pending" ||
        status === "active"
    );

    setDisabled(
        "create-event-button",
        disabled ||
        status === "pending" ||
        status === "active"
    );

    setDisabled(
        "start-event-button",
        disabled || status !== "pending"
    );

    setDisabled(
        "end-event-button",
        disabled || status !== "active"
    );

    setDisabled(
        "refresh-activity",
        disabled
    );

}


// Loads the current event.

async function loadCurrentEvent() {

    try {

        currentEvent = await fetchCurrentEvent();

    } catch (error) {

        if (error.status === 404) {

            currentEvent = null;

        } else {

            throw error;

        }

    }

    const eventName = getElement("event-name");

    if (eventName) {

        eventName.value =
            currentEvent?.name || "";

    }

    updateEventStatus();
    updateEventControls();
    updateTimer();

}


// Creates a table cell safely.

function createCell(value) {

    const cell = document.createElement("td");

    cell.textContent = String(value ?? "--");

    return cell;

}


// Displays an empty activity table.

function showEmptyActivity(message) {

    const table = getElement("activity-table");

    if (!table) {
        return;
    }

    table.replaceChildren();

    const row = document.createElement("tr");

    const cell = createCell(message);

    cell.colSpan = 5;
    cell.className = "empty-state";

    row.appendChild(cell);

    table.appendChild(row);

}


// Displays recent dipping activity.

function renderActivity(records) {

    const table = getElement("activity-table");

    if (!table) {
        return;
    }

    if (!Array.isArray(records)) {

        throw new Error(
            "Unexpected dipping records format."
        );

    }

    table.replaceChildren();

    if (records.length === 0) {

        showEmptyActivity(
            "No dipping activity recorded yet."
        );

        return;

    }

    const recentRecords = [...records]

        .sort((first, second) => {

            return new Date(
                second.recordedAt ||
                second.timestamp
            ).getTime() -

            new Date(
                first.recordedAt ||
                first.timestamp
            ).getTime();

        })

        .slice(0, 10);


    recentRecords.forEach(record => {

        const row = document.createElement("tr");

        const team = teams.find(
            item => item.id === record.teamId
        );

        const checkpoint = checkpoints.find(
            item => item.id === record.checkpointId
        );

        const contestant = team?.members?.find(
            member => member.id === record.contestantId
        );

        row.appendChild(
            createCell(
                record.contestantName ||
                contestant?.name ||
                record.contestantId
            )
        );

        row.appendChild(
            createCell(
                record.teamName ||
                team?.name ||
                record.teamId
            )
        );

        row.appendChild(
            createCell(
                record.checkpointName ||
                checkpoint?.name ||
                record.checkpointId
            )
        );

        row.appendChild(
            createCell(
                formatDateTime(
                    record.recordedAt ||
                    record.timestamp
                )
            )
        );

        const statusCell = document.createElement("td");

        const badge = document.createElement("span");

        badge.className = "badge badge-success";

        badge.textContent = "Completed";

        statusCell.appendChild(badge);

        row.appendChild(statusCell);

        table.appendChild(row);

    });

}


// Retrieves recent dipping records.

async function loadActivity() {

    if (!currentEvent) {

        showEmptyActivity(
            "Create an event to view dipping activity."
        );

        return;

    }

    const records = await fetchDippingRecords();

    if (!Array.isArray(records)) {

        throw new Error(
            "Unexpected dipping records format."
        );

    }

    const eventRecords = records.filter(
        record => record.eventId === currentEvent.id
    );

    renderActivity(eventRecords);

}


// Refreshes the administrator dashboard.

async function refreshDashboard() {

    await loadStatistics();

    await loadCurrentEvent();

    await loadActivity();

}


// Runs an event management operation.

async function runAction(action, successMessage) {

    if (!ADMIN_ENABLED || busy) {
        return;
    }

    busy = true;

    clearMessage();

    updateEventControls();

    try {

        await action();

        try {

            await refreshDashboard();

            showMessage(
                successMessage,
                "success"
            );

        } catch (error) {

            showMessage(
                "Operation accepted, but the dashboard could not refresh. Reload before making further changes.",
                "warning"
            );

            return;

        }

    } catch (error) {

        showMessage(
            "The operation could not be confirmed. Refresh the dashboard before trying again.",
            "danger"
        );

        return;

    } finally {

        busy = false;

        updateEventControls();

    }

}


// Handles event creation.

async function handleCreateEvent() {

    const eventName = getElement("event-name");

    const name = eventName?.value.trim();

    if (!name) {

        showMessage(
            "Please enter an event name.",
            "danger"
        );

        return;

    }

    if (name.length > 100) {

        showMessage(
            "The event name must not exceed 100 characters.",
            "danger"
        );

        return;

    }

    await runAction(

        () => saveEvent({
            name
        }),

        "Event created successfully."

    );

}


// Handles event start.

async function handleStartEvent() {

    if (
        !currentEvent ||
        currentEvent.status !== "pending"
    ) {
        return;
    }

    const confirmed = window.confirm(
        "Start the UK Challenge? The official event timer will begin."
    );

    if (!confirmed) {
        return;
    }

    await runAction(

        () => startEventAPI(currentEvent.id),

        "The event has started successfully."

    );

}


// Handles event completion.

async function handleEndEvent() {

    if (
        !currentEvent ||
        currentEvent.status !== "active"
    ) {
        return;
    }

    const confirmed = window.confirm(
        "End the event for all participating teams?"
    );

    if (!confirmed) {
        return;
    }

    await runAction(

        () => endEventAPI(currentEvent.id),

        "The event has ended successfully."

    );

}


// Handles activity refresh.

async function handleRefreshActivity() {

    if (!ADMIN_ENABLED || busy) {
        return;
    }

    busy = true;

    updateEventControls();

    try {

        await refreshDashboard();

        showMessage(
            "Dashboard refreshed.",
            "success"
        );

    } catch (error) {

        showMessage(
            "Unable to refresh dashboard data.",
            "danger"
        );

    } finally {

        busy = false;

        updateEventControls();

    }

}


// Registers event listeners.

function registerEventListeners() {

    getElement("create-event-button")
        ?.addEventListener(
            "click",
            handleCreateEvent
        );

    getElement("start-event-button")
        ?.addEventListener(
            "click",
            handleStartEvent
        );

    getElement("end-event-button")
        ?.addEventListener(
            "click",
            handleEndEvent
        );

    getElement("refresh-activity")
        ?.addEventListener(
            "click",
            handleRefreshActivity
        );

}


// Initialises the administrator dashboard.

async function initialiseAdminDashboard() {

    updateEventControls();

    registerEventListeners();

    if (!ADMIN_ENABLED) {

        updateEventStatus();

        showEmptyActivity(
            "Waiting for event data."
        );

        return;

    }

    try {

        const user = await requireAuthentication(
            "admin"
        );

        if (!user) {
            return;
        }

        busy = true;

        updateEventControls();

        await refreshDashboard();

        busy = false;

        updateEventControls();

    } catch (error) {

        busy = true;

        updateEventControls();

        showMessage(
            "Unable to initialise the administrator dashboard.",
            "danger"
        );

    }

}


// Starts the controller.

initialiseAdminDashboard();


// Cleans up the timer when leaving the page.

window.addEventListener(
    "pagehide",
    stopTimer
);


// Restores the timer if the browser restores the page.

window.addEventListener(
    "pageshow",
    event => {

        if (event.persisted && ADMIN_ENABLED) {

            updateTimer();

        }

    }
);
