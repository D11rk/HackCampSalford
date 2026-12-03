import {
    attachPuzzle,
    getCheckpointById
} from "./checkpoints.js";

import {
    checkDippingEligibility
} from "./dipping.js";

import {
    getCurrentLocation
} from "./geolocation.js";

// Creates a multiple-choice puzzle
export function createPuzzle(
    question,
    answers,
    correctAnswerIndex
) {
    if (typeof question !== "string" ||
        !question.trim()) {
        throw new Error("Puzzle question is required.");
    }

    if (!Array.isArray(answers) ||
        answers.length < 2 ||
        answers.length > 4) {
        throw new Error(
            "A puzzle must contain between 2 and 4 answers."
        );
    }

    if (answers.some(answer =>
        typeof answer !== "string" || !answer.trim()
    )) {
        throw new Error("Answers cannot be empty.");
    }

    if (!Number.isInteger(correctAnswerIndex) ||
        correctAnswerIndex < 0 ||
        correctAnswerIndex >= answers.length) {
        throw new Error("Invalid correct answer.");
    }

    return {
        id: crypto.randomUUID(),
        question: question.trim(),
        answers: answers.map(answer => answer.trim()),
        correctAnswerIndex: correctAnswerIndex,
        createdAt: new Date().toISOString()
    };
}

// Creates and attach a puzzle to a checkpoint
export function createCheckpointPuzzle(
    checkpointId,
    question,
    answers,
    correctAnswerIndex
) {
    const puzzle = createPuzzle(
        question,
        answers,
        correctAnswerIndex
    );

    return attachPuzzle(checkpointId, puzzle);
}

// Retrieves puzzle without displaying the correct answer
export function getContestantPuzzle(checkpointId) {

    const checkpoint = getCheckpointById(checkpointId);

    if (!checkpoint || !checkpoint.puzzle) {
        return null;
    }

    const puzzle = checkpoint.puzzle;

    return {
        id: puzzle.id,
        question: puzzle.question,
        answers: [...puzzle.answers]
    };
}

// Validates the contestant's answer
export function validateAnswer(
    puzzle,
    selectedAnswerIndex
) {
    if (!puzzle) {
        throw new Error("Puzzle not found.");
    }

    if (!Number.isInteger(selectedAnswerIndex) ||
        selectedAnswerIndex < 0 ||
        selectedAnswerIndex >= puzzle.answers.length) {
        throw new Error("Invalid answer selection.");
    }

    return selectedAnswerIndex ===
           puzzle.correctAnswerIndex;
}

// Submits a checkpoint puzzle answer
export async function submitPuzzleAnswer(
    contestantId,
    teamId,
    checkpointId,
    selectedAnswerIndex
) {
    const checkpoint = getCheckpointById(checkpointId);

    if (!checkpoint || !checkpoint.puzzle) {
        throw new Error("Checkpoint puzzle not found.");
    }

    const location = await getCurrentLocation();

    const eligibility = checkDippingEligibility(
        location,
        checkpoint
    );

    if (!eligibility.eligible) {
        return {
            success: false,
            message: "You must be within dipping range with sufficient GPS accuracy."
        };
    }

    const correct = validateAnswer(
        checkpoint.puzzle,
        selectedAnswerIndex
    );

    if (!correct) {
        return {
            success: false,
            correct: false,
            message: "Incorrect answer. Please try again."
        };
    }

    // Prepares puzzle completion and dipping record
    return {
        success: true,
        correct: true,
        message: "Correct answer! Puzzle completed locally.",
        record: {
            contestantId: contestantId,
            teamId: teamId,
            checkpointId: checkpointId,
            puzzleId: checkpoint.puzzle.id,
            selectedAnswerIndex: selectedAnswerIndex,
            latitude: location.latitude,
            longitude: location.longitude,
            accuracy: location.accuracy,
            distance: eligibility.distance,
            timestamp: new Date().toISOString()
        }
    };
}

