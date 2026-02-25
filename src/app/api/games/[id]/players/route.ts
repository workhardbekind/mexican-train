import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { broadcastGameUpdate } from "@/lib/socket-server";
import { getPlayerColor } from "@/lib/game-logic";

// POST /api/games/[id]/players — add a player (setup or active)
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { name } = await req.json();

    if (!name?.trim()) {
      return NextResponse.json({ error: "Player name is required" }, { status: 400 });
    }

    const game = await prisma.game.findUnique({
      where: { id: params.id },
      include: {
        players: true,
        rounds: { include: { scores: true } },
      },
    });

    if (!game) {
      return NextResponse.json({ error: "Game not found" }, { status: 404 });
    }

    if (game.status !== "setup" && game.status !== "active") {
      return NextResponse.json(
        { error: "Cannot add players to a completed game" },
        { status: 400 }
      );
    }

    if (game.players.length >= 8) {
      return NextResponse.json({ error: "Maximum 8 players" }, { status: 400 });
    }

    const position = game.players.length;

    // Create the player and backfill scores for completed rounds (active games only)
    await prisma.$transaction(async (tx) => {
      const newPlayer = await tx.player.create({
        data: {
          name: name.trim(),
          color: getPlayerColor(position),
          position,
          gameId: params.id,
        },
      });

      if (game.status === "active") {
        const completedRounds = game.rounds.filter((r) => r.completedAt !== null);
        const existingPlayerCount = game.players.length;

        for (const round of completedRounds) {
          const sumPips = round.scores.reduce((sum, s) => sum + s.pips, 0);
          const avg = existingPlayerCount > 0
            ? Math.round(sumPips / existingPlayerCount)
            : 0;

          await tx.score.create({
            data: { pips: avg, playerId: newPlayer.id, roundId: round.id },
          });
        }
      }
    });

    // Fetch and broadcast updated game
    const updated = await fetchFullGame(params.id);
    if (updated) broadcastGameUpdate(params.id, "game:updated", updated);

    return NextResponse.json(updated, { status: 201 });
  } catch (err) {
    console.error("POST /api/games/[id]/players:", err);
    return NextResponse.json({ error: "Failed to add player" }, { status: 500 });
  }
}

// DELETE /api/games/[id]/players?playerId=xxx — remove a player (setup or active)
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { searchParams } = new URL(req.url);
    const playerId = searchParams.get("playerId");

    if (!playerId) {
      return NextResponse.json({ error: "playerId is required" }, { status: 400 });
    }

    const game = await prisma.game.findUnique({
      where: { id: params.id },
      include: { players: { orderBy: { position: "asc" } } },
    });

    if (!game) {
      return NextResponse.json({ error: "Game not found" }, { status: 404 });
    }

    if (game.status !== "setup" && game.status !== "active") {
      return NextResponse.json(
        { error: "Cannot remove players from a completed game" },
        { status: 400 }
      );
    }

    if (game.players.length <= 2) {
      return NextResponse.json(
        { error: "Cannot remove player — minimum 2 required" },
        { status: 400 }
      );
    }

    await prisma.player.delete({ where: { id: playerId } });

    // Re-sequence remaining player positions
    const remaining = game.players
      .filter((p) => p.id !== playerId)
      .map((p, i) => ({ id: p.id, position: i }));

    await Promise.all(
      remaining.map((p) =>
        prisma.player.update({ where: { id: p.id }, data: { position: p.position } })
      )
    );

    const updated = await fetchFullGame(params.id);
    if (updated) broadcastGameUpdate(params.id, "game:updated", updated);

    return NextResponse.json(updated);
  } catch (err) {
    console.error("DELETE /api/games/[id]/players:", err);
    return NextResponse.json({ error: "Failed to remove player" }, { status: 500 });
  }
}

async function fetchFullGame(id: string) {
  const game = await prisma.game.findUnique({
    where: { id },
    include: {
      players: { orderBy: { position: "asc" }, include: { scores: true } },
      rounds: { orderBy: { number: "asc" }, include: { scores: true } },
    },
  });

  if (!game) return null;

  return {
    ...game,
    createdAt: game.createdAt.toISOString(),
    updatedAt: game.updatedAt.toISOString(),
    rules: typeof game.rules === "string" ? JSON.parse(game.rules) : game.rules,
    rounds: game.rounds.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      completedAt: r.completedAt?.toISOString() ?? null,
    })),
  };
}
