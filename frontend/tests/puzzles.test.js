import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
    createPuzzle,
    createCheckpointPuzzle,
    getContestantPuzzle,
    validateAnswer,
    submitPuzzleAnswer
} from "../src/services/puzzles.js";

import {
    createCheckpoint,
    getCheckpoints,
    deleteCheckpoint
} from "../src/services/checkpoints.js";

// Example puzzle data
const question = "What is 2 + 2?";
const answers = ["3", "4", "5", "6"];
const correctAnswerIndex = 1;

// Simulated GPS location
const location = {
    latitude: 51.5074,
    longitude: -0.1278,
    accuracy: 5
};

// Resets checkpoints before each test
beforeEach(() => {

    for (const checkpoint of getCheckpoints()) {
        deleteCheckpoint(checkpoint.id);
    }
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

// Creates a checkpoint containing a puzzle
function setupCheckpoint() {

    const checkpoint = createCheckpoint(
        "Checkpoint 1",
        location.latitude,
        location.longitude
    );

    return createCheckpointPuzzle(
        checkpoint.id,
        question,
        answers,
        correctAnswerIndex
    );
}

// Test 1: Creates a valid puzzle
test("Creates a valid multiple-choice puzzle", () => {

    const puzzle = createPuzzle(
        question,
        answers,
        correctAnswerIndex
    );

    assert.ok(puzzle.id);
    assert.equal(puzzle.question, question);
    assert.deepEqual(puzzle.answers, answers);
    assert.equal(puzzle.correctAnswerIndex, 1);
});

// Test 2: Rejects empty questions
test("Rejects empty puzzle questions", () => {

    assert.throws(
        () => createPuzzle("", answers, 1),
        /Puzzle question is required/
    );
});

// Test 3: Rejects insufficient answers
test("Rejects puzzles with fewer than two answers", () => {

    assert.throws(
        () => createPuzzle(question, ["4"], 0),
        /A puzzle must contain between 2 and 4 answers/
    );
});

// Test 4: Rejects too many answers
test("Rejects puzzles with more than four answers", () => {

    assert.throws(
        () => createPuzzle(
            question,
            ["1", "2", "3", "4", "5"],
            3
        ),
        /A puzzle must contain between 2 and 4 answers/
    );
});

// Test 5: Rejects any empty answers
test("Rejects empty puzzle answers", () => {

    assert.throws(
        () => createPuzzle(
            question,
            ["", "4"],
            1
        ),
        /Answers cannot be empty/
    );
});

// Test 6: Rejects invalid correct answer index
test("Rejects invalid correct answer index", () => {

    assert.throws(
        () => createPuzzle(question, answers, 10),
        /Invalid correct answer/
    );
});

// Test 7: Attaches a puzzle to a checkpoint
test("Attaches a puzzle to a checkpoint", () => {

    const checkpoint = setupCheckpoint();

    assert.ok(checkpoint.puzzle);
    assert.equal(checkpoint.puzzle.question, question);
});

// Test 8: Retrieves contestant puzzle
test("Does not include correct answer in contestant puzzle", () => {

    const checkpoint = setupCheckpoint();

    const puzzle = getContestantPuzzle(
        checkpoint.id
    );

    assert.equal(puzzle.question, question);
    assert.deepEqual(puzzle.answers, answers);

    assert.equal(
        Object.hasOwn(puzzle, "correctAnswerIndex"),
        false
    );
});

// Test 9: Checkpoint without puzzle
test("Returns null when checkpoint has no puzzle", () => {

    const checkpoint = createCheckpoint(
        "Checkpoint 1",
        location.latitude,
        location.longitude
    );

    assert.equal(
        getContestantPuzzle(checkpoint.id),
        null
    );
});

// Test 10: Validates correct answer
test("Accepts the correct answer", () => {

    const puzzle = createPuzzle(
        question,
        answers,
        correctAnswerIndex
    );

    assert.equal(
        validateAnswer(puzzle, 1),
        true
    );
});

// Test 11: Validates incorrect answer
test("Rejects an incorrect answer", () => {

    const puzzle = createPuzzle(
        question,
        answers,
        correctAnswerIndex
    );

    assert.equal(
        validateAnswer(puzzle, 0),
        false
    );
});

// Test 12: Rejects invalid answer selection
test("Rejects invalid answer selections", () => {

    const puzzle = createPuzzle(
        question,
        answers,
        correctAnswerIndex
    );

    assert.throws(
        () => validateAnswer(puzzle, 10),
        /Invalid answer selection/
    );
});

// Test 13: Successful puzzle submission
test("Creates a record for a correct puzzle answer", async (t) => {

    mockGPS(t, location);

    const checkpoint = setupCheckpoint();

    const result = await submitPuzzleAnswer(
        "contestant-1",
        "team-1",
        checkpoint.id,
        1
    );

    assert.equal(result.success, true);
    assert.equal(result.correct, true);

    assert.equal(
        result.record.checkpointId,
        checkpoint.id
    );

    assert.equal(
        result.record.contestantId,
        "contestant-1"
    );

    assert.equal(
        result.record.teamId,
        "team-1"
    );
});

// Test 14: Incorrect puzzle submission
test("Rejects incorrect puzzle submissions", async (t) => {

    mockGPS(t, location);

    const checkpoint = setupCheckpoint();

    const result = await submitPuzzleAnswer(
        "contestant-1",
        "team-1",
        checkpoint.id,
        0
    );

    assert.equal(result.success, false);
    assert.equal(result.correct, false);
    assert.equal(result.record, undefined);
});

// Test 15: Submission outside dipping range
test("Rejects puzzle submissions outside dipping range", async (t) => {

    mockGPS(t, {
        ...location,
        latitude: 51.5084
    });

    const checkpoint = setupCheckpoint();

    const result = await submitPuzzleAnswer(
        "contestant-1",
        "team-1",
        checkpoint.id,
        1
    );

    assert.equal(result.success, false);
    assert.equal(result.record, undefined);
});

// Test 16: Poor GPS accuracy
test("Rejects puzzle submissions with poor GPS accuracy", async (t) => {

    mockGPS(t, {
        ...location,
        accuracy: 30
    });

    const checkpoint = setupCheckpoint();

    const result = await submitPuzzleAnswer(
        "contestant-1",
        "team-1",
        checkpoint.id,
        1
    );

    assert.equal(result.success, false);
    assert.equal(result.record, undefined);
});

