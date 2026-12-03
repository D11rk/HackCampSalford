
// GPS configuration
const gpsOptions = {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0
};

// Check whether geolocation is supported
export function isGeolocationSupported() {
    return typeof navigator !== "undefined" &&
           "geolocation" in navigator;
}

// Format GPS position data
function formatPosition(position) {
    return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        timestamp: position.timestamp
    };
}

// Retrieve the contestant's current location
export function getCurrentLocation() {
    return new Promise((resolve, reject) => {

        if (!isGeolocationSupported()) {
            reject(new Error("Geolocation is not supported."));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            position => resolve(formatPosition(position)),
            error => reject(new Error(getLocationError(error))),
            gpsOptions
        );
    });
}

// Continuously track the contestant's location
export function watchLocation(onSuccess, onError) {

    if (!isGeolocationSupported()) {
        onError("Geolocation is not supported.");
        return null;
    }

    return navigator.geolocation.watchPosition(
        position => onSuccess(formatPosition(position)),
        error => onError(getLocationError(error)),
        gpsOptions
    );
}

// Stops tracking the contestant's location
export function stopWatchingLocation(watchId) {
    if (isGeolocationSupported() && watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
    }
}

// Handles any GPS errors
export function getLocationError(error) {
    switch (error.code) {
        case 1:
            return "Location permission has been denied.";

        case 2:
            return "Current location is unavailable.";

        case 3:
            return "Location request has timed out.";

        default:
            return "An unknown location error has occurred.";
    }
}

