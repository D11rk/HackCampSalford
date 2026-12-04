import test from "node:test";
import assert from "node:assert/strict";

import {
    DIPPING_RADIUS,
    calculateDistance,
    isWithinRange
} from "../src/services/distance.js";

// Tests the permitted dipping radius
test("Dipping radius is 15 metres", () => {

    assert.equal(DIPPING_RADIUS, 15);

});

// Tests identical GPS coordinates
test("Identical coordinates have zero distance", () => {

    const distance = calculateDistance(
        51.5074,
        -0.1278,
        51.5074,
        -0.1278
    );

    assert.equal(distance, 0);

});

// Tests a known geographical distance
test("One degree of latitude is approximately 111.2 km", () => {

    const distance = calculateDistance(
        0, 0, 1, 0
    );

    assert.ok(
        Math.abs(distance - 111195) < 1
    );

});

// Tests that distance works in both directions
test("Distance is symmetric", () => {

    const firstDistance = calculateDistance(
        51, 0, 52, 1
    );

    const secondDistance = calculateDistance(
        52, 1, 51, 0
    );

    assert.ok(
        Math.abs(firstDistance - secondDistance) < 0.001
    );

});

// Tests a checkpoint within dipping range
test("A nearby checkpoint is within range", () => {

    assert.equal(
        isWithinRange(0, 0, 0.0001, 0),
        true
    );

});

// Tests a checkpoint outside dipping range
test("A distant checkpoint is outside range", () => {

    assert.equal(
        isWithinRange(0, 0, 0.0002, 0),
        false
    );

});

// Tests locations close to the 15-metre boundary
test("Locations just inside and outside 15 metres are distinguished", () => {

    const degrees = metres =>
        metres / 6371000 * 180 / Math.PI;

    assert.equal(
        isWithinRange(0, 0, degrees(14.99), 0),
        true
    );

    assert.equal(
        isWithinRange(0, 0, degrees(15.01), 0),
        false
    );

});


