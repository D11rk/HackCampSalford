
import {
    getCheckpoints,
    getCheckpointById,
    getHomeBase
} from "./checkpoints.js";

import {
    startEventTimer,
    getEventDuration,
    finishEventTimer
} from "./timer.js";

import {
    checkDippingEligibility
} from "./dipping.js";

import {
    getCurrentLocation
} from "./geolocation.js";

import {
    getTeamById
} from "./teams.js";

// Temporary event storage
let currentEvent = null;

const dippingRecords = [];
const completedTeams = [];

// Creates new event
export function createEvent(eventName) {

    if (typeof eventName !== "string" ||
        !eventName.trim()) {
        throw new Error("Event name is required.");
    }

    if (currentEvent?.status === "active") {
        throw new Error("An event is already active.");
    }

    currentEvent = {
        id: crypto.randomUUID(),
        name: eventName.trim(),
        status: "pending",
        startTime: null,
        finishTime: null,
        createdAt: new Date().toISOString()
    };

    dippingRecords.length = 0;
    completedTeams.length = 0;

    return structuredClone(currentEvent);
}

// Retrieves the current event
export function getCurrentEvent() {
    return currentEvent
        ? structuredClone(currentEvent)
        : null;
}

// Starts the event
export function startEvent() {

    if (!currentEvent) {
        throw new Error("No event has been created.");
    }

    if (currentEvent.status !== "pending") {
        throw new Error("Event cannot be started.");
    }

    if (getCheckpoints().length === 0) {
        throw new Error("Create at least one checkpoint.");
    }

    if (!getHomeBase()) {
        throw new Error("Home Base must be configured.");
    }

    currentEvent.startTime = startEventTimer();
    currentEvent.status = "active";

    return structuredClone(currentEvent);
}

// Retrieves the elapsed event time
export function getEventTime() {

    if (!currentEvent?.startTime) {
        return "00:00:00";
    }

    return getEventDuration(
        currentEvent.startTime,
        currentEvent.finishTime ?? Date.now()
    );
}

// Saves a locally validated dipping record
export function recordDip(record) {

    if (currentEvent?.status !== "active") {
        throw new Error("The event is not active.");
    }

    if (!record?.contestantId ||
        !record?.teamId ||
        !record?.checkpointId) {
        throw new Error("Invalid dipping record.");
    }

    const team = getTeamById(record.teamId);
    const checkpoint = getCheckpointById(
        record.checkpointId
    );

    if (!team || !checkpoint) {
        throw new Error("Invalid team or checkpoint.");
    }

    if (!team.members.some(
        member => member.id === record.contestantId
    )) {
        throw new Error("Contestant is not a team member.");
    }

    if (completedTeams.some(
        item => item.teamId === record.teamId
    )) {
        throw new Error("Team has already finished.");
    }

    const duplicate = dippingRecords.some(
        item =>
            item.teamId === record.teamId &&
            item.checkpointId === record.checkpointId
    );

    if (duplicate) {
        throw new Error("Checkpoint already completed.");
    }

    const dip = {
        ...structuredClone(record),
        id: crypto.randomUUID(),
        eventId: currentEvent.id,
        recordedAt: new Date().toISOString()
    };

    dippingRecords.push(dip);

    return structuredClone(dip);
}

// Retrieves all dipping activity
export function getDippingRecords() {
    return structuredClone(dippingRecords);
}

// Retrieves completed checkpoints for a team
export function getCompletedCheckpoints(teamId) {

    return dippingRecords
        .filter(record => record.teamId === teamId)
        .map(record => record.checkpointId);
}

// Calculates a team's progress
export function getTeamProgress(teamId) {

    if (!getTeamById(teamId)) {
        throw new Error("Team not found.");
    }

    const checkpoints = getCheckpoints();
    const completedIds = getCompletedCheckpoints(teamId);

    const total = checkpoints.length;

    const completed = checkpoints.filter(
        checkpoint => completedIds.includes(checkpoint.id)
    ).length;

    return {
        teamId: teamId,
        completed: completed,
        total: total,
        remaining: total - completed,
        percentage: total === 0
            ? 0
            : Math.round((completed / total) * 100)
    };
}

// Completes the event at Home Base
export async function completeEvent(
    teamId,
    contestantId
) {

    if (currentEvent?.status !== "active") {
        throw new Error("Event is not active.");
    }

    const team = getTeamById(teamId);

    if (!team || !team.members.some(
        member => member.id === contestantId
    )) {
        throw new Error("Invalid team membership.");
    }

    if (completedTeams.some(
        item => item.teamId === teamId
    )) {
        throw new Error("Team has already finished.");
    }

    const homeBase = getHomeBase();

    if (!homeBase) {
        throw new Error("Home Base has not been set.");
    }

    const eventId = currentEvent.id;
    const location = await getCurrentLocation();

    const eligibility = checkDippingEligibility(
        location,
        homeBase
    );

    if (!eligibility.eligible) {
        return {
            success: false,
            message: "Move closer to Home Base or improve GPS accuracy.",
            distance: eligibility.distance
        };
    }

    // Rechecks state after retrieving GPS location
    if (currentEvent?.id !== eventId ||
        currentEvent.status !== "active" ||
        completedTeams.some(item => item.teamId === teamId)) {
        throw new Error("Event or team status has changed.");
    }

    const completion = {
        id: crypto.randomUUID(),
        eventId: eventId,
        teamId: teamId,
        contestantId: contestantId,
        ...finishEventTimer(currentEvent.startTime),
        progress: getTeamProgress(teamId)
    };

    completedTeams.push(completion);

    return {
        success: true,
        message: "Event completed.",
        record: structuredClone(completion)
    };
}

// Retrieves teams that have finished
export function getCompletedTeams() {
    return structuredClone(completedTeams);
}

// Allows the organiser to end the event
export function endEvent() {

    if (currentEvent?.status !== "active") {
        throw new Error("No active event.");
    }

    currentEvent.finishTime = new Date().toISOString();
    currentEvent.status = "completed";

    return structuredClone(currentEvent);
}

