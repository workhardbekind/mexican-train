import type { PlacedTile } from "@/lib/domino-engine";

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

// ─── Virtual Game (Domino Tile Simulation) ────────────────────────────────────

export type { Tile, PlacedTile } from "@/lib/domino-engine";

export type VirtualGamePhase = "idle" | "playing" | "round_over";

/**
 * Public game state broadcast to all clients in the room.
 * Does NOT include individual player hands (those are sent privately).
 */
export interface VirtualGamePublicState {
  phase: VirtualGamePhase;
  engine: number;
  playerOrder: string[]; // player IDs in turn order
  currentPlayerIndex: number;
  boneyardCount: number;
  handSizes: Record<string, number>; // playerId → tile count
  trains: Record<string, PlacedTile[]>; // playerId → placed tiles
  mexicanTrain: PlacedTile[];
  publicTrains: string[]; // playerIds whose trains are open/public
  drawnThisTurn: boolean; // whether the current player has drawn this turn (can pass)
  /**
   * Set when a double (chicken foot) was played and has not yet been fully satisfied.
   * All players must play on this train before playing elsewhere.
   * tilesNeeded counts down from 3 to 0; doublePip is the pip all satisfaction
   * tiles must match (legs all connect to the same double, not the prior leg's end).
   */
  pendingDouble: { trainId: string; doublePip: number; tilesNeeded: number } | null;
  roundScores?: Record<string, number>; // set when phase === 'round_over'
}
