// Default backend API address
let API_BASE_URL = "/api";

// Configures the backend address
export function configureAPI(baseUrl) {

    if (typeof baseUrl !== "string" ||
        !baseUrl.trim()) {
        throw new Error("Invalid API address.");
    }

    API_BASE_URL = baseUrl.trim().replace(/\/+$/, "");
}

// General HTTP request function
export async function apiRequest(
    endpoint,
    method = "GET",
    data = null
) {
    const options = {
        method: method,
        headers: {
            "Accept": "application/json"
        },
        credentials: "same-origin"
    };

    if (data !== null) {
        options.headers["Content-Type"] =
            "application/json";

        options.body = JSON.stringify(data);
    }

    const response = await fetch(
        `${API_BASE_URL}${endpoint}`,
        options
    );

    const contentType =
        response.headers.get("content-type") || "";

    let result = null;

    if (response.status !== 204) {
        result = contentType.includes("application/json")
            ? await response.json()
            : await response.text();
    }

    if (!response.ok) {
        const error = new Error(
            result?.message ||
            `Request failed: ${response.status}`
        );

        error.status = response.status;

        throw error;
    }

    return result;
}

// ==========================
// Team API
// ==========================

export function fetchTeams() {
    return apiRequest("/teams");
}

export function saveTeam(team) {
    return apiRequest("/teams", "POST", team);
}

export function joinTeamAPI(teamId, contestant) {
    return apiRequest(
        `/teams/${encodeURIComponent(teamId)}/join`,
        "POST",
        contestant
    );
}

export function removeTeam(teamId) {
    return apiRequest(
        `/teams/${encodeURIComponent(teamId)}`,
        "DELETE"
    );
}

// ==========================
// Checkpoint API
// ==========================

export function fetchCheckpoints() {
    return apiRequest("/checkpoints");
}

export function saveCheckpoint(checkpoint) {
    return apiRequest(
        "/checkpoints",
        "POST",
        checkpoint
    );
}

export function updateCheckpointAPI(
    checkpointId,
    checkpoint
) {
    return apiRequest(
        `/checkpoints/${encodeURIComponent(checkpointId)}`,
        "PUT",
        checkpoint
    );
}

export function removeCheckpoint(checkpointId) {
    return apiRequest(
        `/checkpoints/${encodeURIComponent(checkpointId)}`,
        "DELETE"
    );
}

// ==========================
// Home Base API
// ==========================

export function fetchHomeBase() {
    return apiRequest("/home-base");
}

export function saveHomeBase(homeBase) {
    return apiRequest(
        "/home-base",
        "PUT",
        homeBase
    );
}

// ==========================
// Puzzle API
// ==========================

export function fetchPuzzle(checkpointId) {
    return apiRequest(
        `/checkpoints/${encodeURIComponent(checkpointId)}/puzzle`
    );
}

export function savePuzzle(checkpointId, puzzle) {
    return apiRequest(
        `/checkpoints/${encodeURIComponent(checkpointId)}/puzzle`,
        "PUT",
        puzzle
    );
}

export function submitAnswerAPI(
    checkpointId,
    answer
) {
    return apiRequest(
        `/checkpoints/${encodeURIComponent(checkpointId)}/answer`,
        "POST",
        answer
    );
}

// ==========================
// Dipping API
// ==========================

export function submitDip(record) {
    return apiRequest("/dips", "POST", record);
}

export function fetchDippingRecords() {
    return apiRequest("/dips");
}

// ==========================
// Event API
// ==========================

export function fetchCurrentEvent() {
    return apiRequest("/events/current");
}

export function saveEvent(event) {
    return apiRequest("/events", "POST", event);
}

export function startEventAPI(eventId) {
    return apiRequest(
        `/events/${encodeURIComponent(eventId)}/start`,
        "POST"
    );
}

export function completeEventAPI(
    eventId,
    completion
) {
    return apiRequest(
        `/events/${encodeURIComponent(eventId)}/complete`,
        "POST",
        completion
    );
}

export function endEventAPI(eventId) {
    return apiRequest(
        `/events/${encodeURIComponent(eventId)}/end`,
        "POST"
    );
}

export function fetchTeamProgress(teamId) {
    return apiRequest(
        `/teams/${encodeURIComponent(teamId)}/progress`
    );
}

