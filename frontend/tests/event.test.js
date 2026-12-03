import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
    createEvent,
    getCurrentEvent,
    startEvent,
    getEventTime,
    recordDip,
    getDippingRecords,
    getCompletedCheckpoints,
    getTeamProgress,
    completeEvent,
    getCompletedTeams,
    endEvent
} from "../src/services/event.js";

import {
    createCheckpoint,
    getCheckpoints,
    deleteCheckpoint,
    setHomeBase
} from "../src/services/checkpoints.js";

import {
    createTeam,
    getTeams,
    joinTeam,
    leaveTeam,
    deleteTeam
} from "../src/services/teams.js";

// Simulated GPS location
const location = {
    latitude: 51.5074,
    longitude: -0.1278,
    accuracy: 5
};

// Resets application state before each test
beforeEach(() => {

    if (getCurrentEvent()?.status === "active") {
        endEvent();
    }

    for (const checkpoint of getCheckpoints()) {
        deleteCheckpoint(checkpoint.id);
    }

    for (const team of getTeams()) {

        for (const member of team.members) {
            leaveTeam(team.id, member.id);
        }

        deleteTeam(team.id);
    }

    createEvent("UK Challenge Test");
});

// Mock browser GPS
function mockGPS(t, position) {

    const original = Object.getOwnPropertyDescriptor(
        globalThis,
        "navigator"
    );

    Object.defineProperty(globalThis, "navigator", {
        configurable: true,
        value: {
            geolocation: {
                getCurrentPosition(success) {
                    success({
                        coords: position,
                        timestamp: Date.now()
                    });
                }
            }
        }
    });

    t.after(() => {
        if (original) {
            Object.defineProperty(
                globalThis,
                "navigator",
                original
            );
        } else {
            delete globalThis.navigator;
        }
    });
}

// Configures an example event
function setupEvent() {

    const team = createTeam("Team Alpha");

    joinTeam(
        team.id,
        "contestant-1",
        "Contestant One"
    );

    const checkpoint = createCheckpoint(
        "Checkpoint 1",
        location.latitude,
        location.longitude
    );

    setHomeBase(
        location.latitude,
        location.longitude
    );

    startEvent();

    return { team, checkpoint };
}

// Generates an example dipping record
function createDipRecord(team, checkpoint) {

    return {
        contestantId: "contestant-1",
        teamId: team.id,
        checkpointId: checkpoint.id,
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        distance: 0,
        timestamp: new Date().toISOString()
    };
}

// Test 1: Creates an event
test("Creates an event successfully", () => {

    const event = createEvent("UK Challenge");

    assert.ok(event.id);
    assert.equal(event.name, "UK Challenge");
    assert.equal(event.status, "pending");
    assert.equal(event.startTime, null);
});

// Test 2: Rejects empty event name
test("Rejects empty event names", () => {

    assert.throws(
        () => createEvent(""),
        /Event name is required/
    );
});

// Test 3: Retrieves current event
test("Retrieves the current event", () => {

    const event = getCurrentEvent();

    assert.equal(event.name, "UK Challenge Test");
    assert.equal(event.status, "pending");
});

// Test 4: Starts the event
test("Starts the event successfully", () => {

    setupEvent();

    const event = getCurrentEvent();

    assert.equal(event.status, "active");

    assert.ok(
        Number.isFinite(Date.parse(event.startTime))
    );
});

// Test 5: Prevents starting without checkpoints
test("Rejects starting an event without checkpoints", () => {

    assert.throws(
        () => startEvent(),
        /Create at least one checkpoint/
    );
});

// Test 6: Prevents starting multiple times
test("Prevents an active event being started again", () => {

    setupEvent();

    assert.throws(
        () => startEvent(),
        /Event cannot be started/
    );
});

// Test 7: Prevents replacing an active event
test("Prevents creating another active event", () => {

    setupEvent();

    assert.throws(
        () => createEvent("Another Event"),
        /An event is already active/
    );
});

// Test 8: Timer before event starts
test("Displays zero time before event starts", () => {

    assert.equal(
        getEventTime(),
        "00:00:00"
    );
});

// Test 9: Records a successful dip
test("Records a checkpoint dip", () => {

    const { team, checkpoint } = setupEvent();

    const record = recordDip(
        createDipRecord(team, checkpoint)
    );

    assert.ok(record.id);
    assert.equal(record.teamId, team.id);
    assert.equal(record.checkpointId, checkpoint.id);
    assert.equal(getDippingRecords().length, 1);
});

// Test 10: Prevents duplicate dipping
test("Rejects duplicate checkpoint dips", () => {

    const { team, checkpoint } = setupEvent();

    const record = createDipRecord(
        team,
        checkpoint
    );

    recordDip(record);

    assert.throws(
        () => recordDip(record),
        /Checkpoint already completed/
    );
});

// Test 11: Rejects dipping before event starts
test("Rejects dipping when the event is inactive", () => {

    assert.throws(
        () => recordDip({}),
        /The event is not active/
    );
});

// Test 12: Retrieves completed checkpoints
test("Retrieves completed team checkpoints", () => {

    const { team, checkpoint } = setupEvent();

    recordDip(
        createDipRecord(team, checkpoint)
    );

    assert.deepEqual(
        getCompletedCheckpoints(team.id),
        [checkpoint.id]
    );
});

// Test 13: Calculates team progress
test("Calculates team progress correctly", () => {

    const { team, checkpoint } = setupEvent();

    createCheckpoint(
        "Checkpoint 2",
        51.5084,
        -0.1278
    );

    recordDip(
        createDipRecord(team, checkpoint)
    );

    const progress = getTeamProgress(team.id);

    assert.equal(progress.completed, 1);
    assert.equal(progress.total, 2);
    assert.equal(progress.remaining, 1);
    assert.equal(progress.percentage, 50);
});

// Test 14: Completes event at Home Base
test("Completes the event at Home Base", async (t) => {

    const { team } = setupEvent();

    mockGPS(t, location);

    const result = await completeEvent(
        team.id,
        "contestant-1"
    );

    assert.equal(result.success, true);
    assert.equal(result.record.teamId, team.id);
    assert.ok(result.record.elapsedSeconds >= 0);
    assert.equal(getCompletedTeams().length, 1);
});

// Test 15: Rejects completion outside Home Base
test("Rejects completion outside Home Base range", async (t) => {

    const { team } = setupEvent();

    mockGPS(t, {
        ...location,
        latitude: 51.5084
    });

    const result = await completeEvent(
        team.id,
        "contestant-1"
    );

    assert.equal(result.success, false);
    assert.equal(getCompletedTeams().length, 0);
});

// Test 16: Prevents duplicate event completion
test("Prevents a team completing the event multiple times", async (t) => {

    const { team } = setupEvent();

    mockGPS(t, location);

    await completeEvent(
        team.id,
        "contestant-1"
    );

    await assert.rejects(
        () => completeEvent(
            team.id,
            "contestant-1"
        ),
        /Team has already finished/
    );
});

// Test 17: Rejects invalid team membership
test("Rejects completion by a non-team member", async () => {

    const { team } = setupEvent();

    await assert.rejects(
        () => completeEvent(
            team.id,
            "invalid-contestant"
        ),
        /Invalid team membership/
    );
});

// Test 18: Ends overall event
test("Allows the organiser to end the event", () => {

    setupEvent();

    const event = endEvent();

    assert.equal(event.status, "completed");

    assert.ok(
        Number.isFinite(Date.parse(event.finishTime))
    );
});

// Test 19: Prevents ending an inactive event
test("Rejects ending an inactive event", () => {

    assert.throws(
        () => endEvent(),
        /No active event/
    );
});

// Test 20: Prevents dipping after team completion
test("Rejects dipping after a team has finished", async (t) => {

    const { team, checkpoint } = setupEvent();

    mockGPS(t, location);

    await completeEvent(
        team.id,
        "contestant-1"
    );

    assert.throws(
        () => recordDip(
            createDipRecord(team, checkpoint)
        ),
        /Team has already finished/
    );
});

