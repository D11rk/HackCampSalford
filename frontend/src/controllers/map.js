import {
    getCurrentLocation,
    watchLocation,
    stopWatchingLocation,
    isGeolocationSupported
} from "../services/geolocation.js";

import {
    DIPPING_RADIUS
} from "../services/distance.js";

import {
    checkDippingEligibility
} from "../services/dipping.js";

import {
    createCheckpoint,
    getCheckpoints,
    getNearestCheckpoint,
    setHomeBase,
    getHomeBase
} from "../services/checkpoints.js";


// =========================================
// MAP INITIALISATION
// =========================================

const map = L.map("map").setView(
    [53.4830, -2.2700],
    16
);

L.tileLayer(
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        maxZoom: 19,
        attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }
).addTo(map);


// =========================================
// HTML ELEMENTS
// =========================================

const startButton =
    document.getElementById("start-gps");

const stopButton =
    document.getElementById("stop-gps");

const centreButton =
    document.getElementById("centre-map");

const gpsStatus =
    document.getElementById("gps-status");

const gpsDot =
    document.getElementById("gps-dot");

const latitudeDisplay =
    document.getElementById("latitude");

const longitudeDisplay =
    document.getElementById("longitude");

const accuracyDisplay =
    document.getElementById("accuracy");

const checkpointName =
    document.getElementById("checkpoint-name");

const distanceDisplay =
    document.getElementById("distance");

const rangeStatus =
    document.getElementById("range-status");

const dipButton =
    document.getElementById("dip-button");

const dipMessage =
    document.getElementById("dip-message");


// =========================================
// APPLICATION STATE
// =========================================

let currentLocation = null;
let nearestCheckpoint = null;
let userMarker = null;
let accuracyCircle = null;
let watchId = null;
let tracking = false;
let lastUpdate = 0;

const completedCheckpoints = [];


// =========================================
// DEMONSTRATION CHECKPOINTS
// =========================================

createCheckpoint(
    "Checkpoint 1",
    53.4830,
    -2.2700
);

createCheckpoint(
    "Checkpoint 2",
    53.4840,
    -2.2710
);

createCheckpoint(
    "Checkpoint 3",
    53.4825,
    -2.2720
);

setHomeBase(
    53.4835,
    -2.2690
);


// =========================================
// DISPLAY CHECKPOINTS
// =========================================

const checkpointLayers = new Map();

function displayCheckpoints() {

    getCheckpoints().forEach(checkpoint => {

        const coordinates = [
            checkpoint.latitude,
            checkpoint.longitude
        ];

        const marker = L.circleMarker(
            coordinates,
            {
                radius: 8,
                color: "#ffffff",
                weight: 2,
                fillColor: "#d50032",
                fillOpacity: 1
            }
        ).addTo(map);

        const popup = document.createElement("span");

        popup.textContent =
            `${checkpoint.name} — ${DIPPING_RADIUS}m radius`;

        marker.bindPopup(popup);

        const radius = L.circle(
            coordinates,
            {
                radius: DIPPING_RADIUS,
                color: "#d50032",
                fillColor: "#d50032",
                fillOpacity: 0.15
            }
        ).addTo(map);

        checkpointLayers.set(
            checkpoint.id,
            { marker, radius }
        );

    });

}


// =========================================
// DISPLAY HOME BASE
// =========================================

function displayHomeBase() {

    const homeBase = getHomeBase();

    if (!homeBase) {
        return;
    }

    const coordinates = [
        homeBase.latitude,
        homeBase.longitude
    ];

    L.circleMarker(
        coordinates,
        {
            radius: 10,
            color: "#ffffff",
            weight: 2,
            fillColor: "#15803d",
            fillOpacity: 1
        }
    )
    .addTo(map)
    .bindPopup("Home Base / Finish");

    L.circle(
        coordinates,
        {
            radius: DIPPING_RADIUS,
            color: "#15803d",
            fillOpacity: 0.15
        }
    ).addTo(map);

}


// =========================================
// UPDATE USER LOCATION
// =========================================

function updateLocation(location) {

    if (!tracking) {
        return;
    }

    currentLocation = location;
    lastUpdate = Date.now();

    const coordinates = [
        location.latitude,
        location.longitude
    ];

    latitudeDisplay.textContent =
        location.latitude.toFixed(6);

    longitudeDisplay.textContent =
        location.longitude.toFixed(6);

    accuracyDisplay.textContent =
        `${location.accuracy.toFixed(1)} metres`;

    gpsStatus.textContent =
        "GPS connected";

    gpsDot.className =
        "status-dot active";

    centreButton.disabled = false;

    if (!userMarker) {

        userMarker = L.circleMarker(
            coordinates,
            {
                radius: 8,
                color: "#ffffff",
                weight: 3,
                fillColor: "#2563eb",
                fillOpacity: 1
            }
        )
        .addTo(map)
        .bindPopup("Your current location");

        accuracyCircle = L.circle(
            coordinates,
            {
                radius: location.accuracy,
                color: "#2563eb",
                fillOpacity: 0.1,
                interactive: false
            }
        ).addTo(map);

        map.setView(coordinates, 18);

    } else {

        userMarker.setLatLng(coordinates);

        accuracyCircle.setLatLng(coordinates);

        accuracyCircle.setRadius(
            location.accuracy
        );

    }

    updateNearestCheckpoint();

}


// =========================================
// FIND NEAREST CHECKPOINT
// =========================================

function updateNearestCheckpoint() {

    dipButton.disabled = true;

    if (!currentLocation || !tracking) {
        return;
    }

    const result = getNearestCheckpoint(
        currentLocation.latitude,
        currentLocation.longitude,
        completedCheckpoints
    );

    if (!result) {

        nearestCheckpoint = null;

        checkpointName.textContent =
            "All checkpoints completed";

        distanceDisplay.textContent = "--";

        rangeStatus.textContent =
            "Return to Home Base.";

        rangeStatus.className =
            "alert alert-success";

        return;

    }

    nearestCheckpoint = result.checkpoint;

    checkpointName.textContent =
        nearestCheckpoint.name;

    const eligibility = checkDippingEligibility(
        currentLocation,
        nearestCheckpoint
    );

    distanceDisplay.textContent =
        eligibility.distance.toFixed(1);

    if (Date.now() - lastUpdate > 30000) {

        rangeStatus.textContent =
            "Waiting for a fresh GPS update.";

        rangeStatus.className =
            "alert alert-warning";

    } else if (!eligibility.accurate) {

        rangeStatus.textContent =
            "GPS accuracy is too low. Move to an open area.";

        rangeStatus.className =
            "alert alert-warning";

    } else if (eligibility.eligible) {

        rangeStatus.textContent =
            "You are within dipping range!";

        rangeStatus.className =
            "alert alert-success";

        dipButton.disabled = false;

    } else {

        rangeStatus.textContent =
            "You are outside the 15-metre dipping radius.";

        rangeStatus.className =
            "alert alert-error";

    }

}


// =========================================
// GPS ERROR HANDLING
// =========================================

function handleLocationError(error) {

    gpsStatus.textContent =
        error?.message || String(error);

    gpsDot.className =
        "status-dot inactive";

    currentLocation = null;
    nearestCheckpoint = null;

    dipButton.disabled = true;
    centreButton.disabled = true;

    rangeStatus.textContent =
        "Unable to verify your current location.";

    rangeStatus.className =
        "alert alert-error";

    distanceDisplay.textContent = "--";

}


// =========================================
// START GPS TRACKING
// =========================================

function startGPS() {

    if (tracking) {
        return;
    }

    if (!isGeolocationSupported()) {

        handleLocationError(
            new Error("GPS is not supported.")
        );

        return;

    }

    tracking = true;

    gpsStatus.textContent =
        "Searching for your location...";

    startButton.disabled = true;
    stopButton.disabled = false;

    try {

        watchId = watchLocation(
            updateLocation,
            handleLocationError
        );

    } catch (error) {

        stopGPS();
        handleLocationError(error);

    }

}


// =========================================
// STOP GPS TRACKING
// =========================================

function stopGPS() {

    tracking = false;

    if (watchId !== null) {

        stopWatchingLocation(watchId);

        watchId = null;

    }

    currentLocation = null;
    nearestCheckpoint = null;

    gpsStatus.textContent =
        "GPS tracking stopped";

    gpsDot.className =
        "status-dot inactive";

    startButton.disabled = false;
    stopButton.disabled = true;
    centreButton.disabled = true;
    dipButton.disabled = true;

    latitudeDisplay.textContent = "--";
    longitudeDisplay.textContent = "--";
    accuracyDisplay.textContent = "--";
    distanceDisplay.textContent = "--";

    checkpointName.textContent =
        "Waiting for GPS...";

    rangeStatus.textContent =
        "Enable GPS to check your range.";

    rangeStatus.className =
        "alert alert-info";

    if (userMarker) {

        map.removeLayer(userMarker);
        userMarker = null;

    }

    if (accuracyCircle) {

        map.removeLayer(accuracyCircle);
        accuracyCircle = null;

    }

}


// =========================================
// CENTRE MAP ON USER
// =========================================

function centreMap() {

    if (!currentLocation) {
        return;
    }

    map.setView(
        [
            currentLocation.latitude,
            currentLocation.longitude
        ],
        18
    );

}


// =========================================
// TEST DIPPING FUNCTIONALITY
// =========================================

let dipInProgress = false;

async function performDip() {

    if (!nearestCheckpoint ||
        !tracking ||
        dipInProgress) {

        return;

    }

    const checkpoint = nearestCheckpoint;

    dipInProgress = true;
    dipButton.disabled = true;

    try {

        // Obtains a fresh location before dipping.

        const location =
            await getCurrentLocation();

        if (!tracking) {
            return;
        }

        const eligibility =
            checkDippingEligibility(
                location,
                checkpoint
            );

        updateLocation(location);

        if (!eligibility.eligible) {

            dipMessage.textContent =
                "Dip unsuccessful. Check your GPS and distance.";

            return;

        }

        completedCheckpoints.push(
            checkpoint.id
        );

        const layers = checkpointLayers.get(
            checkpoint.id
        );

        if (layers) {

            layers.marker.setStyle({
                fillColor: "#15803d"
            });

            layers.radius.setStyle({
                color: "#15803d",
                fillColor: "#15803d"
            });

        }

        dipMessage.textContent =
            `Test dip successful: ${checkpoint.name}`;

    } catch (error) {

        dipMessage.textContent =
            error?.message || String(error);

    } finally {

        dipInProgress = false;

        updateNearestCheckpoint();

    }

}


// =========================================
// EVENT LISTENERS
// =========================================

startButton.addEventListener(
    "click",
    startGPS
);

stopButton.addEventListener(
    "click",
    stopGPS
);

centreButton.addEventListener(
    "click",
    centreMap
);

dipButton.addEventListener(
    "click",
    performDip
);

const freshnessTimer = setInterval(() => {

    if (tracking && !dipInProgress) {
        updateNearestCheckpoint();
    }

}, 1000);

window.addEventListener("pagehide", () => {

    stopGPS();
    clearInterval(freshnessTimer);

});


// =========================================
// INITIALISE MAP
// =========================================

displayCheckpoints();

displayHomeBase();
