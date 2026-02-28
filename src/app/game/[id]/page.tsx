"use client";

import { useEffect, useCallback, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useGameStore } from "@/stores/game-store";
import { useSocketInstance } from "@/components/providers/SocketProvider";
import { useToast } from "@/components/ui/Toast";
import { GameHeader } from "@/components/game/GameHeader";
import { GameSetup } from "@/components/game/GameSetup";
import { Scoreboard } from "@/components/game/Scoreboard";
import { RoundInput } from "@/components/game/RoundInput";
import { TrainTracker } from "@/components/game/TrainTracker";
import { GameComplete } from "@/components/game/GameComplete";
import { VirtualGame } from "@/components/game/VirtualGame";
import { Tabs, TabList, TabTrigger, TabContent } from "@/components/ui/Tabs";
import { getCurrentRound } from "@/lib/game-logic";
import type { Game, TrainUpdatedPayload, TrainsSyncPayload, MexicanTrainState, VirtualGamePublicState, Tile } from "@/types";

export default function GamePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const socket = useSocketInstance();
  const { toast } = useToast();

  const {
    game,
    isConnected,
    connectedCount,
    setGame,
    setConnected,
    setConnectedCount,
    setTrainState,
    setMexicanTrain,
    syncTrains,
    setVirtualGame,
    setMyHand,
  } = useGameStore();

  const [activeTab, setActiveTab] = useState("scoreboard");
  const [newPlayerName, setNewPlayerName] = useState("");
  const [playerSubmitting, setPlayerSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // ── Fetch game on mount ──────────────────────────────────────────────────

  const fetchGame = useCallback(async () => {
    try {
      const res = await fetch(`/api/games/${id}`);
      if (res.status === 404) {
        router.replace("/");
        return;
      }
      if (!res.ok) throw new Error("Failed to load game");
      const data: Game = await res.json();
      setGame(data);
    } catch (err) {
      toast("Failed to load game", "error");
    }
  }, [id, router, setGame, toast]);

  useEffect(() => {
    fetchGame();
  }, [fetchGame]);

  // ── Socket setup ─────────────────────────────────────────────────────────

  useEffect(() => {
    if (!socket) return;

    socket.emit("join:game", id);

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));

    if (socket.connected) setConnected(true);

    // Full game state sync
    socket.on("game:updated", (updatedGame: Game) => {
      setGame(updatedGame);
    });

    // Train state sync
    socket.on("trains:sync", ({ trains, mexicanTrain }: TrainsSyncPayload) => {
      syncTrains(trains, mexicanTrain);
    });

    socket.on("train:updated", ({ playerId, isPublic, isMarked }: TrainUpdatedPayload) => {
      setTrainState(playerId, { isPublic, isMarked });
    });

    socket.on(
      "mexican-train:updated",
      (state: MexicanTrainState) => {
        setMexicanTrain(state);
      }
    );

    // Connected player count
    socket.on("players:count", (count: number) => {
      setConnectedCount(count);
    });

    // Virtual game state
    socket.on("vgame:state", (state: VirtualGamePublicState | null) => {
      setVirtualGame(state);
    });

    socket.on("vgame:hand", (hand: Tile[]) => {
      setMyHand(hand);
    });

    return () => {
      socket.emit("leave:game", id);
      socket.off("connect");
      socket.off("disconnect");
      socket.off("game:updated");
      socket.off("trains:sync");
      socket.off("train:updated");
      socket.off("mexican-train:updated");
      socket.off("players:count");
      socket.off("vgame:state");
      socket.off("vgame:hand");
    };
  }, [socket, id, setGame, setConnected, setConnectedCount, setTrainState, setMexicanTrain, syncTrains, setVirtualGame, setMyHand]);

  // ── Share game link ──────────────────────────────────────────────────────

  function handleShare() {
    const url = window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => toast("Link copied!", "success"));
    } else {
      toast(url, "success");
    }
  }

  // ── CSV Export ───────────────────────────────────────────────────────────

  function handleExportCSV() {
    if (!game) return;

    const completedRounds = game.rounds
      .filter((r) => r.completedAt !== null)
      .sort((a, b) => a.number - b.number);

    const sortedPlayers = [...game.players].sort((a, b) => a.position - b.position);

    const header = [
      "Player",
      ...completedRounds.map((r) => `Double-${r.engine}`),
      "Total",
    ];

    const rows = sortedPlayers.map((player) => {
      const roundScores = completedRounds.map((round) => {
        const score = player.scores.find((s) => s.roundId === round.id);
        return score?.pips ?? "";
      });
      const total = player.scores.reduce((sum, s) => sum + s.pips, 0);
      return [player.name, ...roundScores, total];
    });

    const csv = [header, ...rows].map((row) => row.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${game.name ?? "mexican-train"}-scores.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Scores exported", "success");
  }

  // ── Round edit / delete ──────────────────────────────────────────────────

  async function handleEditRound(
    roundId: string,
    scores: { playerId: string; pips: number }[]
  ) {
    const res = await fetch(`/api/games/${id}/rounds/${roundId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scores }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Failed to save scores");
    setGame(data);
    toast("Scores updated", "success");
  }

  async function handleDeleteRound(roundId: string) {
    const res = await fetch(`/api/games/${id}/rounds/${roundId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error ?? "Failed to delete round", "error");
      return;
    }
    setGame(data);
    toast("Round removed", "success");
  }

  // ── Mid-game player management ───────────────────────────────────────────

  async function handleAddPlayer(e: React.FormEvent) {
    e.preventDefault();
    if (!newPlayerName.trim() || playerSubmitting) return;
    setPlayerSubmitting(true);
    try {
      const res = await fetch(`/api/games/${id}/players`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newPlayerName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Failed to add player", "error");
      } else {
        setGame(data);
        setNewPlayerName("");
        toast("Player added", "success");
      }
    } catch {
      toast("Failed to add player", "error");
    } finally {
      setPlayerSubmitting(false);
    }
  }

  async function handleRemovePlayer(playerId: string) {
    if (removingId) return;
    setRemovingId(playerId);
    try {
      const res = await fetch(`/api/games/${id}/players?playerId=${playerId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error ?? "Failed to remove player", "error");
      } else {
        setGame(data);
        toast("Player removed", "success");
      }
    } catch {
      toast("Failed to remove player", "error");
    } finally {
      setRemovingId(null);
    }
  }

  // ── Loading state ────────────────────────────────────────────────────────

  if (!game) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <div className="w-5 h-5 border-2 border-zinc-200 border-t-zinc-600 rounded-full animate-spin" />
      </div>
    );
  }

  const currentRound = getCurrentRound(game);

  // ── Setup phase ──────────────────────────────────────────────────────────

  if (game.status === "setup") {
    return (
      <div className="min-h-screen bg-zinc-50">
        <header className="border-b border-zinc-200 bg-white">
          <div className="max-w-3xl mx-auto px-4 h-14 flex items-center gap-3">
            <a
              href="/"
              className="text-zinc-400 hover:text-zinc-600 transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none">
                <path
                  d="M10 12L6 8l4-4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </a>
            <div className="w-px h-4 bg-zinc-200" />
            <span className="text-sm font-medium text-zinc-900">Game Setup</span>
          </div>
        </header>
        <main className="max-w-3xl mx-auto px-4 py-10">
          <GameSetup
            gameId={game.id}
            initialPlayers={game.players.map((p) => p.name)}
            initialStartingDouble={game.startingDouble}
            initialScoreLimit={game.scoreLimit}
            initialRules={game.rules}
            onStarted={fetchGame}
          />
        </main>
      </div>
    );
  }

  // ── Completed ────────────────────────────────────────────────────────────

  if (game.status === "completed") {
    return (
      <div className="min-h-screen bg-zinc-50">
        <GameHeader game={game} currentRound={null} isConnected={isConnected} connectedCount={connectedCount} onShare={handleShare} />
        <main className="max-w-3xl mx-auto px-4 py-6">
          <Tabs defaultValue="scoreboard">
            <TabList className="mb-6">
              <TabTrigger value="scoreboard">Scoreboard</TabTrigger>
              <TabTrigger value="summary">Summary</TabTrigger>
            </TabList>

            <TabContent value="scoreboard">
              <div className="bg-white rounded-lg border border-zinc-200 px-4 py-3">
                <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider mb-4">
                  Final Scores
                </div>
                <Scoreboard
                  game={game}
                  onEditRound={handleEditRound}
                  onDeleteRound={handleDeleteRound}
                />
              </div>
            </TabContent>

            <TabContent value="summary">
              <GameComplete
                game={game}
                onNewGame={() => router.push("/")}
                onExportCSV={handleExportCSV}
              />
            </TabContent>
          </Tabs>
        </main>
      </div>
    );
  }

  // ── Active game ──────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-zinc-50">
      <GameHeader game={game} currentRound={currentRound} isConnected={isConnected} connectedCount={connectedCount} onShare={handleShare} />

      <main className="max-w-5xl mx-auto px-4 py-5">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabList className="mb-5">
            <TabTrigger value="scoreboard">Scoreboard</TabTrigger>
            <TabTrigger value="play">Play</TabTrigger>
            <TabTrigger value="trains">Trains</TabTrigger>
            <TabTrigger value="info">Info</TabTrigger>
          </TabList>

          {/* ── Scoreboard tab ────────────────────────────────────── */}
          <TabContent value="scoreboard">
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5 items-start">
              {/* Score table */}
              <div className="bg-white rounded-lg border border-zinc-200 px-4 py-3">
                <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider mb-4">
                  Scores
                </div>
                <Scoreboard
                  game={game}
                  onEditRound={handleEditRound}
                  onDeleteRound={handleDeleteRound}
                />
              </div>

              {/* Round input (right column on desktop, below on mobile) */}
              {currentRound && (
                <div className="lg:sticky lg:top-5">
                  <RoundInput
                    game={game}
                    currentRound={currentRound}
                    onRoundComplete={(updated) => {
                      setGame(updated);
                      // Auto-scroll to see updated scores
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
                </div>
              )}

              {/* If no current round but game is still active */}
              {!currentRound && game.status === "active" && (
                <div className="bg-zinc-50 rounded-lg border border-zinc-200 border-dashed p-4 text-center text-sm text-zinc-400">
                  All rounds complete
                </div>
              )}
            </div>
          </TabContent>

          {/* ── Play tab ──────────────────────────────────────────── */}
          <TabContent value="play">
            <div className="max-w-2xl">
              <VirtualGame game={game} />
            </div>
          </TabContent>

          {/* ── Trains tab ────────────────────────────────────────── */}
          <TabContent value="trains">
            <div className="max-w-lg">
              <div className="bg-white rounded-lg border border-zinc-200 px-4 py-4">
                <div className="flex items-center justify-between mb-4">
                  <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
                    Train Status
                  </div>
                  {currentRound && (
                    <div className="text-xs text-zinc-400">
                      Round {currentRound.number} — {currentRound.engine}s
                    </div>
                  )}
                </div>
                <TrainTracker game={game} />
              </div>

              {/* Train legend */}
              <div className="mt-3 flex items-center gap-4 px-1">
                <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                  <div className="w-3 h-3 rounded-sm border border-zinc-300 bg-white flex items-center justify-center">
                    <div className="w-1.5 h-1.5 bg-zinc-900 rounded-[1px]" />
                  </div>
                  Marked — player placed a token
                </div>
                <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                  <div className="w-3 h-3 rounded-sm bg-amber-200" />
                  Open — anyone can play on it
                </div>
              </div>
            </div>
          </TabContent>

          {/* ── Info tab ──────────────────────────────────────────── */}
          <TabContent value="info">
            <div className="max-w-sm space-y-4">
              {/* Players */}
              <div className="bg-white rounded-lg border border-zinc-200 px-4 py-3">
                <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider mb-3">
                  Players
                </div>
                <div className="space-y-1">
                  {[...game.players]
                    .sort((a, b) => a.position - b.position)
                    .map((player) => (
                      <div key={player.id} className="flex items-center gap-2 group">
                        <div
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: player.color }}
                        />
                        <span className="text-sm text-zinc-800 flex-1">{player.name}</span>
                        {game.status === "active" && game.players.length > 2 && (
                          <button
                            onClick={() => handleRemovePlayer(player.id)}
                            disabled={removingId === player.id}
                            className="opacity-0 group-hover:opacity-100 w-5 h-5 flex items-center justify-center rounded text-zinc-400 hover:text-red-500 hover:bg-red-50 transition-all disabled:opacity-50"
                            title="Remove player"
                          >
                            {removingId === player.id ? (
                              <div className="w-3 h-3 border border-zinc-300 border-t-zinc-500 rounded-full animate-spin" />
                            ) : (
                              <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none">
                                <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                              </svg>
                            )}
                          </button>
                        )}
                      </div>
                    ))}
                </div>

                {/* Add player form (active games only) */}
                {game.status === "active" && game.players.length < 8 && (
                  <form onSubmit={handleAddPlayer} className="flex gap-2 mt-3 pt-3 border-t border-zinc-100">
                    <input
                      type="text"
                      value={newPlayerName}
                      onChange={(e) => setNewPlayerName(e.target.value)}
                      placeholder="New player name"
                      className="flex-1 h-8 px-2 text-sm rounded border border-zinc-200 focus:outline-none focus:ring-1 focus:ring-zinc-400 bg-white"
                      maxLength={40}
                    />
                    <button
                      type="submit"
                      disabled={!newPlayerName.trim() || playerSubmitting}
                      className="h-8 px-3 text-sm rounded bg-zinc-900 text-white hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
                    >
                      {playerSubmitting ? "Adding…" : "Add"}
                    </button>
                  </form>
                )}
              </div>

              {/* Game settings */}
              <div className="bg-white rounded-lg border border-zinc-200 px-4 py-3">
                <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider mb-3">
                  Settings
                </div>
                <div className="space-y-2 text-sm">
                  <InfoRow label="Starting double" value={`Double-${game.startingDouble}`} />
                  <InfoRow
                    label="Score limit"
                    value={game.scoreLimit ? String(game.scoreLimit) : "None"}
                  />
                  <InfoRow
                    label="Double satisfaction"
                    value={game.rules.doubleSatisfaction ? "On" : "Off"}
                  />
                  <InfoRow
                    label="Orphan doubles"
                    value={game.rules.orphanDoubles ? "On" : "Off"}
                  />
                  <InfoRow
                    label="Chicken foot"
                    value={game.rules.chickenFoot ? "On" : "Off"}
                  />
                </div>
              </div>

              {/* Export */}
              <button
                onClick={handleExportCSV}
                className="w-full h-9 px-3 text-sm rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-50 transition-colors"
              >
                Export scores as CSV
              </button>
            </div>
          </TabContent>
        </Tabs>
      </main>
    </div>
  );
}

// ─── Info Row ─────────────────────────────────────────────────────────────────

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-zinc-500">{label}</span>
      <span className="text-zinc-900 font-medium">{value}</span>
    </div>
  );
}
