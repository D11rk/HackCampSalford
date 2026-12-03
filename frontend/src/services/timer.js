
// Creates an event start timestamp
export function startEventTimer() {
    return new Date().toISOString();
}

// Calculates total elapsed time in seconds
export function getElapsedSeconds(
    startTime,
    endTime = Date.now()
) {
    const start = new Date(startTime).getTime();
    const end = new Date(endTime).getTime();

    if (!Number.isFinite(start) ||
        !Number.isFinite(end)) {
        throw new Error("Invalid event timestamp.");
    }

    return Math.max(
        0,
        Math.floor((end - start) / 1000)
    );
}

// Formats elapsed time as HH:MM:SS
export function formatElapsedTime(totalSeconds) {
    const seconds = Math.max(
        0,
        Math.floor(totalSeconds)
    );

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;

    return [
        hours,
        minutes,
        remainingSeconds
    ].map(value =>
        String(value).padStart(2, "0")
    ).join(":");
}

// Gets the formatted event duration
export function getEventDuration(
    startTime,
    endTime = Date.now()
) {
    return formatElapsedTime(
        getElapsedSeconds(startTime, endTime)
    );
}

// Updates the displayed timer every second
export function watchEventTimer(startTime, onUpdate) {

    onUpdate(getEventDuration(startTime));

    return setInterval(() => {
        onUpdate(getEventDuration(startTime));
    }, 1000);
}

// Stops updating the displayed timer
export function stopWatchingTimer(timerId) {
    clearInterval(timerId);
}

// Prepares an event completion record
export function finishEventTimer(startTime) {
    const finishTime = new Date().toISOString();

    return {
        startTime: startTime,
        finishTime: finishTime,
        elapsedSeconds: getElapsedSeconds(
            startTime,
            finishTime
        ),
        duration: getEventDuration(
            startTime,
            finishTime
        )
    };
}

