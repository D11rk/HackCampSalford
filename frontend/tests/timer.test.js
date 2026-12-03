import test from "node:test";
import assert from "node:assert/strict";

import {
    startEventTimer,
    getElapsedSeconds,
    formatElapsedTime,
    getEventDuration,
    finishEventTimer
} from "../src/services/timer.js";

// Test 1: Valid start timestamp
test("Event timer generates a valid timestamp", () => {

    const startTime = startEventTimer();

    assert.ok(
        Number.isFinite(Date.parse(startTime))
    );
});

// Test 2: Calculates elapsed seconds
test("Timer calculates elapsed seconds correctly", () => {

    const start = "2026-01-01T10:00:00Z";
    const end = "2026-01-01T10:01:30Z";

    assert.equal(
        getElapsedSeconds(start, end),
        90
    );
});

// Test 3: Formats zero seconds
test("Timer formats zero seconds correctly", () => {

    assert.equal(
        formatElapsedTime(0),
        "00:00:00"
    );
});

// Test 4: Formats minutes and seconds
test("Timer formats minutes and seconds correctly", () => {

    assert.equal(
        formatElapsedTime(125),
        "00:02:05"
    );
});

// Test 5: Formats hours
test("Timer formats hours correctly", () => {

    assert.equal(
        formatElapsedTime(3661),
        "01:01:01"
    );
});

// Test 6: Prevents negative elapsed time
test("Timer prevents negative elapsed time", () => {

    const start = "2026-01-01T10:00:00Z";
    const end = "2026-01-01T09:59:00Z";

    assert.equal(
        getElapsedSeconds(start, end),
        0
    );
});

// Test 7: Rejects invalid timestamps
test("Timer rejects invalid timestamps", () => {

    assert.throws(
        () => getElapsedSeconds("invalid-date"),
        /Invalid event timestamp/
    );
});

// Test 8: Calculates formatted event duration
test("Event duration is calculated correctly", () => {

    const start = "2026-01-01T10:00:00Z";
    const end = "2026-01-01T11:30:15Z";

    assert.equal(
        getEventDuration(start, end),
        "01:30:15"
    );
});

// Test 9: Generates event completion record
test("Event completion generates a valid record", () => {

    const start = startEventTimer();
    const record = finishEventTimer(start);

    assert.equal(record.startTime, start);

    assert.ok(
        Number.isFinite(Date.parse(record.finishTime))
    );

    assert.ok(record.elapsedSeconds >= 0);

    assert.equal(
        record.duration,
        formatElapsedTime(record.elapsedSeconds)
    );
});

