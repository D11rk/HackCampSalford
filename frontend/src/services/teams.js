
// Temporary team storage
const teams = [];

// Creates a new team
export function createTeam(teamName) {

    if (typeof teamName !== "string" ||
        !teamName.trim()) {
        throw new Error("Team name is required.");
    }

    const name = teamName.trim();

    const existingTeam = teams.find(
        team => team.name.toLowerCase() ===
                name.toLowerCase()
    );

    if (existingTeam) {
        throw new Error("Team already exists.");
    }

    const team = {
        id: crypto.randomUUID(),
        name: name,
        members: [],
        createdAt: new Date().toISOString()
    };

    teams.push(team);

    return structuredClone(team);
}

// Retrieves all teams
export function getTeams() {
    return structuredClone(teams);
}

// Finds a team by its ID
export function getTeamById(teamId) {

    const team = teams.find(
        team => team.id === teamId
    );

    return team ? structuredClone(team) : null;
}

// Allows a contestant to join a team
export function joinTeam(
    teamId,
    contestantId,
    contestantName
) {
    const team = teams.find(
        team => team.id === teamId
    );

    if (!team) {
        throw new Error("Team not found.");
    }

    if (!contestantId ||
        typeof contestantName !== "string" ||
        !contestantName.trim()) {
        throw new Error("Invalid contestant details.");
    }

    const existingMembership = teams.some(
        existingTeam => existingTeam.members.some(
            member => member.id === contestantId
        )
    );

    if (existingMembership) {
        throw new Error(
            "Contestant already belongs to a team."
        );
    }

    const contestant = {
        id: contestantId,
        name: contestantName.trim(),
        joinedAt: new Date().toISOString()
    };

    team.members.push(contestant);

    return structuredClone(contestant);
}

// Retrieves all members of a team
export function getTeamMembers(teamId) {

    const team = getTeamById(teamId);

    if (!team) {
        throw new Error("Team not found.");
    }

    return team.members;
}

// Removes contestant(s) from a team
export function leaveTeam(teamId, contestantId) {

    const team = teams.find(
        team => team.id === teamId
    );

    if (!team) {
        throw new Error("Team not found.");
    }

    const memberIndex = team.members.findIndex(
        member => member.id === contestantId
    );

    if (memberIndex === -1) {
        throw new Error("Contestant not found.");
    }

    team.members.splice(memberIndex, 1);

    return true;
}

// Deletes an empty team
export function deleteTeam(teamId) {

    const index = teams.findIndex(
        team => team.id === teamId
    );

    if (index === -1) {
        throw new Error("Team not found.");
    }

    if (teams[index].members.length > 0) {
        throw new Error(
            "Cannot delete a team containing members."
        );
    }

    teams.splice(index, 1);

    return true;
}

