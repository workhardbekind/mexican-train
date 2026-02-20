import type { Game, Player, PlayerScore, Round } from "@/types";

// ─── Score Calculations ───────────────────────────────────────────────────────

/**
 * Get a player's pip count for a specific round. Returns null if not yet scored.
 */
export function getPlayerRoundScore(player: Player, round: Round): number | null {
  const score = player.scores.find((s) => s.roundId === round.id);
  return score?.pips ?? null;
}

/**
 * Calculate the running total for a player across all completed rounds.
 */
export function getPlayerTotal(player: Player): number {
  return player.scores.reduce((sum, score) => sum + score.pips, 0);
}

/**
 * Build the full scoreboard with per-round breakdown and running totals.
 * Lower total = better (fewer pips remaining = better performance).
 */
export function buildScoreboard(game: Game): PlayerScore[] {
  const sortedPlayers = [...game.players].sort((a, b) => a.position - b.position);
  const completedRounds = game.rounds.filter((r) => r.completedAt !== null);

  const scores: PlayerScore[] = sortedPlayers.map((player) => {
    const roundScores = completedRounds.map((round) => getPlayerRoundScore(player, round));
    const total = roundScores.reduce<number>((sum, s) => sum + (s ?? 0), 0);
    return { player, total, roundScores, isLeader: false };
  });

  // Mark the leader (lowest total, only meaningful after at least one round)
  if (completedRounds.length > 0 && scores.length > 0) {
    const minTotal = Math.min(...scores.map((s) => s.total));
    scores.forEach((s) => {
      s.isLeader = s.total === minTotal;
    });
  }

  return scores;
}

// ─── Game Progression ─────────────────────────────────────────────────────────

/**
 * Calculate which double is the engine for a given round number.
 * Round 1 = startingDouble, Round 2 = startingDouble - 1, etc.
 */
export function getEngineForRound(startingDouble: number, roundNumber: number): number {
  return startingDouble - (roundNumber - 1);
}

/**
 * Total number of rounds in the game (from starting double down to double-0).
 */
export function getTotalRounds(startingDouble: number): number {
  return startingDouble + 1; // double-12 → 13 rounds (12,11,...,0)
}

/**
 * Get the current active round (not yet completed).
 */
export function getCurrentRound(game: Game): Round | null {
  return game.rounds.find((r) => r.completedAt === null) ?? null;
}

/**
 * Get the next round number. Returns null if the game is over.
 */
export function getNextRoundNumber(game: Game): number | null {
  const completedCount = game.rounds.filter((r) => r.completedAt !== null).length;
  const total = getTotalRounds(game.startingDouble);
  if (completedCount >= total) return null;
  return completedCount + 1;
}

/**
 * Determine if the game should end based on current state.
 */
export function isGameOver(game: Game): boolean {
  // All rounds completed
  const completedCount = game.rounds.filter((r) => r.completedAt !== null).length;
  const total = getTotalRounds(game.startingDouble);
  if (completedCount >= total) return true;

  // Score limit reached by any player
  if (game.scoreLimit !== null) {
    for (const player of game.players) {
      const total = getPlayerTotal(player);
      if (total >= game.scoreLimit) return true;
    }
  }

  return false;
}

/**
 * Determine the winner (player with lowest total score).
 * In case of a tie, returns all tied players.
 */
export function getWinners(game: Game): Player[] {
  if (game.players.length === 0) return [];

  const totals = game.players.map((p) => ({
    player: p,
    total: getPlayerTotal(p),
  }));

  const minTotal = Math.min(...totals.map((t) => t.total));
  return totals.filter((t) => t.total === minTotal).map((t) => t.player);
}

// ─── Validation ───────────────────────────────────────────────────────────────

/**
 * Validate pip input for a single player. Pips must be 0-300.
 */
export function isValidPipCount(pips: number): boolean {
  return Number.isInteger(pips) && pips >= 0 && pips <= 300;
}

// ─── Player Colors ────────────────────────────────────────────────────────────

const PLAYER_COLORS = [
  "#2563eb", // blue
  "#16a34a", // green
  "#d97706", // amber
  "#9333ea", // purple
  "#dc2626", // red
  "#0891b2", // cyan
  "#db2777", // pink
  "#65a30d", // lime
];

export function getPlayerColor(position: number): string {
  return PLAYER_COLORS[position % PLAYER_COLORS.length];
}

// ─── Formatting ───────────────────────────────────────────────────────────────

export function formatDouble(n: number): string {
  return `Double-${n}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}
