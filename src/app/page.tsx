"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { GameSetup } from "@/components/game/GameSetup";
import { Modal, Confirm } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { formatRelativeTime } from "@/lib/game-logic";
import type { GameSummary } from "@/types";
import { cn } from "@/lib/utils";

export default function HomePage() {
  const router = useRouter();
  const { toast } = useToast();

  const [games, setGames] = useState<GameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<GameSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function loadGames() {
    try {
      const res = await fetch("/api/games");
      if (res.ok) setGames(await res.json());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadGames();
  }, []);

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/games/${deleteTarget.id}`, { method: "DELETE" });
      setGames((prev) => prev.filter((g) => g.id !== deleteTarget.id));
      toast("Game deleted", "success");
    } catch {
      toast("Failed to delete game", "error");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  const activeGames = games.filter((g) => g.status === "active");
  const completedGames = games.filter((g) => g.status === "completed");
  const setupGames = games.filter((g) => g.status === "setup");

  return (
    <div className="min-h-screen bg-zinc-50">
      {/* Header */}
      <header className="border-b border-zinc-200 bg-white">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {/* Logo mark */}
            <div className="flex gap-0.5">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="w-2 h-2 rounded-sm bg-zinc-900"
                  style={{ opacity: 1 - i * 0.25 }}
                />
              ))}
            </div>
            <span className="text-sm font-semibold text-zinc-900">Mexican Train</span>
          </div>

          <button
            onClick={() => setShowNew(true)}
            className="h-8 px-3 text-sm font-medium rounded-md bg-zinc-900 text-white hover:bg-zinc-800 transition-colors"
          >
            New game
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        {loading ? (
          <div className="py-20 flex justify-center">
            <div className="w-5 h-5 border-2 border-zinc-200 border-t-zinc-600 rounded-full animate-spin" />
          </div>
        ) : games.length === 0 ? (
          <EmptyState onNew={() => setShowNew(true)} />
        ) : (
          <div className="space-y-8">
            {/* Active games */}
            {activeGames.length > 0 && (
              <GameSection
                title="In Progress"
                games={activeGames}
                onDelete={setDeleteTarget}
              />
            )}

            {/* Setup games */}
            {setupGames.length > 0 && (
              <GameSection
                title="Setup"
                games={setupGames}
                onDelete={setDeleteTarget}
              />
            )}

            {/* Completed games */}
            {completedGames.length > 0 && (
              <GameSection
                title="Completed"
                games={completedGames}
                onDelete={setDeleteTarget}
                muted
              />
            )}
          </div>
        )}
      </main>

      {/* New game modal */}
      <Modal
        open={showNew}
        onClose={() => setShowNew(false)}
        title="New Game"
        description="Set up your Mexican Train session"
        size="lg"
      >
        <GameSetup />
      </Modal>

      {/* Footer */}
      <footer className="max-w-3xl mx-auto px-4 py-6 mt-4 border-t border-zinc-100">
        <a
          href="https://ko-fi.com/workhardbekind"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-zinc-600 transition-colors"
        >
          <svg className="w-3.5 h-3.5 text-[#FF5E5B]" viewBox="0 0 24 24" fill="currentColor">
            <path d="M23.881 8.948c-.773-4.085-4.859-4.593-4.859-4.593H.723c-.604 0-.679.798-.679.798s-.082 7.324-.022 11.822c.164 2.424 2.586 2.672 2.586 2.672s8.267-.023 11.966-.049c2.438-.426 2.683-2.566 2.658-3.734 4.352.24 7.422-2.831 6.649-6.916zm-11.062 3.511c-1.246 1.453-4.011 3.976-4.011 3.976s-.121.119-.31.023c-.076-.057-.108-.09-.108-.09-.443-.441-3.368-3.049-4.034-3.954-.709-.965-1.041-2.7-.091-3.71.951-1.01 3.005-1.086 4.363.407 0 0 1.565-1.782 3.468-.963 1.904.82 1.832 2.655.723 4.311zm6.173.478c-.928.116-1.682.028-1.682.028V7.284h1.77s1.971.551 1.971 2.638c0 1.913-.985 2.667-2.059 3.015z"/>
          </svg>
          Buy Dave a coffee
        </a>
      </footer>

      {/* Delete confirm */}
      <Confirm
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete this game?"
        description={
          deleteTarget
            ? `"${deleteTarget.name ?? "Untitled game"}" and all its scores will be permanently removed.`
            : ""
        }
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
}

// ─── Game Section ─────────────────────────────────────────────────────────────

function GameSection({
  title,
  games,
  onDelete,
  muted = false,
}: {
  title: string;
  games: GameSummary[];
  onDelete: (game: GameSummary) => void;
  muted?: boolean;
}) {
  return (
    <section>
      <h2 className="text-xs font-medium text-zinc-400 uppercase tracking-wider mb-3">
        {title}
      </h2>
      <div className="space-y-1.5">
        {games.map((game) => (
          <GameCard key={game.id} game={game} onDelete={onDelete} muted={muted} />
        ))}
      </div>
    </section>
  );
}

// ─── Game Card ────────────────────────────────────────────────────────────────

function GameCard({
  game,
  onDelete,
  muted,
}: {
  game: GameSummary;
  onDelete: (game: GameSummary) => void;
  muted: boolean;
}) {
  const router = useRouter();

  return (
    <div
      className={cn(
        "group flex items-center gap-4 px-4 py-3 rounded-md border transition-colors cursor-pointer",
        muted
          ? "bg-white border-zinc-100 hover:border-zinc-200"
          : "bg-white border-zinc-200 hover:border-zinc-300"
      )}
      onClick={() => router.push(`/game/${game.id}`)}
    >
      {/* Status indicator */}
      <div
        className={cn(
          "w-1.5 h-1.5 rounded-full shrink-0",
          game.status === "active"
            ? "bg-green-500"
            : game.status === "setup"
            ? "bg-amber-400"
            : "bg-zinc-300"
        )}
      />

      {/* Name + meta */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "text-sm font-medium truncate",
              muted ? "text-zinc-500" : "text-zinc-900"
            )}
          >
            {game.name ?? "Untitled game"}
          </span>
          {game.status === "completed" && game.winner && (
            <span className="text-xs text-zinc-400 truncate hidden sm:inline">
              · {game.winner} won
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-xs text-zinc-400">
            {game.playerCount} players
          </span>
          {game.roundCount > 0 && (
            <>
              <span className="text-zinc-200">·</span>
              <span className="text-xs text-zinc-400">
                {game.roundCount} rounds
              </span>
            </>
          )}
          <span className="text-zinc-200">·</span>
          <span className="text-xs text-zinc-400">
            {formatRelativeTime(game.createdAt)}
          </span>
        </div>
      </div>

      {/* Delete button */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onDelete(game);
        }}
        className="opacity-0 group-hover:opacity-100 transition-opacity w-7 h-7 flex items-center justify-center rounded-md text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100"
      >
        <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none">
          <path
            d="M5.5 3V2.5a.5.5 0 01.5-.5h4a.5.5 0 01.5.5V3M2.5 3h11M3.5 3l.7 9.5a.5.5 0 00.5.5h6.6a.5.5 0 00.5-.5L12.5 3"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {/* Arrow */}
      <svg
        className={cn(
          "w-4 h-4 shrink-0 transition-colors",
          muted ? "text-zinc-200" : "text-zinc-300 group-hover:text-zinc-500"
        )}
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
    </div>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────

function EmptyState({ onNew }: { onNew: () => void }) {
  return (
    <div className="py-20 text-center">
      <div className="flex justify-center gap-1 mb-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="rounded-sm bg-zinc-200"
            style={{
              width: i % 2 === 0 ? 10 : 16,
              height: i % 2 === 0 ? 16 : 10,
              opacity: 0.4 + (i / 6) * 0.4,
            }}
          />
        ))}
      </div>
      <h1 className="text-lg font-semibold text-zinc-900 mb-1">
        No games yet
      </h1>
      <p className="text-sm text-zinc-500 mb-6 max-w-xs mx-auto">
        Start your first Mexican Train session to track scores and trains.
      </p>
      <button
        onClick={onNew}
        className="h-9 px-4 text-sm font-medium rounded-md bg-zinc-900 text-white hover:bg-zinc-800 transition-colors"
      >
        Start a new game
      </button>
    </div>
  );
}
