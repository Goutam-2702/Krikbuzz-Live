export interface TeamRoster {
  batters: string[];
  bowlers: string[];
}

const DEMO_ROSTERS: Record<string, TeamRoster> = {
  'Mumbai Mavericks': {
    batters: [
      'Aarav Sharma',
      'Ishaan Verma',
      'Surya Nair',
      'Tilak Reddy',
      'Hardik Patel',
      'Rohan Kulkarni',
      'Devansh Mehta',
      'Arjun Chawla',
      'Jasprit Gill',
      'Varun Rao',
      'Akash Deshmukh',
    ],
    bowlers: [
      'Jasprit Gill',
      'Akash Deshmukh',
      'Hardik Patel',
      'Arjun Chawla',
      'Varun Rao',
    ],
  },
  'Bengaluru Strikers': {
    batters: [
      'Viraj Kohli',
      'Fafdu Plessis',
      'Rajat Patidar',
      'Glenn Maxwell',
      'Cameron Green',
      'Dinesh Karthik',
      'Mahipal Lomror',
      'Karn Sharma',
      'Mohammed Siraj',
      'Yash Dayal',
      'Lockie Ferguson',
    ],
    bowlers: [
      'Mohammed Siraj',
      'Yash Dayal',
      'Lockie Ferguson',
      'Karn Sharma',
      'Cameron Green',
    ],
  },
};

export function getTeamRoster(teamName: string): TeamRoster {
  const known = DEMO_ROSTERS[teamName];
  if (known) {
    return known;
  }

  const prefix = teamName.split(/\s+/)[0] || 'Player';
  const batters = Array.from({ length: 11 }, (_, i) => `${prefix} Batter ${i + 1}`);
  const bowlers = Array.from({ length: 5 }, (_, i) => `${prefix} Bowler ${i + 1}`);
  return { batters, bowlers };
}

export function getOpeningLineup(battingTeam: string, bowlingTeam: string): {
  striker: string;
  nonStriker: string;
  currentBowler: string;
} {
  const bat = getTeamRoster(battingTeam);
  const bowl = getTeamRoster(bowlingTeam);
  return {
    striker: bat.batters[0],
    nonStriker: bat.batters[1],
    currentBowler: bowl.bowlers[0],
  };
}

export function getNextBatter(battingTeam: string, wicketsFallen: number): string {
  const bat = getTeamRoster(battingTeam);
  const index = Math.min(wicketsFallen + 1, bat.batters.length - 1);
  return bat.batters[index];
}

export function getBowlerForOver(bowlingTeam: string, overIndex: number): string {
  const bowl = getTeamRoster(bowlingTeam);
  return bowl.bowlers[overIndex % bowl.bowlers.length];
}
