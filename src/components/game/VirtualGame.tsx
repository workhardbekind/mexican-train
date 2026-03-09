"use client";

import { useState, useEffect, useRef } from "react";
import { useGameStore } from "@/stores/game-store";
import { useSocketInstance } from "@/components/providers/SocketProvider";
import { useToast } from "@/components/ui/Toast";
import { DominoTile, ExposedEnd } from "@/components/game/DominoTile";
import { getValidTrains, getOpenEnd, hasAnyPlayableMove } from "@/lib/domino-engine";
import { cn } from "@/lib/utils";
import type { Game } from "@/types";
import type { PlacedTile } from "@/lib/domino-engine";

interface VirtualGameProps {
  game: Game;
}

export function VirtualGame({ game }: VirtualGameProps) {
  const socket = useSocketInstance();
  const { toast } = useToast();
  const { virtualGame, myHand, myPlayerId, setMyPlayerId } = useGameStore();

  const [selectedTileIndex, setSelectedTileIndex] = useState<number | null>(null);
  const playersRef = useRef(game.players);
  playersRef.current = game.players;

  // ── Identity picker ────────────────────────────────────────────────────

  // Load saved identity from localStorage; re-claim on socket reconnect
  useEffect(() => {
    if (!socket) return;

    function doClaim() {
      if (typeof window === "undefined") return;
      const saved = localStorage.getItem(`vgame-identity-${game.id}`);
      if (saved) {
        const player = playersRef.current.find((p) => p.id === saved);
        if (player) {
          setMyPlayerId(saved);
          socket!.emit("vgame:claim", { gameId: game.id, playerId: saved });
        }
      }
    }

    doClaim(); // claim now if socket is already connected
    socket.on("connect", doClaim); // re-claim after reconnect

    return () => {
      socket.off("connect", doClaim);
    };
  }, [socket, game.id, setMyPlayerId]);

  function claimPlayer(playerId: string) {
    setMyPlayerId(playerId);
    localStorage.setItem(`vgame-identity-${game.id}`, playerId);
    socket?.emit("vgame:claim", { gameId: game.id, playerId });
  }

  function releaseIdentity() {
    setMyPlayerId(null);
    localStorage.removeItem(`vgame-identity-${game.id}`);
  }

  // ── Error handling ─────────────────────────────────────────────────────

  useEffect(() => {
    if (!socket) return;
    const onError = ({ message }: { message: string }) => toast(message, "error");
    socket.on("vgame:error", onError);
    return () => { socket.off("vgame:error", onError); };
  }, [socket, toast]);

  // ── Actions ────────────────────────────────────────────────────────────

  function startRound() {
    socket?.emit("vgame:start-round", { gameId: game.id });
  }

  function drawTile() {
    socket?.emit("vgame:draw-tile", { gameId: game.id });
    setSelectedTileIndex(null);
  }

  function passTurn() {
    socket?.emit("vgame:pass", { gameId: game.id });
    setSelectedTileIndex(null);
  }

  function resetGame() {
    socket?.emit("vgame:reset", { gameId: game.id });
    setSelectedTileIndex(null);
  }

  function playTile(trainId: string) {
    if (selectedTileIndex === null) return;
    socket?.emit("vgame:play-tile", {
      gameId: game.id,
      tileIndex: selectedTileIndex,
      trainId,
    });
    setSelectedTileIndex(null);
  }

  // ── Derived state ──────────────────────────────────────────────────────

  const isMyTurn =
    virtualGame?.phase === "playing" &&
    myPlayerId !== null &&
    virtualGame.playerOrder[virtualGame.currentPlayerIndex] === myPlayerId;

  const currentPlayerName =
    virtualGame?.phase === "playing"
      ? game.players.find(
          (p) => p.id === virtualGame.playerOrder[virtualGame.currentPlayerIndex]
        )?.name ?? "Unknown"
      : null;

  // Get valid trains for the currently selected tile
  const selectedTile = selectedTileIndex !== null ? myHand[selectedTileIndex] : null;
  const validTrainIds: string[] =
    selectedTile && virtualGame?.phase === "playing" && myPlayerId
      ? getValidTrains(
          selectedTile,
          myPlayerId,
          virtualGame.publicTrains,
          virtualGame.trains,
          virtualGame.mexicanTrain,
          virtualGame.engine,
          virtualGame.pendingDouble
        )
      : [];

  const canDraw =
    isMyTurn && !virtualGame?.drawnThisTurn && selectedTileIndex === null;

  const canPass = isMyTurn && (virtualGame?.drawnThisTurn ?? false);

  const hasPlayableMove =
    isMyTurn && virtualGame?.phase === "playing" && myPlayerId
      ? hasAnyPlayableMove(
          myHand,
          myPlayerId,
          virtualGame.publicTrains,
          virtualGame.trains,
          virtualGame.mexicanTrain,
          virtualGame.engine,
          virtualGame.pendingDouble
        )
      : false;

  // ── Identity picker ────────────────────────────────────────────────────

  if (!myPlayerId) {
    return (
      <div className="max-w-sm mx-auto py-8">
        <div className="bg-white rounded-lg border border-zinc-200 px-6 py-6 text-center">
          <div className="text-sm font-medium text-zinc-900 mb-1">Who are you?</div>
          <div className="text-xs text-zinc-400 mb-5">Select your player to join the game</div>
          <div className="space-y-2">
            {[...game.players].sort((a, b) => a.position - b.position).map((player) => (
              <button
                key={player.id}
                onClick={() => claimPlayer(player.id)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md border border-zinc-200 hover:border-zinc-400 hover:bg-zinc-50 transition-colors text-left"
              >
                <div
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: player.color }}
                />
                <span className="text-sm font-medium text-zinc-900">{player.name}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 text-xs text-zinc-400">
            You can also watch as a spectator by scrolling down
          </div>
        </div>
      </div>
    );
  }

  const myPlayer = game.players.find((p) => p.id === myPlayerId);

  // ── Idle phase ─────────────────────────────────────────────────────────

  if (!virtualGame || virtualGame.phase === "idle") {
    return (
      <div className="max-w-sm mx-auto py-8 space-y-4">
        <div className="bg-white rounded-lg border border-zinc-200 px-6 py-6 text-center">
          <div className="text-sm font-medium text-zinc-900 mb-1">
            Playing as <span style={{ color: myPlayer?.color }}>{myPlayer?.name}</span>
          </div>
          <div className="text-xs text-zinc-400 mb-6">
            Ready to deal? Any player can start the round.
          </div>
          <button
            onClick={startRound}
            className="h-9 px-5 text-sm font-medium rounded-md bg-zinc-900 text-white hover:bg-zinc-700 transition-colors"
          >
            Deal Tiles
          </button>
          <div className="mt-3">
            <button
              onClick={releaseIdentity}
              className="text-xs text-zinc-400 hover:text-zinc-600 transition-colors"
            >
              Switch player
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Round over ─────────────────────────────────────────────────────────

  if (virtualGame.phase === "round_over") {
    return (
      <div className="max-w-md mx-auto py-8 space-y-4">
        <div className="bg-white rounded-lg border border-zinc-200 px-6 py-5">
          <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider mb-4">
            Round Complete
          </div>
          <div className="space-y-2">
            {[...game.players]
              .sort((a, b) => a.position - b.position)
              .map((player) => {
                const pips = virtualGame.roundScores?.[player.id] ?? 0;
                return (
                  <div key={player.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: player.color }}
                      />
                      <span className="text-sm text-zinc-900">{player.name}</span>
                    </div>
                    <span className={cn("text-sm font-semibold tabular-nums", pips === 0 ? "text-green-600" : "text-zinc-900")}>
                      {pips === 0 ? "Out! 🎉" : `${pips} pips`}
                    </span>
                  </div>
                );
              })}
          </div>
          <div className="mt-3 text-xs text-zinc-400">Scores saved — check the Scoreboard tab.</div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={startRound}
            className="flex-1 h-9 px-4 text-sm font-medium rounded-md bg-zinc-900 text-white hover:bg-zinc-700 transition-colors"
          >
            Deal Next Round
          </button>
          <button
            onClick={releaseIdentity}
            className="h-9 px-3 text-sm rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-50 transition-colors"
          >
            Switch player
          </button>
        </div>
      </div>
    );
  }

  // ── Playing phase ──────────────────────────────────────────────────────

  const pendingDouble = virtualGame.pendingDouble;
  const pendingTrainName = pendingDouble
    ? pendingDouble.trainId === "mexican"
      ? "Mexican Train"
      : (game.players.find((p) => p.id === pendingDouble.trainId)?.name ?? pendingDouble.trainId)
    : null;

  return (
    <div className="space-y-4">
      {/* Chicken foot banner */}
      {pendingDouble && (
        <div className="rounded-md px-4 py-2.5 text-sm font-medium bg-amber-50 border border-amber-200 text-amber-800">
          Chicken foot on <strong>{pendingTrainName}</strong> ({pendingDouble.doublePip}|{pendingDouble.doublePip}) —{" "}
          <strong>{pendingDouble.tilesNeeded}</strong> more tile{pendingDouble.tilesNeeded !== 1 ? "s" : ""} needed before normal play resumes
        </div>
      )}

      {/* Turn banner */}
      <div
        className={cn(
          "rounded-md px-4 py-2.5 text-sm font-medium",
          isMyTurn
            ? "bg-green-50 border border-green-200 text-green-800"
            : "bg-zinc-100 border border-zinc-200 text-zinc-600"
        )}
      >
        {isMyTurn ? (
          <span>{pendingDouble ? `Satisfy the chicken foot — play a ${pendingDouble.doublePip}` : "Your turn — select a tile to play"}</span>
        ) : (
          <span>Waiting for <strong>{currentPlayerName}</strong>…</span>
        )}
        <span className="ml-2 text-xs opacity-60">
          Boneyard: {virtualGame.boneyardCount}
        </span>
      </div>

      {/* Game board */}
      <div className="bg-white rounded-lg border border-zinc-200 px-4 py-4 overflow-x-auto">
        <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider mb-3">
          Board — Engine: {virtualGame.engine}|{virtualGame.engine}
        </div>

        <div className="space-y-2 min-w-0">
          {/* Mexican Train */}
          <TrainRow
            label="Mexican Train"
            color="#6b7280"
            tiles={virtualGame.mexicanTrain}
            enginePip={virtualGame.engine}
            isPublic
            isCurrentPlayerTrain={false}
            isValid={validTrainIds.includes("mexican")}
            isMyTurn={isMyTurn}
            hasTileSelected={selectedTileIndex !== null}
            onPlay={() => playTile("mexican")}
            effectiveOpenEnd={
              pendingDouble?.trainId === "mexican" ? pendingDouble.doublePip : undefined
            }
          />

          <div className="border-t border-zinc-100 my-1" />

          {/* Player trains */}
          {[...game.players]
            .sort((a, b) => a.position - b.position)
            .map((player) => {
              const isPublic = virtualGame.publicTrains.includes(player.id);
              const isCurrentPlayerTrain = player.id === myPlayerId;
              const handCount = virtualGame.handSizes[player.id] ?? 0;
              const isTurn =
                virtualGame.playerOrder[virtualGame.currentPlayerIndex] === player.id;

              return (
                <TrainRow
                  key={player.id}
                  label={player.name}
                  color={player.color}
                  tiles={virtualGame.trains[player.id] ?? []}
                  enginePip={virtualGame.engine}
                  isPublic={isPublic}
                  isCurrentPlayerTrain={isCurrentPlayerTrain}
                  isValid={validTrainIds.includes(player.id)}
                  isMyTurn={isMyTurn}
                  hasTileSelected={selectedTileIndex !== null}
                  handCount={handCount}
                  isTakingTurn={isTurn}
                  onPlay={() => playTile(player.id)}
                  effectiveOpenEnd={
                    pendingDouble?.trainId === player.id ? pendingDouble.doublePip : undefined
                  }
                />
              );
            })}
        </div>
      </div>

      {/* Player hand */}
      {myPlayerId && (
        <div className="bg-white rounded-lg border border-zinc-200 px-4 py-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
              Your hand
              <span className="ml-2 font-normal normal-case text-zinc-400">
                ({myHand.length} tiles · playing as{" "}
                <span style={{ color: myPlayer?.color }}>{myPlayer?.name}</span>)
              </span>
            </div>
            <button
              onClick={releaseIdentity}
              className="text-xs text-zinc-400 hover:text-zinc-600 transition-colors"
            >
              Switch
            </button>
          </div>

          {myHand.length === 0 ? (
            <div className="text-sm text-zinc-400 italic">No tiles</div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {myHand.map((tile, i) => {
                const isSelected = selectedTileIndex === i;
                const isPlayable =
                  isMyTurn &&
                  virtualGame &&
                  myPlayerId
                    ? getValidTrains(
                        tile,
                        myPlayerId,
                        virtualGame.publicTrains,
                        virtualGame.trains,
                        virtualGame.mexicanTrain,
                        virtualGame.engine,
                        virtualGame.pendingDouble
                      ).length > 0
                    : false;

                return (
                  <DominoTile
                    key={i}
                    h={tile.h}
                    l={tile.l}
                    selected={isSelected}
                    onClick={
                      isMyTurn
                        ? () => setSelectedTileIndex(isSelected ? null : i)
                        : undefined
                    }
                    className={cn(!isMyTurn && "opacity-50", isMyTurn && !isPlayable && !isSelected && "opacity-40")}
                  />
                );
              })}
            </div>
          )}

          {/* Action buttons */}
          {isMyTurn && (
            <div className="flex gap-2 mt-4 pt-3 border-t border-zinc-100">
              {!hasPlayableMove && !virtualGame.drawnThisTurn && (
                <button
                  onClick={drawTile}
                  className="h-8 px-3 text-sm rounded-md bg-zinc-900 text-white hover:bg-zinc-700 transition-colors"
                >
                  Draw tile
                </button>
              )}
              {canPass && (
                <button
                  onClick={passTurn}
                  className="h-8 px-3 text-sm rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-50 transition-colors"
                >
                  Pass (train opens)
                </button>
              )}
              {hasPlayableMove && canDraw && (
                <span className="text-xs text-zinc-400 self-center">
                  Select a tile above, then tap a valid train
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Reset (dev/admin) */}
      <div className="text-center">
        <button
          onClick={resetGame}
          className="text-xs text-zinc-300 hover:text-zinc-500 transition-colors"
        >
          Reset virtual game
        </button>
      </div>
    </div>
  );
}

// ─── Train Row ────────────────────────────────────────────────────────────────

interface TrainRowProps {
  label: string;
  color: string;
  tiles: PlacedTile[];
  enginePip: number;
  isPublic: boolean;
  isCurrentPlayerTrain: boolean;
  isValid: boolean;
  isMyTurn: boolean;
  hasTileSelected: boolean;
  handCount?: number;
  isTakingTurn?: boolean;
  /** Override the displayed open end (used when a chicken foot is active on this train). */
  effectiveOpenEnd?: number;
  onPlay: () => void;
}

function TrainRow({
  label,
  color,
  tiles,
  enginePip,
  isPublic,
  isCurrentPlayerTrain,
  isValid,
  isMyTurn,
  hasTileSelected,
  handCount,
  isTakingTurn,
  effectiveOpenEnd,
  onPlay,
}: TrainRowProps) {
  const openEnd = effectiveOpenEnd ?? getOpenEnd(tiles, enginePip);
  const isPlayable = isMyTurn && hasTileSelected && isValid;

  return (
    <div
      className={cn(
        "rounded-md border px-3 py-2 transition-colors",
        isPlayable
          ? "border-green-400 bg-green-50 cursor-pointer"
          : isCurrentPlayerTrain
          ? "border-blue-100 bg-blue-50/30"
          : "border-zinc-100 bg-white"
      )}
      onClick={isPlayable ? onPlay : undefined}
    >
      {/* Header row */}
      <div className="flex items-center gap-2 mb-2">
        <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-xs font-medium text-zinc-700 flex-1 truncate">{label}</span>
        {isTakingTurn && (
          <span className="text-[10px] font-medium text-blue-600 bg-blue-50 border border-blue-200 rounded px-1.5 py-0.5">
            Taking turn
          </span>
        )}
        {isPublic && (
          <span
            title="Train is open — anyone can play on it"
            className="flex items-center gap-1 text-[10px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5"
          >
            <svg className="w-3 h-3 shrink-0" viewBox="0 0 16 16" fill="none">
              <rect x="1" y="5" width="10" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.3"/>
              <path d="M11 8h2.5a1 1 0 011 1v1.5a1 1 0 01-1 1H11" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
              <circle cx="4" cy="13" r="1.5" fill="currentColor"/>
              <circle cx="8" cy="13" r="1.5" fill="currentColor"/>
              <path d="M4 5V3.5a.5.5 0 01.5-.5h3a.5.5 0 01.5.5V5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
              <path d="M1 8.5h10" stroke="currentColor" strokeWidth="1.3"/>
            </svg>
            Open
          </span>
        )}
        {handCount !== undefined && (
          <span className="text-[10px] text-zinc-400">{handCount} tiles</span>
        )}
        {isPlayable && (
          <span className="text-[10px] font-medium text-green-700">Tap to play →</span>
        )}
      </div>

      {/* Tiles */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        {tiles.length === 0 ? (
          <div className="text-xs text-zinc-400 italic">
            empty — must play {enginePip}
          </div>
        ) : (
          <>
            {tiles.map((t, i) => (
              <DominoTile key={i} h={t.h} l={t.l} size="sm" />
            ))}
          </>
        )}
        {/* Open end indicator */}
        <div className="ml-1 shrink-0">
          <ExposedEnd pip={openEnd} />
        </div>
      </div>
    </div>
  );
}
