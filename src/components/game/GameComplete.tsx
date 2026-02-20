"use client";

import { useMemo } from "react";
import { buildScoreboard, getWinners, getTotalRounds, formatDate } from "@/lib/game-logic";
import type { Game } from "@/types";
import { cn } from "@/lib/utils";

interface GameCompleteProps {
  game: Game;
  onNewGame: () => void;
  onExportCSV: () => void;
}

export function GameComplete({ game, onNewGame, onExportCSV }: GameCompleteProps) {
  const scoreboard = useMemo(() => buildScoreboard(game), [game]);
  const winners = useMemo(() => getWinners(game), [game]);
  const completedRounds = game.rounds.filter((r) => r.completedAt !== null).length;

  const winnerEntry = scoreboard.find((e) =>
    winners.some((w) => w.id === e.player.id)
  );

  // Stats
  const stats = useMemo(() => {
    const allScores = game.players.flatMap((p) => p.scores.map((s) => s.pips));
    const allRoundTotals = game.rounds
      .filter((r) => r.completedAt !== null)
      .map((round) => {
        return game.players.reduce((sum, p) => {
          const score = p.scores.find((s) => s.roundId === round.id);
          return sum + (score?.pips ?? 0);
        }, 0);
      });

    const biggestRound = Math.max(...allRoundTotals, 0);
    const smallestRound = Math.min(...allRoundTotals.filter((n) => n > 0), Infinity);
    const perfectRounds = game.players.flatMap((p) =>
      p.scores.filter((s) => s.pips === 0)
    ).length;

    return {
      biggestRound: isFinite(biggestRound) ? biggestRound : 0,
      smallestRound: isFinite(smallestRound) ? smallestRound : 0,
      perfectRounds,
    };
  }, [game]);

  return (
    <div className="max-w-lg mx-auto py-8 space-y-6 animate-fade-in">
      {/* Winner announcement */}
      <div className="text-center space-y-3">
        <div className="text-4xl">🎉</div>
        <div>
          <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
            Winner
          </div>
          <div className="text-2xl font-semibold text-zinc-900 mt-1">
            {winners.map((w) => w.name).join(" & ")}
          </div>
          {winnerEntry && (
            <div className="text-sm text-zinc-500 mt-0.5">
              with a final score of{" "}
              <span className="font-medium text-zinc-700 tabular-nums">
                {winnerEntry.total}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Final standings */}
      <div className="bg-white rounded-lg border border-zinc-200">
        <div className="px-4 py-3 border-b border-zinc-100">
          <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
            Final Standings
          </div>
        </div>
        <div className="divide-y divide-zinc-100">
          {scoreboard.map((entry, i) => (
            <div
              key={entry.player.id}
              className={cn(
                "flex items-center gap-3 px-4 py-3",
                entry.isLeader && "bg-blue-50/60"
              )}
            >
              <div
                className={cn(
                  "w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold shrink-0",
                  i === 0
                    ? "bg-blue-600 text-white"
                    : "bg-zinc-100 text-zinc-500"
                )}
              >
                {i + 1}
              </div>
              <div
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: entry.player.color }}
              />
              <span className="flex-1 text-sm font-medium text-zinc-900">
                {entry.player.name}
              </span>
              <span
                className={cn(
                  "text-sm font-semibold tabular-nums",
                  entry.isLeader ? "text-blue-700" : "text-zinc-600"
                )}
              >
                {entry.total}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Game stats */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Rounds" value={completedRounds} />
        <StatCard label="Perfect outs" value={stats.perfectRounds} />
        <StatCard label="Date" value={formatDate(game.createdAt)} small />
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={onExportCSV}
          className="flex-1 h-9 px-3 text-sm rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-50 transition-colors"
        >
          Export CSV
        </button>
        <button
          onClick={onNewGame}
          className="flex-1 h-9 px-3 text-sm rounded-md bg-zinc-900 text-white hover:bg-zinc-800 transition-colors font-medium"
        >
          New Game
        </button>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  small = false,
}: {
  label: string;
  value: number | string;
  small?: boolean;
}) {
  return (
    <div className="bg-white rounded-lg border border-zinc-200 px-3 py-3">
      <div className="text-[10px] font-medium text-zinc-400 uppercase tracking-wider">
        {label}
      </div>
      <div
        className={cn(
          "font-semibold text-zinc-900 mt-1 tabular-nums",
          small ? "text-sm" : "text-xl"
        )}
      >
        {value}
      </div>
    </div>
  );
}
