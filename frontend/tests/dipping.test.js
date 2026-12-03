import test from "node:test";
import assert from "node:assert/strict";

import {
    checkDippingEligibility,
    getCheckpointAction,
    attemptDip
} from "../src/services/dipping.js";

// Simulated checkpoint
const checkpoint = {
    id: "checkpoint-1",
    name: "Checkpoint 1",
    latitude: 51.5074,
    longitude: -0.1278,
    puzzle: null
};

// Simulated contestant location
const location = {
    latitude: 51.5074,
    longitude: -0.1278,
    accuracy: 5
};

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

// Test 1: Contestant at checkpoint
test("Allows dipping at checkpoint", () => {

    const result = checkDippingEligibility(
        location,
        checkpoint
    );

    assert.equal(result.eligible, true);
    assert.equal(result.distance, 0);
});

// Test 2: Contestant within 15 metres
test("Allows dipping within 15 metres", () => {

    const nearbyLocation = {
        ...location,
        latitude: 51.50749
    };

    const result = checkDippingEligibility(
        nearbyLocation,
        checkpoint
    );

    assert.equal(result.eligible, true);
    assert.ok(result.distance <= 15);
});

// Test 3: Contestant outside 15 metres
test("Rejects dipping outside 15 metres", () => {

    const distantLocation = {
        ...location,
        latitude: 51.5084
    };

    const result = checkDippingEligibility(
        distantLocation,
        checkpoint
    );

    assert.equal(result.eligible, false);
    assert.equal(result.withinRange, false);
});

// Test 4: Poor GPS accuracy
test("Rejects dipping with poor GPS accuracy", () => {

    const inaccurateLocation = {
        ...location,
        accuracy: 30
    };

    const result = checkDippingEligibility(
        inaccurateLocation,
        checkpoint
    );

    assert.equal(result.eligible, false);
    assert.equal(result.accurate, false);
});

// Test 5: Maximum permitted GPS accuracy
test("Accepts GPS accuracy of 15 metres", () => {

    const boundaryLocation = {
        ...location,
        accuracy: 15
    };

    const result = checkDippingEligibility(
        boundaryLocation,
        checkpoint
    );

    assert.equal(result.eligible, true);
});

// Test 6: Checkpoint without puzzle
test("Returns dip action for normal checkpoint", () => {

    assert.equal(
        getCheckpointAction(checkpoint),
        "dip"
    );
});

// Test 7: Checkpoint with puzzle
test("Returns puzzle action for puzzle checkpoint", () => {

    const puzzleCheckpoint = {
        ...checkpoint,
        puzzle: {
            question: "Example question",
            answers: ["A", "B"],
            correctAnswerIndex: 0
        }
    };

    assert.equal(
        getCheckpointAction(puzzleCheckpoint),
        "puzzle"
    );
});

// Test 8: Successful dipping attempt
test("Creates a valid dipping record", async (t) => {

    mockGPS(t, location);

    const result = await attemptDip(
        "contestant-1",
        "team-1",
        checkpoint
    );

    assert.equal(result.success, true);
    assert.equal(
        result.record.contestantId,
        "contestant-1"
    );
    assert.equal(result.record.teamId, "team-1");
    assert.equal(
        result.record.checkpointId,
        "checkpoint-1"
    );

    assert.ok(
        Number.isFinite(
            Date.parse(result.record.timestamp)
        )
    );
});

// Test 9: Failed dipping attempt
test("Rejects a distant dipping attempt", async (t) => {

    mockGPS(t, {
        ...location,
        latitude: 51.5084
    });

    const result = await attemptDip(
        "contestant-1",
        "team-1",
        checkpoint
    );

    assert.equal(result.success, false);
});

// Test 10: Puzzle required before dipping
test("Requires puzzle completion before dipping", async (t) => {

    mockGPS(t, location);

    const puzzleCheckpoint = {
        ...checkpoint,
        puzzle: {
            question: "Example question",
            answers: ["A", "B"],
            correctAnswerIndex: 0
        }
    };

    const result = await attemptDip(
        "contestant-1",
        "team-1",
        puzzleCheckpoint
    );

    assert.equal(result.requiresPuzzle, true);
    assert.equal(result.record, undefined);
});

