"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { getPlayerColor } from "@/lib/game-logic";
import type { GameRules } from "@/types";
import { cn } from "@/lib/utils";

const DEFAULT_RULES: GameRules = {
  doubleSatisfaction: false,
  orphanDoubles: false,
  publicTrainAfterRounds: null,
  chickenFoot: false,
};

interface Props {
  /** If provided, we're editing an existing setup-phase game */
  gameId?: string;
  initialPlayers?: string[];
  initialStartingDouble?: number;
  initialScoreLimit?: number | null;
  initialRules?: GameRules;
  onStarted?: () => void;
}

export function GameSetup({
  gameId,
  initialPlayers = ["", ""],
  initialStartingDouble = 12,
  initialScoreLimit = null,
  initialRules = DEFAULT_RULES,
  onStarted,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();

  const [gameName, setGameName] = useState("");
  const [players, setPlayers] = useState<string[]>(initialPlayers);
  const [startingDouble, setStartingDouble] = useState(initialStartingDouble);
  const [scoreLimit, setScoreLimit] = useState<number | "">(
    initialScoreLimit ?? ""
  );
  const [rules, setRules] = useState<GameRules>(initialRules);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [loading, setLoading] = useState(false);

  const newPlayerRef = useRef<HTMLInputElement>(null);

  function addPlayer() {
    if (players.length >= 8) {
      toast("Maximum 8 players", "error");
      return;
    }
    setPlayers((prev) => [...prev, ""]);
    setTimeout(() => newPlayerRef.current?.focus(), 50);
  }

  function removePlayer(index: number) {
    if (players.length <= 2) {
      toast("Need at least 2 players", "error");
      return;
    }
    setPlayers((prev) => prev.filter((_, i) => i !== index));
  }

  function updatePlayer(index: number, value: string) {
    setPlayers((prev) => prev.map((p, i) => (i === index ? value : p)));
  }

  function toggleRule(key: keyof GameRules) {
    if (key === "publicTrainAfterRounds") return; // handled separately
    setRules((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validPlayers = players.map((p) => p.trim()).filter(Boolean);
    if (validPlayers.length < 2) {
      toast("Enter at least 2 player names", "error");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        name: gameName.trim() || null,
        players: validPlayers,
        startingDouble,
        scoreLimit: scoreLimit === "" ? null : scoreLimit,
        rules,
      };

      let res: Response;
      if (gameId) {
        // Update existing game and start it
        res = await fetch(`/api/games/${gameId}/start`, { method: "POST" });
      } else {
        // Create and start new game
        res = await fetch("/api/games", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Failed to create game");
      }

      const game = await res.json();

      if (!gameId) {
        // Start the game after creation
        const startRes = await fetch(`/api/games/${game.id}/start`, {
          method: "POST",
        });
        if (!startRes.ok) {
          const err = await startRes.json();
          throw new Error(err.error ?? "Failed to start game");
        }
        const started = await startRes.json();
        router.push(`/game/${started.id}`);
      } else {
        onStarted?.();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Something went wrong", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-lg mx-auto">
      <div className="space-y-6">
        {/* Game name */}
        <div>
          <Input
            label="Game name (optional)"
            placeholder="Tuesday Night Train"
            value={gameName}
            onChange={(e) => setGameName(e.target.value)}
          />
        </div>

        {/* Players */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-medium text-zinc-600 uppercase tracking-wider">
              Players
            </label>
            <span className="text-xs text-zinc-400">{players.filter(Boolean).length}/8</span>
          </div>
          <div className="space-y-1.5">
            {players.map((player, i) => (
              <div key={i} className="flex items-center gap-2">
                {/* Color swatch */}
                <div
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: getPlayerColor(i) }}
                />
                <input
                  ref={i === players.length - 1 ? newPlayerRef : undefined}
                  type="text"
                  placeholder={`Player ${i + 1}`}
                  value={player}
                  onChange={(e) => updatePlayer(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addPlayer();
                    }
                  }}
                  className="flex-1 h-8 px-2.5 rounded-md text-sm bg-white border border-zinc-200 text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-300"
                />
                <button
                  type="button"
                  onClick={() => removePlayer(i)}
                  disabled={players.length <= 2}
                  className="w-6 h-6 flex items-center justify-center text-zinc-300 hover:text-zinc-500 disabled:opacity-0 transition-colors"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
                    <path
                      d="M4 4l8 8M12 4l-8 8"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>
            ))}
          </div>
          {players.length < 8 && (
            <button
              type="button"
              onClick={addPlayer}
              className="mt-2 flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-600 transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none">
                <path
                  d="M8 3v10M3 8h10"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
              Add player
            </button>
          )}
        </div>

        {/* Starting double */}
        <div>
          <label className="text-xs font-medium text-zinc-600 uppercase tracking-wider block mb-2">
            Starting Double
          </label>
          <div className="flex gap-1.5 flex-wrap">
            {[12, 9, 6].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setStartingDouble(d)}
                className={cn(
                  "h-8 px-3 text-sm rounded-md border transition-colors",
                  startingDouble === d
                    ? "bg-zinc-900 text-white border-zinc-900"
                    : "bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300"
                )}
              >
                Double-{d}
              </button>
            ))}
            {/* Custom */}
            <select
              value={[12, 9, 6].includes(startingDouble) ? "" : startingDouble}
              onChange={(e) =>
                e.target.value && setStartingDouble(Number(e.target.value))
              }
              className={cn(
                "h-8 px-2 text-sm rounded-md border transition-colors",
                ![12, 9, 6].includes(startingDouble)
                  ? "bg-zinc-900 text-white border-zinc-900"
                  : "bg-white text-zinc-700 border-zinc-200"
              )}
            >
              <option value="">Custom…</option>
              {Array.from({ length: 13 }, (_, i) => 12 - i).map((n) => (
                <option key={n} value={n}>
                  Double-{n}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Score limit */}
        <div>
          <label className="text-xs font-medium text-zinc-600 uppercase tracking-wider block mb-2">
            Score Limit
          </label>
          <div className="flex items-center gap-2">
            <div className="flex gap-1.5">
              {[null, 200, 500].map((limit) => (
                <button
                  key={String(limit)}
                  type="button"
                  onClick={() => setScoreLimit(limit ?? "")}
                  className={cn(
                    "h-8 px-3 text-sm rounded-md border transition-colors",
                    (limit === null ? scoreLimit === "" : scoreLimit === limit)
                      ? "bg-zinc-900 text-white border-zinc-900"
                      : "bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300"
                  )}
                >
                  {limit === null ? "No limit" : limit}
                </button>
              ))}
            </div>
            <input
              type="number"
              placeholder="Custom"
              value={scoreLimit}
              min={50}
              max={9999}
              onChange={(e) =>
                setScoreLimit(e.target.value === "" ? "" : Number(e.target.value))
              }
              className="w-20 h-8 px-2 text-sm rounded-md border border-zinc-200 text-zinc-900 focus:outline-none focus:border-zinc-400"
            />
          </div>
        </div>

        {/* Advanced rules */}
        <div>
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-700 transition-colors"
          >
            <svg
              className={cn("w-3.5 h-3.5 transition-transform", showAdvanced && "rotate-90")}
              viewBox="0 0 16 16"
              fill="none"
            >
              <path
                d="M6 4l4 4-4 4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Rule variations
          </button>

          {showAdvanced && (
            <div className="mt-3 space-y-3 pl-5">
              {[
                {
                  key: "doubleSatisfaction" as keyof GameRules,
                  label: "Double Satisfaction",
                  desc: "Players must cover (satisfy) a double before playing elsewhere",
                },
                {
                  key: "orphanDoubles" as keyof GameRules,
                  label: "Orphan Doubles",
                  desc: "An uncovered double at the end of a train becomes public",
                },
                {
                  key: "chickenFoot" as keyof GameRules,
                  label: "Chicken Foot",
                  desc: "When a double is played, three tiles must branch from it",
                },
              ].map(({ key, label, desc }) => (
                <label
                  key={key}
                  className="flex items-start gap-3 cursor-pointer group"
                >
                  <div className="relative mt-0.5">
                    <input
                      type="checkbox"
                      checked={!!rules[key]}
                      onChange={() => toggleRule(key)}
                      className="sr-only"
                    />
                    <div
                      className={cn(
                        "w-4 h-4 rounded border transition-colors",
                        rules[key]
                          ? "bg-zinc-900 border-zinc-900"
                          : "bg-white border-zinc-300 group-hover:border-zinc-400"
                      )}
                    >
                      {rules[key] && (
                        <svg className="w-full h-full text-white p-0.5" viewBox="0 0 12 12" fill="none">
                          <path
                            d="M2 6l3 3 5-5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-zinc-800">{label}</div>
                    <div className="text-xs text-zinc-500 mt-0.5">{desc}</div>
                  </div>
                </label>
              ))}

              {/* Public train after N turns */}
              <label className="flex items-start gap-3">
                <div className="mt-0.5">
                  <input
                    type="checkbox"
                    checked={rules.publicTrainAfterRounds !== null}
                    onChange={() =>
                      setRules((prev) => ({
                        ...prev,
                        publicTrainAfterRounds:
                          prev.publicTrainAfterRounds !== null ? null : 3,
                      }))
                    }
                    className="w-4 h-4 rounded border-zinc-300"
                  />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-zinc-800">
                      Auto-public train
                    </span>
                    {rules.publicTrainAfterRounds !== null && (
                      <span className="text-xs text-zinc-500">after</span>
                    )}
                    {rules.publicTrainAfterRounds !== null && (
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={rules.publicTrainAfterRounds}
                        onChange={(e) =>
                          setRules((prev) => ({
                            ...prev,
                            publicTrainAfterRounds: Number(e.target.value),
                          }))
                        }
                        className="w-12 h-6 px-1.5 text-sm rounded border border-zinc-200 focus:outline-none"
                      />
                    )}
                    {rules.publicTrainAfterRounds !== null && (
                      <span className="text-xs text-zinc-500">missed turns</span>
                    )}
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5">
                    Make a player&apos;s train public after consecutive failed turns
                  </div>
                </div>
              </label>
            </div>
          )}
        </div>

        {/* Submit */}
        <div className="pt-2 border-t border-zinc-100">
          <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
            Start Game
          </Button>
        </div>
      </div>
    </form>
  );
}
