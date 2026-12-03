import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
    configureAPI,
    apiRequest,
    fetchTeams,
    saveTeam,
    joinTeamAPI,
    removeTeam,
    fetchCheckpoints,
    saveCheckpoint,
    updateCheckpointAPI,
    removeCheckpoint,
    fetchHomeBase,
    saveHomeBase,
    fetchPuzzle,
    savePuzzle,
    submitAnswerAPI,
    submitDip,
    fetchDippingRecords,
    fetchCurrentEvent,
    saveEvent,
    startEventAPI,
    completeEventAPI,
    endEventAPI,
    fetchTeamProgress
} from "../src/services/api.js";

// Reset API configuration before each test
beforeEach(() => {
    configureAPI("/api");
});

// Mock HTTP requests
function mockFetch(t, data = {}, status = 200) {

    const calls = [];

    t.mock.method(
        globalThis,
        "fetch",
        async (url, options) => {

            calls.push({ url, options });

            return new Response(
                status === 204
                    ? null
                    : JSON.stringify(data),
                {
                    status,
                    headers: {
                        "Content-Type": "application/json"
                    }
                }
            );
        }
    );

    return calls;
}

// Test 1: Configure API address
test("Configures the API base URL", async (t) => {

    const calls = mockFetch(t, []);

    configureAPI("https://example.com/api/");

    await fetchTeams();

    assert.equal(
        calls[0].url,
        "https://example.com/api/teams"
    );
});

// Test 2: GET request
test("Processes GET requests correctly", async (t) => {

    const data = [{ id: "team-1", name: "Team Alpha" }];
    const calls = mockFetch(t, data);

    const result = await apiRequest("/teams");

    assert.deepEqual(result, data);
    assert.equal(calls[0].options.method, "GET");
    assert.equal(calls[0].url, "/api/teams");
});

// Test 3: POST request
test("Sends JSON data in POST requests", async (t) => {

    const calls = mockFetch(t, { success: true });

    const data = {
        name: "Team Alpha"
    };

    await apiRequest("/teams", "POST", data);

    assert.equal(calls[0].options.method, "POST");

    assert.deepEqual(
        JSON.parse(calls[0].options.body),
        data
    );

    assert.equal(
        new Headers(calls[0].options.headers)
            .get("Content-Type"),
        "application/json"
    );
});

// Test 4: PUT request
test("Processes PUT requests correctly", async (t) => {

    const calls = mockFetch(t);

    await apiRequest("/home-base", "PUT", {
        latitude: 51.5074,
        longitude: -0.1278
    });

    assert.equal(calls[0].options.method, "PUT");
});

// Test 5: DELETE request
test("Processes DELETE requests correctly", async (t) => {

    const calls = mockFetch(t, {}, 204);

    await apiRequest("/teams/team-1", "DELETE");

    assert.equal(calls[0].options.method, "DELETE");
});

// Test 6: Empty HTTP response
test("Handles HTTP 204 responses", async (t) => {

    mockFetch(t, {}, 204);

    const result = await apiRequest(
        "/teams/team-1",
        "DELETE"
    );

    assert.equal(result == null, true);
});

// Test 7: API error response
test("Handles API error responses", async (t) => {

    mockFetch(
        t,
        { message: "Team not found" },
        404
    );

    await assert.rejects(
        () => apiRequest("/teams/invalid-team"),
        {
            message: "Team not found",
            status: 404
        }
    );
});

// Test 8: Server error
test("Handles server errors", async (t) => {

    mockFetch(
        t,
        { message: "Internal server error" },
        500
    );

    await assert.rejects(
        () => apiRequest("/teams"),
        /Internal server error/
    );
});

// Test 9: Network failure
test("Handles network failures", async (t) => {

    t.mock.method(
        globalThis,
        "fetch",
        async () => {
            throw new Error("Network unavailable");
        }
    );

    await assert.rejects(
        () => fetchTeams(),
        /Network unavailable/
    );
});

// Test 10: Plain text response
test("Handles non-JSON responses", async (t) => {

    t.mock.method(
        globalThis,
        "fetch",
        async () => new Response("Service available")
    );

    const result = await apiRequest("/status");

    assert.equal(result, "Service available");
});

// API endpoint test cases
const endpointTests = [

    {
        name: "Fetch teams",
        action: () => fetchTeams(),
        endpoint: "/teams",
        method: "GET"
    },
    {
        name: "Save team",
        action: () => saveTeam({ name: "Team Alpha" }),
        endpoint: "/teams",
        method: "POST"
    },
    {
        name: "Join team",
        action: () => joinTeamAPI("team-1", {
            contestantId: "contestant-1"
        }),
        endpoint: "/teams/team-1/join",
        method: "POST"
    },
    {
        name: "Remove team",
        action: () => removeTeam("team-1"),
        endpoint: "/teams/team-1",
        method: "DELETE"
    },
    {
        name: "Fetch checkpoints",
        action: () => fetchCheckpoints(),
        endpoint: "/checkpoints",
        method: "GET"
    },
    {
        name: "Save checkpoint",
        action: () => saveCheckpoint({
            name: "Checkpoint 1",
            latitude: 51.5074,
            longitude: -0.1278
        }),
        endpoint: "/checkpoints",
        method: "POST"
    },
    {
        name: "Update checkpoint",
        action: () => updateCheckpointAPI(
            "checkpoint-1",
            { name: "Updated Checkpoint" }
        ),
        endpoint: "/checkpoints/checkpoint-1",
        method: "PUT"
    },
    {
        name: "Remove checkpoint",
        action: () => removeCheckpoint("checkpoint-1"),
        endpoint: "/checkpoints/checkpoint-1",
        method: "DELETE"
    },
    {
        name: "Fetch Home Base",
        action: () => fetchHomeBase(),
        endpoint: "/home-base",
        method: "GET"
    },
    {
        name: "Save Home Base",
        action: () => saveHomeBase({
            latitude: 51.5074,
            longitude: -0.1278
        }),
        endpoint: "/home-base",
        method: "PUT"
    },
    {
        name: "Fetch puzzle",
        action: () => fetchPuzzle("checkpoint-1"),
        endpoint: "/checkpoints/checkpoint-1/puzzle",
        method: "GET"
    },
    {
        name: "Save puzzle",
        action: () => savePuzzle("checkpoint-1", {
            question: "What is 2 + 2?",
            answers: ["3", "4"],
            correctAnswerIndex: 1
        }),
        endpoint: "/checkpoints/checkpoint-1/puzzle",
        method: "PUT"
    },
    {
        name: "Submit puzzle answer",
        action: () => submitAnswerAPI(
            "checkpoint-1",
            { selectedAnswerIndex: 1 }
        ),
        endpoint: "/checkpoints/checkpoint-1/answer",
        method: "POST"
    },
    {
        name: "Submit dip",
        action: () => submitDip({
            teamId: "team-1",
            checkpointId: "checkpoint-1"
        }),
        endpoint: "/dips",
        method: "POST"
    },
    {
        name: "Fetch dipping records",
        action: () => fetchDippingRecords(),
        endpoint: "/dips",
        method: "GET"
    },
    {
        name: "Fetch current event",
        action: () => fetchCurrentEvent(),
        endpoint: "/events/current",
        method: "GET"
    },
    {
        name: "Save event",
        action: () => saveEvent({
            name: "UK Challenge"
        }),
        endpoint: "/events",
        method: "POST"
    },
    {
        name: "Start event",
        action: () => startEventAPI("event-1"),
        endpoint: "/events/event-1/start",
        method: "POST"
    },
    {
        name: "Complete event",
        action: () => completeEventAPI("event-1", {
            teamId: "team-1"
        }),
        endpoint: "/events/event-1/complete",
        method: "POST"
    },
    {
        name: "End event",
        action: () => endEventAPI("event-1"),
        endpoint: "/events/event-1/end",
        method: "POST"
    },
    {
        name: "Fetch team progress",
        action: () => fetchTeamProgress("team-1"),
        endpoint: "/teams/team-1/progress",
        method: "GET"
    }
];

// Automatically test every API endpoint
for (const endpointTest of endpointTests) {

    test(endpointTest.name, async (t) => {

        const calls = mockFetch(t);

        await endpointTest.action();

        assert.equal(calls.length, 1);

        assert.equal(
            calls[0].url,
            "/api" + endpointTest.endpoint
        );

        assert.equal(
            calls[0].options.method,
            endpointTest.method
        );
    });
}

// Test URL encoding
test("Safely encodes endpoint identifiers", async (t) => {

    const calls = mockFetch(t);

    await fetchTeamProgress("team/1");

    assert.equal(
        calls[0].url,
        "/api/teams/team%2F1/progress"
    );
});

