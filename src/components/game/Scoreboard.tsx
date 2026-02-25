"use client";

import { useMemo, useState } from "react";
import { buildScoreboard, getTotalRounds } from "@/lib/game-logic";
import type { Game, PlayerScore, Round } from "@/types";
import { cn } from "@/lib/utils";

interface ScoreboardProps {
  game: Game;
  onEditRound?: (roundId: string, scores: { playerId: string; pips: number }[]) => Promise<void>;
  onDeleteRound?: (roundId: string) => Promise<void>;
}

export function Scoreboard({ game, onEditRound, onDeleteRound }: ScoreboardProps) {
  const scoreboard = useMemo(() => buildScoreboard(game), [game]);
  const completedRounds = game.rounds
    .filter((r) => r.completedAt !== null)
    .sort((a, b) => a.number - b.number);
  const totalRounds = getTotalRounds(game.startingDouble);

  const [editingRoundId, setEditingRoundId] = useState<string | null>(null);
  const [editScores, setEditScores] = useState<Record<string, number | "">>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const lastCompletedRound = completedRounds[completedRounds.length - 1] ?? null;

  function startEditing(round: Round) {
    const initial: Record<string, number | ""> = {};
    for (const player of game.players) {
      const score = player.scores.find((s) => s.roundId === round.id);
      initial[player.id] = score?.pips ?? "";
    }
    setEditScores(initial);
    setEditingRoundId(round.id);
  }

  function cancelEditing() {
    setEditingRoundId(null);
    setEditScores({});
  }

  async function saveEditing() {
    if (!editingRoundId || !onEditRound) return;
    const missing = game.players.filter((p) => editScores[p.id] === "");
    if (missing.length > 0) return;

    setSaving(true);
    try {
      const payload = game.players.map((p) => ({
        playerId: p.id,
        pips: editScores[p.id] as number,
      }));
      await onEditRound(editingRoundId, payload);
      setEditingRoundId(null);
      setEditScores({});
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(roundId: string) {
    if (!onDeleteRound || deleting) return;
    setDeleting(true);
    try {
      await onDeleteRound(roundId);
    } finally {
      setDeleting(false);
    }
  }

  if (scoreboard.length === 0) {
    return (
      <div className="py-16 text-center text-sm text-zinc-400">
        No players yet.
      </div>
    );
  }

  const canEdit = !!onEditRound;
  const canDelete = !!onDeleteRound;

  return (
    <div className="overflow-x-auto scrollbar-thin -mx-4">
      <table className="w-full min-w-max border-collapse">
        <thead>
          <tr className="border-b border-zinc-200 group/header">
            {/* Rank */}
            <th className="sticky left-0 z-10 bg-white w-7 px-4 py-2.5 text-left">
              <span className="sr-only">Rank</span>
            </th>
            {/* Player name */}
            <th className="sticky left-7 z-10 bg-white pr-4 py-2.5 text-left text-xs font-medium text-zinc-500 uppercase tracking-wider whitespace-nowrap min-w-[120px]">
              Player
            </th>
            {/* Round columns */}
            {completedRounds.map((round) => {
              const isEditing = editingRoundId === round.id;
              const isLast = round.id === lastCompletedRound?.id;

              return (
                <th
                  key={round.id}
                  className="px-3 py-2.5 text-center text-xs font-medium text-zinc-400 uppercase tracking-wider whitespace-nowrap tabular-nums group/col"
                >
                  {isEditing ? (
                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={saveEditing}
                        disabled={saving}
                        className="px-2 py-0.5 text-[10px] rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                      >
                        {saving ? "…" : "Save"}
                      </button>
                      <button
                        onClick={cancelEditing}
                        disabled={saving}
                        className="px-2 py-0.5 text-[10px] rounded bg-zinc-100 text-zinc-600 hover:bg-zinc-200 disabled:opacity-50 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-1">
                      <span>{round.engine}</span>
                      {canEdit && (
                        <button
                          onClick={() => startEditing(round)}
                          className="opacity-0 group-hover/header:opacity-100 w-4 h-4 flex items-center justify-center rounded text-zinc-300 hover:text-zinc-600 transition-all"
                          title={`Edit Round ${round.number}`}
                        >
                          <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none">
                            <path d="M8.5 1.5l2 2-6 6H2.5v-2l6-6z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                          </svg>
                        </button>
                      )}
                      {canDelete && isLast && (
                        <button
                          onClick={() => handleDelete(round.id)}
                          disabled={deleting}
                          className="opacity-0 group-hover/header:opacity-100 w-4 h-4 flex items-center justify-center rounded text-zinc-300 hover:text-red-500 disabled:opacity-30 transition-all"
                          title="Delete this round"
                        >
                          {deleting ? (
                            <div className="w-2.5 h-2.5 border border-zinc-400 border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none">
                              <path d="M2 3h8M5 3V2h2v1M4.5 3v6M7.5 3v6M3 3l.5 7h5L9 3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </th>
              );
            })}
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
              completedRounds={completedRounds}
              editingRoundId={editingRoundId}
              editScores={editScores}
              onEditScoreChange={(playerId, value) =>
                setEditScores((prev) => ({ ...prev, [playerId]: value }))
              }
            />
          ))}
        </tbody>
        {/* Footer: round averages */}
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
  editingRoundId,
  editScores,
  onEditScoreChange,
}: {
  entry: PlayerScore;
  rank: number;
  completedRounds: Round[];
  editingRoundId: string | null;
  editScores: Record<string, number | "">;
  onEditScoreChange: (playerId: string, value: number | "") => void;
}) {
  const { player, roundScores, total, isLeader } = entry;
  const completedCount = completedRounds.length;

  return (
    <tr
      className={cn(
        "group transition-colors",
        isLeader && completedCount > 0 ? "bg-blue-50/60" : "hover:bg-zinc-50/60"
      )}
    >
      {/* Rank indicator */}
      <td className="sticky left-0 z-10 bg-inherit w-7 pl-4">
        <div
          className={cn(
            "w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-medium",
            rank === 1 && completedCount > 0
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
      {completedRounds.map((round, i) => {
        const score = roundScores[i];
        const isEditing = editingRoundId === round.id;
        const editValue = editScores[player.id];

        if (isEditing) {
          return (
            <td key={round.id} className="px-2 py-2 text-center">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={300}
                value={editValue}
                placeholder="—"
                onChange={(e) => {
                  const raw = e.target.value;
                  onEditScoreChange(
                    player.id,
                    raw === "" ? "" : Math.max(0, parseInt(raw, 10) || 0)
                  );
                }}
                onFocus={(e) => e.target.select()}
                className="w-14 h-8 px-1 rounded border border-zinc-300 text-center text-sm font-semibold tabular-nums focus:outline-none focus:ring-1 focus:border-blue-400 focus:ring-blue-200"
              />
            </td>
          );
        }

        return (
          <td
            key={round.id}
            className={cn(
              "px-3 py-3 text-center text-sm tabular-nums",
              score === 0 ? "text-green-600 font-semibold" : "text-zinc-700"
            )}
          >
            {score !== null ? score : "—"}
          </td>
        );
      })}

      {/* Total */}
      <td className="pl-3 pr-4 py-3 text-right">
        <span
          className={cn(
            "text-sm font-semibold tabular-nums",
            isLeader && completedCount > 0 ? "text-blue-700" : "text-zinc-900"
          )}
        >
          {total}
        </span>
      </td>
    </tr>
  );
}
