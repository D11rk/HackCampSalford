
// Maximum permitted dipping distance in metres
export const DIPPING_RADIUS = 15;

// Convert degrees into radians
function toRadians(degrees) {
    return degrees * (Math.PI / 180);
}

// Calculate the distance between two GPS locations
export function calculateDistance(lat1, lon1, lat2, lon2) {

    const earthRadius = 6371000;

    const latitudeDifference = toRadians(lat2 - lat1);
    const longitudeDifference = toRadians(lon2 - lon1);

    const a =
        Math.sin(latitudeDifference / 2) ** 2 +
        Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(longitudeDifference / 2) ** 2;

    const c = 2 * Math.atan2(
        Math.sqrt(a),
        Math.sqrt(Math.max(0, 1 - a))
    );

    return earthRadius * c;
}

// Check whether a contestant is within dipping range
export function isWithinRange(
    userLatitude,
    userLongitude,
    targetLatitude,
    targetLongitude
) {
    const distance = calculateDistance(
        userLatitude,
        userLongitude,
        targetLatitude,
        targetLongitude
    );

    return distance <= DIPPING_RADIUS;
}
