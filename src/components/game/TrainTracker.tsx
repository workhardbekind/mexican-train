"use client";

import { useCallback } from "react";
import { useGameStore } from "@/stores/game-store";
import { useSocketInstance } from "@/components/providers/SocketProvider";
import type { Game, PlayerTrainState, MexicanTrainState } from "@/types";
import { cn } from "@/lib/utils";

interface TrainTrackerProps {
  game: Game;
}

export function TrainTracker({ game }: TrainTrackerProps) {
  const socket = useSocketInstance();
  const { trainStates, mexicanTrain, setTrainState, setMexicanTrain } = useGameStore();

  const sortedPlayers = [...game.players].sort((a, b) => a.position - b.position);

  const updatePlayerTrain = useCallback(
    (playerId: string, updates: Partial<PlayerTrainState>) => {
      const current = trainStates[playerId] ?? { isPublic: false, isMarked: false };
      const next = { ...current, ...updates };
      setTrainState(playerId, next);

      socket?.emit("train:update", {
        gameId: game.id,
        playerId,
        ...next,
      });
    },
    [socket, game.id, trainStates, setTrainState]
  );

  const updateMexicanTrain = useCallback(
    (updates: Partial<MexicanTrainState>) => {
      const next = { ...mexicanTrain, ...updates };
      setMexicanTrain(next);

      socket?.emit("mexican-train:update", {
        gameId: game.id,
        ...next,
      });
    },
    [socket, game.id, mexicanTrain, setMexicanTrain]
  );

  const resetAllTrains = useCallback(() => {
    socket?.emit("trains:reset", game.id);
  }, [socket, game.id]);

  return (
    <div className="space-y-3">
      {/* Mexican Train */}
      <TrainCard
        label="Mexican Train"
        sublabel="Community — always open"
        color="#6b7280"
        isPublic={mexicanTrain.isPublic}
        isMarked={mexicanTrain.isMarked}
        alwaysPublic
        onTogglePublic={() =>
          updateMexicanTrain({ isPublic: !mexicanTrain.isPublic })
        }
        onToggleMark={() =>
          updateMexicanTrain({ isMarked: !mexicanTrain.isMarked })
        }
      />

      <div className="border-t border-zinc-100" />

      {/* Player Trains */}
      {sortedPlayers.map((player) => {
        const state = trainStates[player.id] ?? { isPublic: false, isMarked: false };
        return (
          <TrainCard
            key={player.id}
            label={player.name}
            color={player.color}
            isPublic={state.isPublic}
            isMarked={state.isMarked}
            onTogglePublic={() =>
              updatePlayerTrain(player.id, { isPublic: !state.isPublic })
            }
            onToggleMark={() =>
              updatePlayerTrain(player.id, { isMarked: !state.isMarked })
            }
          />
        );
      })}

      {/* Reset button */}
      <div className="pt-3 border-t border-zinc-100">
        <button
          onClick={resetAllTrains}
          className="text-xs text-zinc-400 hover:text-zinc-600 transition-colors"
        >
          Reset all trains for next round
        </button>
      </div>
    </div>
  );
}

// ─── Train Card ───────────────────────────────────────────────────────────────

interface TrainCardProps {
  label: string;
  sublabel?: string;
  color: string;
  isPublic: boolean;
  isMarked: boolean;
  alwaysPublic?: boolean;
  onTogglePublic: () => void;
  onToggleMark: () => void;
}

function TrainCard({
  label,
  sublabel,
  color,
  isPublic,
  isMarked,
  alwaysPublic = false,
  onTogglePublic,
  onToggleMark,
}: TrainCardProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-md px-3 py-2.5 border transition-colors",
        isPublic
          ? "bg-amber-50/50 border-amber-200/70"
          : "bg-white border-zinc-200"
      )}
    >
      {/* Color swatch */}
      <div
        className="w-2.5 h-2.5 rounded-full shrink-0"
        style={{ backgroundColor: color }}
      />

      {/* Label */}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-zinc-900">{label}</div>
        {sublabel && (
          <div className="text-xs text-zinc-400">{sublabel}</div>
        )}
      </div>

      {/* Mark indicator / toggle */}
      <button
        onClick={onToggleMark}
        title={isMarked ? "Remove marker" : "Add marker"}
        className={cn(
          "w-7 h-7 flex items-center justify-center rounded-md border transition-all",
          isMarked
            ? "bg-zinc-900 border-zinc-900 text-white"
            : "bg-white border-zinc-200 text-zinc-300 hover:border-zinc-300 hover:text-zinc-500"
        )}
      >
        {/* Marker icon (double diamond) */}
        <svg className="w-3.5 h-3.5" viewBox="0 0 14 14" fill="none">
          <rect
            x="3.5"
            y="3.5"
            width="3"
            height="3"
            transform="rotate(45 3.5 5)"
            fill="currentColor"
          />
          <rect
            x="7.5"
            y="3.5"
            width="3"
            height="3"
            transform="rotate(45 7.5 5)"
            fill="currentColor"
          />
        </svg>
      </button>

      {/* Public/Private toggle */}
      {!alwaysPublic ? (
        <button
          onClick={onTogglePublic}
          className={cn(
            "flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-xs font-medium transition-all",
            isPublic
              ? "bg-amber-500 border-amber-500 text-white"
              : "bg-white border-zinc-200 text-zinc-500 hover:border-zinc-300"
          )}
        >
          {isPublic ? (
            <>
              <PublicIcon className="w-3 h-3" />
              Open
            </>
          ) : (
            <>
              <PrivateIcon className="w-3 h-3" />
              Private
            </>
          )}
        </button>
      ) : (
        <span className="flex items-center gap-1.5 h-7 px-2.5 text-xs text-zinc-400">
          <PublicIcon className="w-3 h-3" />
          Always open
        </span>
      )}
    </div>
  );
}

function PublicIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 12 12" fill="none">
      <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.2" />
      <path
        d="M6 1.5C4.5 3 3.5 4.5 3.5 6s1 3 2.5 4.5m0-9C7.5 3 8.5 4.5 8.5 6s-1 3-2.5 4.5M1.5 6h9"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PrivateIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 12 12" fill="none">
      <rect
        x="2"
        y="5.5"
        width="8"
        height="5.5"
        rx="1"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path
        d="M4 5.5V4a2 2 0 114 0v1.5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
