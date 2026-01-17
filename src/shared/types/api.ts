export type InitResponse = {
  type: 'init';
  postId: string;
  username: string;
  stats: UserStats;
};

export type UserStats = {
  wins: number;
  losses: number;
  highScore: number;
};

export type SubmitScoreRequest = {
  score: number;
  mode: 'SOLO' | 'LOBBY' | 'DUEL';
  result?: 'WIN' | 'LOSS'; // For Duel/Lobby outcomes
};

export type SubmitScoreResponse = {
  success: true;
  newStats: UserStats;
};

// Lobby Types
export type LobbyStatus = 'WAITING' | 'STARTING' | 'IN_GAME' | 'FINISHED';

export type LobbyJoinResponse = {
  lobbyId: string;
  status: LobbyStatus;
  playerCount: number;
};

export type LobbyStatusResponse = {
  lobbyId: string;
  status: LobbyStatus;
  players: string[];
  startTime?: number; // Unix timestamp
};

export type LobbyListResponse = {
  lobbies: string[];
};

// Duel Types
export type CreateDuelRequest = {
  category: string;
};

export type CreateDuelResponse = {
  code: string;
  shareUrl: string;
};

export type DuelChallengeRequest = {
  targetUsername: string; // Optional if generic
  seed: number;
};

export type DuelChallengeResponse = {
  challengeId: string;
  shareUrl: string;
};

export type SaveDuelRequest = {
  code: string;
  player1Score: number;
  category: string;
};

export type GetDuelResponse = {
  found: boolean;
  score?: number;
  category?: string;
  player1?: string;
};

// Share Types
export type SubmitCommentRequest = {
  score: number;
  category: string;
  mode: string;
};
