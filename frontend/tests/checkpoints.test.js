import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
    validateCoordinates,
    createCheckpoint,
    getCheckpoints,
    getCheckpointById,
    updateCheckpoint,
    deleteCheckpoint,
    attachPuzzle,
    setHomeBase,
    getHomeBase,
    getNearestCheckpoint
} from "../src/services/checkpoints.js";

// Resets checkpoint storage before each test
beforeEach(() => {

    for (const checkpoint of getCheckpoints()) {
        deleteCheckpoint(checkpoint.id);
    }
});

// Test 1: Valid GPS coordinates
test("Accepts valid GPS coordinates", () => {

    assert.equal(
        validateCoordinates(51.5074, -0.1278),
        true
    );
});

// Test 2: Invalid latitude
test("Rejects invalid latitude", () => {

    assert.equal(
        validateCoordinates(100, -0.1278),
        false
    );
});

// Test 3: Invalid longitude
test("Rejects invalid longitude", () => {

    assert.equal(
        validateCoordinates(51.5074, 200),
        false
    );
});

// Test 4: Invalid coordinate data types
test("Rejects non-numeric coordinates", () => {

    assert.equal(
        validateCoordinates("51.5074", "-0.1278"),
        false
    );
});

// Test 5: Creates a checkpoint
test("Creates a checkpoint successfully", () => {

    const checkpoint = createCheckpoint(
        "Checkpoint 1",
        51.5074,
        -0.1278
    );

    assert.ok(checkpoint.id);
    assert.equal(checkpoint.name, "Checkpoint 1");
    assert.equal(checkpoint.latitude, 51.5074);
    assert.equal(checkpoint.longitude, -0.1278);
    assert.equal(checkpoint.puzzle, null);
});

// Test 6: Rejects empty checkpoint name
test("Rejects empty checkpoint names", () => {

    assert.throws(
        () => createCheckpoint(
            "",
            51.5074,
            -0.1278
        ),
        /Checkpoint name is required/
    );
});

// Test 7: Rejects any invalid checkpoint coordinates
test("Rejects checkpoints with invalid coordinates", () => {

    assert.throws(
        () => createCheckpoint(
            "Invalid Checkpoint",
            100,
            200
        ),
        /Invalid GPS coordinates/
    );
});

// Test 8: Retrieves all checkpoints
test("Retrieves all checkpoints", () => {

    createCheckpoint("Checkpoint 1", 51.5074, -0.1278);
    createCheckpoint("Checkpoint 2", 51.5084, -0.1278);
    createCheckpoint("Checkpoint 3", 51.5094, -0.1278);

    assert.equal(getCheckpoints().length, 3);
});

// Test 9: Retrieves a checkpoint by ID
test("Retrieves a checkpoint by its ID", () => {

    const checkpoint = createCheckpoint(
        "Checkpoint 1",
        51.5074,
        -0.1278
    );

    const result = getCheckpointById(checkpoint.id);

    assert.equal(result.id, checkpoint.id);
    assert.equal(result.name, "Checkpoint 1");
});

// Test 10: Unknown checkpoint
test("Returns null for an unknown checkpoint", () => {

    assert.equal(
        getCheckpointById("invalid-checkpoint"),
        null
    );
});

// Test 11: Updates a checkpoint
test("Updates an existing checkpoint", () => {

    const checkpoint = createCheckpoint(
        "Checkpoint 1",
        51.5074,
        -0.1278
    );

    const updated = updateCheckpoint(
        checkpoint.id,
        "Updated Checkpoint",
        51.5084,
        -0.1288
    );

    assert.equal(updated.name, "Updated Checkpoint");
    assert.equal(updated.latitude, 51.5084);
    assert.equal(updated.longitude, -0.1288);
});

// Test 12: Deletes a checkpoint
test("Deletes an existing checkpoint", () => {

    const checkpoint = createCheckpoint(
        "Checkpoint 1",
        51.5074,
        -0.1278
    );

    assert.equal(
        deleteCheckpoint(checkpoint.id),
        true
    );

    assert.equal(
        getCheckpointById(checkpoint.id),
        null
    );
});

// Test 13: Attaches a puzzle
test("Attaches a puzzle to a checkpoint", () => {

    const checkpoint = createCheckpoint(
        "Checkpoint 1",
        51.5074,
        -0.1278
    );

    const puzzle = {
        id: "puzzle-1",
        question: "What is 2 + 2?",
        answers: ["3", "4", "5", "6"],
        correctAnswerIndex: 1
    };

    const updated = attachPuzzle(
        checkpoint.id,
        puzzle
    );

    assert.deepEqual(updated.puzzle, puzzle);
});

// Test 14: Configures the Home Base
test("Sets and retrieves Home Base", () => {

    const homeBase = setHomeBase(
        51.5074,
        -0.1278
    );

    assert.equal(homeBase.name, "Home Base");
    assert.equal(homeBase.latitude, 51.5074);
    assert.equal(homeBase.longitude, -0.1278);

    assert.deepEqual(getHomeBase(), homeBase);
});

// Test 15: Rejects invalid Home Base coordinates
test("Rejects invalid Home Base coordinates", () => {

    assert.throws(
        () => setHomeBase(100, 200),
        /Invalid GPS coordinates/
    );
});

// Test 16: Finds nearest checkpoint
test("Identifies the nearest checkpoint", () => {

    const nearest = createCheckpoint(
        "Checkpoint 1",
        51.5074,
        -0.1278
    );

    createCheckpoint(
        "Checkpoint 2",
        51.5094,
        -0.1278
    );

    const result = getNearestCheckpoint(
        51.5074,
        -0.1278
    );

    assert.equal(result.checkpoint.id, nearest.id);
    assert.equal(result.distance, 0);
});

// Test 17: Ignores completed checkpoints
test("Excludes completed checkpoints", () => {

    const first = createCheckpoint(
        "Checkpoint 1",
        51.5074,
        -0.1278
    );

    const second = createCheckpoint(
        "Checkpoint 2",
        51.5084,
        -0.1278
    );

    const result = getNearestCheckpoint(
        51.5074,
        -0.1278,
        [first.id]
    );

    assert.equal(result.checkpoint.id, second.id);
});

// Test 18: No available checkpoints
test("Returns null when no checkpoints remain", () => {

    const checkpoint = createCheckpoint(
        "Checkpoint 1",
        51.5074,
        -0.1278
    );

    assert.equal(
        getNearestCheckpoint(
            51.5074,
            -0.1278,
            [checkpoint.id]
        ),
        null
    );
});

// Test 19: Protects internal checkpoint data
test("Prevents external modification of checkpoint data", () => {

    const checkpoint = createCheckpoint(
        "Checkpoint 1",
        51.5074,
        -0.1278
    );

    const retrieved = getCheckpointById(
        checkpoint.id
    );

    retrieved.name = "Modified Checkpoint";

    assert.equal(
        getCheckpointById(checkpoint.id).name,
        "Checkpoint 1"
    );
});

