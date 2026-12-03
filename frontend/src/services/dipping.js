
import {
    calculateDistance,
    DIPPING_RADIUS
} from "./distance.js";

import {
    getCurrentLocation
} from "./geolocation.js";

// Maximum acceptable reported GPS uncertainty
export const MAX_GPS_ACCURACY = 15;

// Checks whether a contestant can dip
export function checkDippingEligibility(
    location,
    checkpoint
) {
    const distance = calculateDistance(
        location.latitude,
        location.longitude,
        checkpoint.latitude,
        checkpoint.longitude
    );

    const accurate =
        Number.isFinite(location.accuracy) &&
        location.accuracy >= 0 &&
        location.accuracy <= MAX_GPS_ACCURACY;

    const withinRange = distance <= DIPPING_RADIUS;

    return {
        eligible: accurate && withinRange,
        distance: distance,
        withinRange: withinRange,
        accurate: accurate,
        accuracy: location.accuracy
    };
}

// Determines which action should be displayed
export function getCheckpointAction(checkpoint) {
    return checkpoint.puzzle ? "puzzle" : "dip";
}

// Attempts to dip at a checkpoint
export async function attemptDip(
    contestantId,
    teamId,
    checkpoint
) {
    const location = await getCurrentLocation();

    const result = checkDippingEligibility(
        location,
        checkpoint
    );

    if (!result.accurate) {
        return {
            success: false,
            message: "GPS accuracy is too low."
        };
    }

    if (!result.withinRange) {
        return {
            success: false,
            message: "You must be within 15 metres.",
            distance: result.distance
        };
    }

    if (getCheckpointAction(checkpoint) === "puzzle") {
        return {
            success: false,
            requiresPuzzle: true,
            message: "Complete the checkpoint puzzle."
        };
    }

    // Prepares a dipping record for server submission
    const dipRecord = {
        contestantId: contestantId,
        teamId: teamId,
        checkpointId: checkpoint.id,
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        distance: result.distance,
        timestamp: new Date().toISOString()
    };

    return {
        success: true,
        message: "Dip is eligible for submission.",
        record: dipRecord
    };
}

