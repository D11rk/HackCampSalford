import test from "node:test";
import assert from "node:assert/strict";

import {
    isGeolocationSupported,
    getCurrentLocation,
    watchLocation,
    stopWatchingLocation
} from "../src/services/geolocation.js";

// Simulated GPS position
const mockPosition = {
    coords: {
        latitude: 51.5074,
        longitude: -0.1278,
        accuracy: 5
    },
    timestamp: 1767261600000
};

// Temporarily replaces the browser navigator
function mockNavigator(t, navigatorValue) {

    const original = Object.getOwnPropertyDescriptor(
        globalThis,
        "navigator"
    );

    Object.defineProperty(globalThis, "navigator", {
        configurable: true,
        value: navigatorValue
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

// Test 1: Geolocation is supported
test("Detects geolocation support", (t) => {

    mockNavigator(t, {
        geolocation: {}
    });

    assert.equal(
        isGeolocationSupported(),
        true
    );
});

// Test 2: Geolocation is unsupported
test("Detects unsupported geolocation", (t) => {

    mockNavigator(t, {});

    assert.equal(
        isGeolocationSupported(),
        false
    );
});

// Test 3: Retrieves current GPS location
test("Retrieves current GPS location", async (t) => {

    mockNavigator(t, {
        geolocation: {
            getCurrentPosition(success) {
                success(mockPosition);
            }
        }
    });

    const location = await getCurrentLocation();

    assert.equal(location.latitude, 51.5074);
    assert.equal(location.longitude, -0.1278);
    assert.equal(location.accuracy, 5);
    assert.equal(
        location.timestamp,
        mockPosition.timestamp
    );
});

// Test 4: Handles denied GPS permission
test("Handles denied GPS permission", async (t) => {

    mockNavigator(t, {
        geolocation: {
            getCurrentPosition(success, error) {
                error({
                    code: 1,
                    message: "Permission denied"
                });
            }
        }
    });

    await assert.rejects(
        () => getCurrentLocation()
    );
});

// Test 5: Handles unavailable GPS position
test("Handles unavailable GPS position", async (t) => {

    mockNavigator(t, {
        geolocation: {
            getCurrentPosition(success, error) {
                error({
                    code: 2,
                    message: "Position unavailable"
                });
            }
        }
    });

    await assert.rejects(
        () => getCurrentLocation()
    );
});

// Test 6: Handles GPS timeout
test("Handles GPS timeout", async (t) => {

    mockNavigator(t, {
        geolocation: {
            getCurrentPosition(success, error) {
                error({
                    code: 3,
                    message: "Location request timed out"
                });
            }
        }
    });

    await assert.rejects(
        () => getCurrentLocation()
    );
});

// Test 7: Watches GPS location
test("Starts continuous GPS tracking", (t) => {

    mockNavigator(t, {
        geolocation: {
            watchPosition(success) {
                success(mockPosition);
                return 123;
            }
        }
    });

    let receivedLocation = null;

    const watchId = watchLocation(
        location => {
            receivedLocation = location;
        },
        () => assert.fail("Unexpected GPS error")
    );

    assert.equal(watchId, 123);
    assert.equal(receivedLocation.latitude, 51.5074);
    assert.equal(receivedLocation.longitude, -0.1278);
    assert.equal(receivedLocation.accuracy, 5);
});

// Test 8: Stops GPS tracking
test("Stops continuous GPS tracking", (t) => {

    let clearedWatchId = null;

    mockNavigator(t, {
        geolocation: {
            clearWatch(watchId) {
                clearedWatchId = watchId;
            }
        }
    });

    stopWatchingLocation(123);

    assert.equal(clearedWatchId, 123);
});

