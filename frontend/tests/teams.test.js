import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
    createTeam,
    getTeams,
    getTeamById,
    joinTeam,
    getTeamMembers,
    leaveTeam,
    deleteTeam
} from "../src/services/teams.js";

// Resets temporary team storage before each test
beforeEach(() => {

    for (const team of getTeams()) {

        for (const member of team.members) {
            leaveTeam(team.id, member.id);
        }

        deleteTeam(team.id);
    }
});

// Test 1: Creates a team
test("Creates a new team successfully", () => {

    const team = createTeam("Team Alpha");

    assert.ok(team.id);
    assert.equal(team.name, "Team Alpha");
    assert.deepEqual(team.members, []);
});

// Test 2: Rejects empty team names
test("Rejects empty team names", () => {

    assert.throws(
        () => createTeam("   "),
        /Team name is required/
    );
});

// Test 3: Rejects duplicate team names
test("Prevents duplicate team names", () => {

    createTeam("Team Alpha");

    assert.throws(
        () => createTeam("team alpha"),
        /Team already exists/
    );
});

// Test 4: Retrieves all teams
test("Retrieves all available teams", () => {

    createTeam("Team Alpha");
    createTeam("Team Bravo");
    createTeam("Team Charlie");

    assert.equal(getTeams().length, 3);
});

// Test 5: Retrieves a team by ID
test("Retrieves a team by its ID", () => {

    const team = createTeam("Team Alpha");

    const result = getTeamById(team.id);

    assert.equal(result.id, team.id);
    assert.equal(result.name, "Team Alpha");
});

// Test 6: Retrieves a nonexistent team
test("Returns null for an unknown team", () => {

    assert.equal(
        getTeamById("invalid-team"),
        null
    );
});

// Test 7: Joins a team
test("Allows a contestant to join a team", () => {

    const team = createTeam("Team Alpha");

    const contestant = joinTeam(
        team.id,
        "contestant-1",
        "Contestant One"
    );

    assert.equal(contestant.id, "contestant-1");
    assert.equal(contestant.name, "Contestant One");
    assert.equal(getTeamMembers(team.id).length, 1);
});

// Test 8: Prevents multiple team memberships
test("Prevents contestants joining multiple teams", () => {

    const teamOne = createTeam("Team Alpha");
    const teamTwo = createTeam("Team Bravo");

    joinTeam(
        teamOne.id,
        "contestant-1",
        "Contestant One"
    );

    assert.throws(
        () => joinTeam(
            teamTwo.id,
            "contestant-1",
            "Contestant One"
        ),
        /Contestant already belongs to a team/
    );
});

// Test 9: Rejects invalid contestant details
test("Rejects invalid contestant details", () => {

    const team = createTeam("Team Alpha");

    assert.throws(
        () => joinTeam(
            team.id,
            "",
            ""
        ),
        /Invalid contestant details/
    );
});

// Test 10: Joins a nonexistent team
test("Rejects joining an unknown team", () => {

    assert.throws(
        () => joinTeam(
            "invalid-team",
            "contestant-1",
            "Contestant One"
        ),
        /Team not found/
    );
});

// Test 11: Leaves a team
test("Allows a contestant to leave a team", () => {

    const team = createTeam("Team Alpha");

    joinTeam(
        team.id,
        "contestant-1",
        "Contestant One"
    );

    assert.equal(
        leaveTeam(team.id, "contestant-1"),
        true
    );

    assert.equal(getTeamMembers(team.id).length, 0);
});

// Test 12: Deletes an empty team
test("Allows an empty team to be deleted", () => {

    const team = createTeam("Team Alpha");

    assert.equal(deleteTeam(team.id), true);
    assert.equal(getTeamById(team.id), null);
});

// Test 13: Prevents deletion of occupied teams
test("Prevents deletion of teams containing members", () => {

    const team = createTeam("Team Alpha");

    joinTeam(
        team.id,
        "contestant-1",
        "Contestant One"
    );

    assert.throws(
        () => deleteTeam(team.id),
        /Cannot delete a team containing members/
    );
});

// Test 14: Protects internal team data
test("Prevents external modification of team storage", () => {

    const team = createTeam("Team Alpha");

    const retrievedTeam = getTeamById(team.id);

    retrievedTeam.name = "Modified Name";

    assert.equal(
        getTeamById(team.id).name,
        "Team Alpha"
    );
});

