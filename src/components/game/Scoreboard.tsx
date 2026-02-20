"use client";

import { useMemo } from "react";
import { buildScoreboard, getTotalRounds } from "@/lib/game-logic";
import type { Game, PlayerScore } from "@/types";
import { cn } from "@/lib/utils";

interface ScoreboardProps {
  game: Game;
}

export function Scoreboard({ game }: ScoreboardProps) {
  const scoreboard = useMemo(() => buildScoreboard(game), [game]);
  const completedRounds = game.rounds.filter((r) => r.completedAt !== null);
  const totalRounds = getTotalRounds(game.startingDouble);

  if (scoreboard.length === 0) {
    return (
      <div className="py-16 text-center text-sm text-zinc-400">
        No players yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto scrollbar-thin -mx-4">
      <table className="w-full min-w-max border-collapse">
        <thead>
          <tr className="border-b border-zinc-200">
            {/* Rank */}
            <th className="sticky left-0 z-10 bg-white w-7 px-4 py-2.5 text-left">
              <span className="sr-only">Rank</span>
            </th>
            {/* Player name */}
            <th className="sticky left-7 z-10 bg-white pr-4 py-2.5 text-left text-xs font-medium text-zinc-500 uppercase tracking-wider whitespace-nowrap min-w-[120px]">
              Player
            </th>
            {/* Round columns */}
            {completedRounds.map((round) => (
              <th
                key={round.id}
                className="px-3 py-2.5 text-center text-xs font-medium text-zinc-400 uppercase tracking-wider whitespace-nowrap tabular-nums"
              >
                {round.engine}
              </th>
            ))}
            {/* Pending rounds */}
            {game.status === "active" &&
              Array.from(
                { length: totalRounds - completedRounds.length - 1 },
                (_, i) => (
                  <th
                    key={`pending-${i}`}
                    className="px-3 py-2.5 text-center text-xs font-medium text-zinc-200 whitespace-nowrap"
                  >
                    {game.startingDouble - completedRounds.length - i - 1}
                  </th>
                )
              )}
            {/* Total */}
            <th className="pl-3 pr-4 py-2.5 text-right text-xs font-medium text-zinc-500 uppercase tracking-wider whitespace-nowrap">
              Total
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {scoreboard.map((entry, rank) => (
            <ScoreRow
              key={entry.player.id}
              entry={entry}
              rank={rank + 1}
              completedRounds={completedRounds.length}
            />
          ))}
        </tbody>
        {/* Footer: round totals */}
        {completedRounds.length > 0 && (
          <tfoot>
            <tr className="border-t border-zinc-200">
              <td className="sticky left-0 z-10 bg-zinc-50" />
              <td className="sticky left-7 z-10 bg-zinc-50 pr-4 py-2 text-xs text-zinc-400">
                Round avg
              </td>
              {completedRounds.map((round) => {
                const roundScores = game.players.map((p) => {
                  const score = p.scores.find((s) => s.roundId === round.id);
                  return score?.pips ?? 0;
                });
                const avg = Math.round(
                  roundScores.reduce((a, b) => a + b, 0) / roundScores.length
                );
                return (
                  <td
                    key={round.id}
                    className="px-3 py-2 text-center text-xs text-zinc-400 tabular-nums"
                  >
                    {avg}
                  </td>
                );
              })}
              <td className="pl-3 pr-4 py-2" />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

// ─── Score Row ────────────────────────────────────────────────────────────────

function ScoreRow({
  entry,
  rank,
  completedRounds,
}: {
  entry: PlayerScore;
  rank: number;
  completedRounds: number;
}) {
  const { player, roundScores, total, isLeader } = entry;

  return (
    <tr
      className={cn(
        "group transition-colors",
        isLeader && completedRounds > 0 ? "bg-blue-50/60" : "hover:bg-zinc-50/60"
      )}
    >
      {/* Rank indicator */}
      <td className="sticky left-0 z-10 bg-inherit w-7 pl-4">
        <div
          className={cn(
            "w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-medium",
            rank === 1 && completedRounds > 0
              ? "bg-blue-600 text-white"
              : "bg-zinc-100 text-zinc-500"
          )}
        >
          {rank}
        </div>
      </td>

      {/* Player name */}
      <td className="sticky left-7 z-10 bg-inherit pr-4 py-3 whitespace-nowrap">
        <div className="flex items-center gap-2">
          <div
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: player.color }}
          />
          <span className="text-sm font-medium text-zinc-900">{player.name}</span>
        </div>
      </td>

      {/* Round scores */}
      {roundScores.map((score, i) => (
        <td
          key={i}
          className={cn(
            "px-3 py-3 text-center text-sm tabular-nums",
            score === 0
              ? "text-green-600 font-semibold"
              : "text-zinc-700"
          )}
        >
          {score !== null ? score : "—"}
        </td>
      ))}

      {/* Total */}
      <td className="pl-3 pr-4 py-3 text-right">
        <span
          className={cn(
            "text-sm font-semibold tabular-nums",
            isLeader && completedRounds > 0 ? "text-blue-700" : "text-zinc-900"
          )}
        >
          {total}
        </span>
      </td>
    </tr>
  );
}
