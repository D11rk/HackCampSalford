# Dip Radius – Radius Telematics UK Challenge

## Project Overview

Dip Radius is a location-based web application developed
for the Radius Telematics UK Challenge.

The application is designed to allow event organisers
to manage teams, GPS checkpoints, puzzles and events,
while contestants navigate to locations and complete
challenges.

Contestants must be within 15 metres of a designated
checkpoint to be eligible to dip or answer a puzzle.

## Project Objectives

- Provide a responsive, multi-platform web application.
- Allow organisers to create and manage teams.
- Support GPS-based dipping locations.
- Validate contestant proximity to checkpoints.
- Support multiple-choice puzzles.
- Record contestant and team dipping activity.
- Track event duration and team progress.
- Allow contestants to finish at a designated Home Base.
- Support future scalability and feature development.

## Technologies

- HTML5 (planned user interface)
- CSS3 (planned responsive styling)
- JavaScript ES Modules
- Node.js 22
- Node.js Test Runner
- Git and GitHub
- GitHub Actions
- Browser Geolocation API
- Fetch API

## Project Structure

    HackCampSalford/
    ├── .github/
    │   └── workflows/
    │       └── ci.yml
    ├── frontend/
    │   ├── src/
    │   │   └── services/
    │   │       ├── api.js
    │   │       ├── checkpoints.js
    │   │       ├── dipping.js
    │   │       ├── distance.js
    │   │       ├── event.js
    │   │       ├── geolocation.js
    │   │       ├── puzzles.js
    │   │       ├── teams.js
    │   │       └── timer.js
    │   ├── tests/
    │   │   ├── api.test.js
    │   │   ├── checkpoints.test.js
    │   │   ├── dipping.test.js
    │   │   ├── distance.test.js
    │   │   ├── event.test.js
    │   │   ├── geolocation.test.js
    │   │   ├── puzzles.test.js
    │   │   ├── teams.test.js
    │   │   └── timer.test.js
    │   └── package.json
    ├── logs/
    └── README.md

## Frontend Services

| Service | Description |
| --- | --- |
| distance.js | Calculates geographical distance using the Haversine formula. |
| geolocation.js | Retrieves and monitors contestant GPS coordinates. |
| dipping.js | Validates dipping distance and GPS accuracy. |
| timer.js | Calculates and formats event duration. |
| teams.js | Manages teams and contestant membership. |
| checkpoints.js | Manages GPS checkpoints and Home Base. |
| puzzles.js | Creates puzzles and validates answers locally. |
| event.js | Manages event state, dipping records and team progress. |
| api.js | Provides an interface for future backend API integration. |

## Organiser Functionality

The frontend services support:

- Creating and managing teams.
- Creating GPS dipping locations.
- Updating and deleting checkpoints.
- Setting a Home Base location.
- Attaching multiple-choice puzzles.
- Starting and ending events.
- Recording dipping activity.
- Monitoring team progress.

## Contestant Functionality

The frontend services support:

- Joining a team.
- Retrieving current GPS coordinates.
- Checking distance to a checkpoint.
- Checking eligibility within a 15-metre radius.
- Answering multiple-choice puzzles.
- Recording successful dips locally.
- Tracking elapsed event time.
- Completing an event at Home Base.

## GPS Validation

The application uses the Haversine formula to calculate
the distance between two geographical coordinates.

The permitted dipping radius is 15 metres.

The current frontend implementation also requires
reported GPS accuracy to be 15 metres or better.

Browser location permissions must be enabled.
Geolocation requires HTTPS or localhost.

## Installation

Requirements:

- Node.js version 22 or newer.
- Git.
- A modern web browser.

Clone the repository:

    git clone https://github.com/D11rk/HackCampSalford.git

Navigate to the project:

    cd HackCampSalford

Switch to the frontend development branch:

    git checkout haroon

Navigate to the frontend directory:

    cd frontend

No external npm dependencies are currently required
for the frontend service tests.

## Automated Testing

Run the automated test suite using:

    npm test

The test suite covers:

- Geographical distance calculations.
- GPS functionality.
- Dipping eligibility.
- Event timing.
- Team management.
- Checkpoint management.
- Puzzle validation.
- Event management.
- Mocked API requests.

The corrected frontend test suite contains 135 tests.

## Continuous Integration

GitHub Actions is configured to automatically execute
the frontend test suite on relevant pushes and pull
requests.

The workflow:

1. Checks out the repository.
2. Configures Node.js 22.
3. Navigates to the frontend directory.
4. Executes the automated tests.
5. Reports test results.

The workflow configuration is located at:

    .github/workflows/ci.yml

## Security and Validation

The current frontend prototype includes:

- GPS proximity validation.
- GPS accuracy checks.
- Coordinate validation.
- Input validation.
- Local duplicate dip prevention.
- Team membership validation.
- API error handling.

Production security requires backend authentication,
authorisation, persistent storage and server-side
validation of event activity and puzzle answers.

## Current Development Status

- [x] Frontend service architecture
- [x] Distance calculations
- [x] GPS functionality
- [x] Dipping eligibility
- [x] Event timer
- [x] Team management
- [x] Checkpoint management
- [x] Puzzle functionality
- [x] Local event management
- [x] API communication layer
- [x] Automated unit tests
- [x] Continuous integration configuration
- [ ] User interface integration
- [ ] User authentication
- [ ] Backend integration
- [ ] Persistent database storage
- [ ] End-to-end testing
- [ ] Production deployment

## Current Limitations

The frontend services currently operate as a prototype.

Local application data is stored in memory and may
be lost when the page is refreshed.

API endpoints require agreement and integration with
the backend development team.

Client-side validation must not be treated as
authoritative security validation.

## Future Development

- Responsive administrator dashboard.
- Responsive contestant dashboard.
- Interactive GPS maps.
- Secure login and registration.
- Role-based access control.
- Persistent database storage.
- Live team rankings.
- Event reporting.
- Cross-device synchronisation.
- Continuous deployment.
- Mobile and browser compatibility testing.

## Development Workflow

Development should take place on separate branches.

Changes should be tested before submitting a pull
request to the main branch.

Team members should review changes before merging
them into the shared application.

## Project Context

HackCamp Salford

Radius Telematics UK Challenge

Developed as part of a collaborative software
development project.
