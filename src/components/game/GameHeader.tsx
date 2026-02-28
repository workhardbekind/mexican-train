"use client";

import { cn } from "@/lib/utils";
import { formatDouble, getTotalRounds } from "@/lib/game-logic";
import type { Game, Round } from "@/types";

interface GameHeaderProps {
  game: Game;
  currentRound: Round | null;
  isConnected: boolean;
  connectedCount?: number;
  onShare?: () => void;
}

export function GameHeader({ game, currentRound, isConnected, connectedCount, onShare }: GameHeaderProps) {
  const completedRounds = game.rounds.filter((r) => r.completedAt !== null).length;
  const totalRounds = getTotalRounds(game.startingDouble);

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
        {/* Left: game name + breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <a
            href="/"
            className="text-zinc-400 hover:text-zinc-600 transition-colors shrink-0"
            title="All games"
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
          <span className="text-sm font-medium text-zinc-900 truncate">
            {game.name ?? "Mexican Train"}
          </span>
          {game.status === "completed" && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-zinc-100 text-zinc-500">
              Finished
            </span>
          )}
        </div>

        {/* Center: engine + round progress */}
        {game.status === "active" && currentRound && (
          <div className="flex items-center gap-4 text-sm">
            <div className="text-center">
              <div className="text-[10px] font-medium text-zinc-400 uppercase tracking-wider">
                Engine
              </div>
              <div className="font-semibold text-zinc-900 tabular-nums">
                {formatDouble(currentRound.engine)}
              </div>
            </div>
            <div className="w-px h-8 bg-zinc-100" />
            <div className="text-center">
              <div className="text-[10px] font-medium text-zinc-400 uppercase tracking-wider">
                Round
              </div>
              <div className="font-semibold text-zinc-900 tabular-nums">
                {currentRound.number}
                <span className="text-zinc-400 font-normal">
                  /{totalRounds}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Right: share + connection status */}
        <div className="flex items-center gap-3 shrink-0">
          {onShare && (
            <button
              onClick={onShare}
              className="flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-zinc-200 text-xs text-zinc-600 hover:bg-zinc-50 transition-colors"
              title="Copy invite link"
            >
              <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none">
                <path d="M8 1h3v3M11 1L6.5 5.5M5 2H2a1 1 0 00-1 1v7a1 1 0 001 1h7a1 1 0 001-1V7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Share
            </button>
          )}
          <div className="flex items-center gap-1.5">
            <div
              className={cn(
                "w-1.5 h-1.5 rounded-full transition-colors duration-300",
                isConnected ? "bg-green-500" : "bg-zinc-300"
              )}
            />
            <span className="text-xs text-zinc-400">
              {isConnected ? (connectedCount && connectedCount > 1 ? `${connectedCount} online` : "Live") : "Offline"}
            </span>
          </div>
        </div>
      </div>

      {/* Round progress bar */}
      {game.status === "active" && totalRounds > 0 && (
        <div className="h-0.5 bg-zinc-100">
          <div
            className="h-full bg-blue-500 transition-all duration-500"
            style={{ width: `${(completedRounds / totalRounds) * 100}%` }}
          />
        </div>
      )}
    </header>
  );
}
