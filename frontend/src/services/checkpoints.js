
import { calculateDistance } from "./distance.js";

// Temporary course storage
const checkpoints = [];
let homeBase = null;

// Validates GPS coordinates
export function validateCoordinates(latitude, longitude) {

    return (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
    );
}

// Creates a brand new checkpoint
export function createCheckpoint(
    name,
    latitude,
    longitude
) {
    if (typeof name !== "string" || !name.trim()) {
        throw new Error("Checkpoint name is required.");
    }

    if (!validateCoordinates(latitude, longitude)) {
        throw new Error("Invalid GPS coordinates.");
    }

    const checkpoint = {
        id: crypto.randomUUID(),
        name: name.trim(),
        latitude: latitude,
        longitude: longitude,
        puzzle: null,
        createdAt: new Date().toISOString()
    };

    checkpoints.push(checkpoint);

    return structuredClone(checkpoint);
}

// Retrieves all checkpoints
export function getCheckpoints() {
    return structuredClone(checkpoints);
}

// Finds a checkpoint by its ID
export function getCheckpointById(checkpointId) {

    const checkpoint = checkpoints.find(
        item => item.id === checkpointId
    );

    return checkpoint
        ? structuredClone(checkpoint)
        : null;
}

// Updates an existing checkpoint
export function updateCheckpoint(
    checkpointId,
    name,
    latitude,
    longitude
) {
    const checkpoint = checkpoints.find(
        item => item.id === checkpointId
    );

    if (!checkpoint) {
        throw new Error("Checkpoint not found.");
    }

    if (typeof name !== "string" || !name.trim()) {
        throw new Error("Checkpoint name is required.");
    }

    if (!validateCoordinates(latitude, longitude)) {
        throw new Error("Invalid GPS coordinates.");
    }

    checkpoint.name = name.trim();
    checkpoint.latitude = latitude;
    checkpoint.longitude = longitude;

    return structuredClone(checkpoint);
}

// Deletes a checkpoint
export function deleteCheckpoint(checkpointId) {

    const index = checkpoints.findIndex(
        item => item.id === checkpointId
    );

    if (index === -1) {
        throw new Error("Checkpoint not found.");
    }

    checkpoints.splice(index, 1);

    return true;
}

// Attaches a puzzle to a checkpoint
export function attachPuzzle(checkpointId, puzzle) {

    const checkpoint = checkpoints.find(
        item => item.id === checkpointId
    );

    if (!checkpoint) {
        throw new Error("Checkpoint not found.");
    }

    if (!puzzle || typeof puzzle !== "object") {
        throw new Error("Invalid puzzle.");
    }

    checkpoint.puzzle = structuredClone(puzzle);

    return structuredClone(checkpoint);
}

// Sets the event's home base
export function setHomeBase(latitude, longitude) {

    if (!validateCoordinates(latitude, longitude)) {
        throw new Error("Invalid GPS coordinates.");
    }

    homeBase = {
        id: crypto.randomUUID(),
        name: "Home Base",
        latitude: latitude,
        longitude: longitude
    };

    return structuredClone(homeBase);
}

// Retrieves the home base
export function getHomeBase() {
    return homeBase
        ? structuredClone(homeBase)
        : null;
}

// Finds the nearest unvisited checkpoint
export function getNearestCheckpoint(
    latitude,
    longitude,
    completedCheckpointIds = []
) {
    if (!validateCoordinates(latitude, longitude)) {
        throw new Error("Invalid GPS coordinates.");
    }

    let nearestCheckpoint = null;
    let shortestDistance = Infinity;

    for (const checkpoint of checkpoints) {

        if (completedCheckpointIds.includes(checkpoint.id)) {
            continue;
        }

        const distance = calculateDistance(
            latitude,
            longitude,
            checkpoint.latitude,
            checkpoint.longitude
        );

        if (distance < shortestDistance) {
            shortestDistance = distance;
            nearestCheckpoint = checkpoint;
        }
    }

    if (!nearestCheckpoint) {
        return null;
    }

    return {
        checkpoint: structuredClone(nearestCheckpoint),
        distance: shortestDistance
    };
}

