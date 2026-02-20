// ─── Game Status ──────────────────────────────────────────────────────────────

export type GameStatus = "setup" | "active" | "completed";

// ─── Rule Variations ──────────────────────────────────────────────────────────

export interface GameRules {
  /** Player must play on a double before playing elsewhere (satisfy the double) */
  doubleSatisfaction: boolean;
  /** The orphan double rule — a lone double becomes public */
  orphanDoubles: boolean;
  /** Auto-make a player's train public after N consecutive failed turns */
  publicTrainAfterRounds: number | null;
  /** Chicken foot variant */
  chickenFoot: boolean;
}

// ─── Train State ──────────────────────────────────────────────────────────────

export interface PlayerTrainState {
  isPublic: boolean;
  isMarked: boolean;
}

export type TrainStateMap = Record<string, PlayerTrainState>; // playerId -> state

export interface MexicanTrainState {
  isPublic: boolean; // always true in standard rules
  isMarked: boolean;
}

// ─── Core Entities ────────────────────────────────────────────────────────────

export interface Score {
  id: string;
  pips: number;
  playerId: string;
  roundId: string;
}

export interface Player {
  id: string;
  name: string;
  color: string;
  position: number;
  gameId: string;
  scores: Score[];
}

export interface Round {
  id: string;
  number: number;
  engine: number;
  gameId: string;
  scores: Score[];
  completedAt: string | null;
  createdAt: string;
}

export interface Game {
  id: string;
  name: string | null;
  createdAt: string;
  updatedAt: string;
  status: GameStatus;
  startingDouble: number;
  scoreLimit: number | null;
  rules: GameRules;
  players: Player[];
  rounds: Round[];
}

// ─── Computed / Derived Types ─────────────────────────────────────────────────

export interface PlayerScore {
  player: Player;
  total: number;
  roundScores: (number | null)[];
  isLeader: boolean;
}

export interface GameSummary {
  id: string;
  name: string | null;
  createdAt: string;
  status: GameStatus;
  playerCount: number;
  roundCount: number;
  winner: string | null; // player name
}

// ─── API Response Shapes ──────────────────────────────────────────────────────

export interface ApiError {
  error: string;
}

// ─── Socket Event Payloads ────────────────────────────────────────────────────

export interface TrainUpdatedPayload {
  playerId: string;
  isPublic: boolean;
  isMarked: boolean;
}

export interface TrainsSyncPayload {
  trains: TrainStateMap;
  mexicanTrain: MexicanTrainState;
}
