"use client";

import { useState, useRef, useCallback } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { formatDouble } from "@/lib/game-logic";
import type { Game, Round } from "@/types";
import { cn } from "@/lib/utils";

interface RoundInputProps {
  game: Game;
  currentRound: Round;
  onRoundComplete: (game: Game) => void;
}

export function RoundInput({ game, currentRound, onRoundComplete }: RoundInputProps) {
  const { toast } = useToast();

  // Initialize pips to empty for each player
  const [scores, setScores] = useState<Record<string, number | "">>(() => {
    const initial: Record<string, number | ""> = {};
    game.players.forEach((p) => (initial[p.id] = ""));
    return initial;
  });

  const [loading, setLoading] = useState(false);

  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const sortedPlayers = [...game.players].sort((a, b) => a.position - b.position);

  const lowestScore = (() => {
    const filled = Object.values(scores).filter((v) => v !== "");
    if (filled.length === 0) return null;
    return Math.min(...(filled as number[]));
  })();

  function focusNext(currentId: string) {
    const ids = sortedPlayers.map((p) => p.id);
    const idx = ids.indexOf(currentId);
    const next = ids[idx + 1];
    if (next) {
      inputRefs.current.get(next)?.focus();
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const missingPlayers = sortedPlayers.filter((p) => scores[p.id] === "");
    if (missingPlayers.length > 0) {
      toast(`Enter scores for all players`, "error");
      // Focus the first empty input
      const firstMissing = missingPlayers[0];
      inputRefs.current.get(firstMissing.id)?.focus();
      return;
    }

    setLoading(true);
    try {
      const payload = sortedPlayers.map((p) => ({
        playerId: p.id,
        pips: scores[p.id] as number,
      }));

      const res = await fetch(`/api/games/${game.id}/rounds`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scores: payload }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Failed to submit round");
      }

      const updated = await res.json();
      onRoundComplete(updated);
      toast("Round complete", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Something went wrong", "error");
    } finally {
      setLoading(false);
    }
  }

  function markAllZero() {
    const updated: Record<string, number | ""> = {};
    sortedPlayers.forEach((p) => (updated[p.id] = 0));
    setScores(updated);
  }

  return (
    <div className="bg-white rounded-lg border border-zinc-200 shadow-subtle">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100">
        <div>
          <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
            Round {currentRound.number}
          </div>
          <div className="text-sm font-semibold text-zinc-900 mt-0.5">
            {formatDouble(currentRound.engine)}
          </div>
        </div>
        <button
          type="button"
          onClick={markAllZero}
          className="text-xs text-zinc-400 hover:text-zinc-600 transition-colors"
        >
          All out →
        </button>
      </div>

      {/* Score inputs */}
      <form onSubmit={handleSubmit}>
        <div className="py-1">
          {sortedPlayers.map((player, idx) => {
            const value = scores[player.id];
            const isLowest =
              value !== "" && lowestScore !== null && value === lowestScore;
            const allFilled =
              Object.values(scores).every((v) => v !== "") && lowestScore !== null;
            const showWinner = allFilled && isLowest;

            return (
              <div
                key={player.id}
                className={cn(
                  "flex items-center gap-3 px-4 py-2.5 transition-colors",
                  showWinner && "bg-green-50/60"
                )}
              >
                {/* Player color + name */}
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <div
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: player.color }}
                  />
                  <span
                    className={cn(
                      "text-sm font-medium truncate",
                      showWinner ? "text-green-700" : "text-zinc-900"
                    )}
                  >
                    {player.name}
                  </span>
                  {showWinner && (
                    <span className="text-xs text-green-600 shrink-0">
                      {value === 0 ? "out!" : "low"}
                    </span>
                  )}
                </div>

                {/* Pip input */}
                <input
                  ref={(el) => {
                    if (el) inputRefs.current.set(player.id, el);
                    else inputRefs.current.delete(player.id);
                  }}
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={0}
                  max={300}
                  placeholder="—"
                  value={value}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setScores((prev) => ({
                      ...prev,
                      [player.id]: raw === "" ? "" : Math.max(0, parseInt(raw, 10) || 0),
                    }));
                  }}
                  onFocus={(e) => e.target.select()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (idx < sortedPlayers.length - 1) {
                        focusNext(player.id);
                      }
                    }
                  }}
                  className={cn(
                    "w-16 h-9 px-2 rounded-md text-center text-sm font-semibold tabular-nums",
                    "border transition-colors duration-100",
                    "focus:outline-none focus:ring-1",
                    showWinner
                      ? "border-green-300 focus:border-green-400 focus:ring-green-200 text-green-700"
                      : value !== ""
                      ? "border-zinc-300 focus:border-blue-400 focus:ring-blue-200"
                      : "border-zinc-200 focus:border-blue-400 focus:ring-blue-200"
                  )}
                />
              </div>
            );
          })}
        </div>

        {/* Submit */}
        <div className="px-4 py-3 border-t border-zinc-100">
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={loading}
            className="w-full"
          >
            Complete Round {currentRound.number}
          </Button>
        </div>
      </form>
    </div>
  );
}
