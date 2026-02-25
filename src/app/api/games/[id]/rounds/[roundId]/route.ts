import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { broadcastGameUpdate } from "@/lib/socket-server";
import { isValidPipCount, getEngineForRound, getTotalRounds } from "@/lib/game-logic";

type Params = { params: { id: string; roundId: string } };

// PATCH /api/games/[id]/rounds/[roundId] — edit scores for a completed round
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    const { scores } = body as { scores: Array<{ playerId: string; pips: number }> };

    if (!scores || !Array.isArray(scores)) {
      return NextResponse.json({ error: "scores array is required" }, { status: 400 });
    }

    for (const s of scores) {
      if (!isValidPipCount(s.pips)) {
        return NextResponse.json(
          { error: `Invalid pip count ${s.pips}` },
          { status: 400 }
        );
      }
    }

    const game = await prisma.game.findUnique({
      where: { id: params.id },
      include: {
        players: { orderBy: { position: "asc" }, include: { scores: true } },
        rounds: { orderBy: { number: "asc" }, include: { scores: true } },
      },
    });

    if (!game) {
      return NextResponse.json({ error: "Game not found" }, { status: 404 });
    }

    const round = game.rounds.find((r) => r.id === params.roundId);
    if (!round) {
      return NextResponse.json({ error: "Round not found" }, { status: 404 });
    }
    if (!round.completedAt) {
      return NextResponse.json({ error: "Round is not yet completed" }, { status: 400 });
    }

    // All current players must have a score
    const playerIds = game.players.map((p) => p.id);
    const submittedIds = scores.map((s) => s.playerId);
    const missing = playerIds.filter((id) => !submittedIds.includes(id));
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing scores for ${missing.length} player(s)` },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      for (const { playerId, pips } of scores) {
        await tx.score.upsert({
          where: { playerId_roundId: { playerId, roundId: round.id } },
          update: { pips },
          create: { pips, playerId, roundId: round.id },
        });
      }

      // Re-evaluate score limit for active games
      if (game.status === "active" && game.scoreLimit !== null) {
        // Compute updated totals using the new scores for this round
        let gameOver = false;
        for (const player of game.players) {
          const otherRoundsTotal = player.scores
            .filter((s) => s.roundId !== round.id)
            .reduce((sum, s) => sum + s.pips, 0);
          const thisRound = scores.find((s) => s.playerId === player.id)?.pips ?? 0;
          if (otherRoundsTotal + thisRound >= game.scoreLimit) {
            gameOver = true;
            break;
          }
        }

        if (gameOver) {
          // Check if this was the last round
          const totalRounds = getTotalRounds(game.startingDouble);
          const completedCount = game.rounds.filter((r) => r.completedAt !== null).length;
          if (completedCount >= totalRounds) {
            await tx.game.update({
              where: { id: params.id },
              data: { status: "completed" },
            });
          }
        }
      }
    });

    const updated = await fetchFullGame(params.id);
    if (updated) broadcastGameUpdate(params.id, "game:updated", updated);

    return NextResponse.json(updated);
  } catch (err) {
    console.error("PATCH /api/games/[id]/rounds/[roundId]:", err);
    return NextResponse.json({ error: "Failed to update round" }, { status: 500 });
  }
}

// DELETE /api/games/[id]/rounds/[roundId] — remove the last completed round
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const game = await prisma.game.findUnique({
      where: { id: params.id },
      include: { rounds: { orderBy: { number: "asc" } } },
    });

    if (!game) {
      return NextResponse.json({ error: "Game not found" }, { status: 404 });
    }

    if (game.status !== "active" && game.status !== "completed") {
      return NextResponse.json(
        { error: "Cannot delete rounds from a setup game" },
        { status: 400 }
      );
    }

    const completedRounds = game.rounds.filter((r) => r.completedAt !== null);
    if (completedRounds.length === 0) {
      return NextResponse.json({ error: "No completed rounds to delete" }, { status: 400 });
    }

    const lastCompleted = completedRounds[completedRounds.length - 1];
    if (lastCompleted.id !== params.roundId) {
      return NextResponse.json(
        { error: "Only the most recently completed round can be deleted" },
        { status: 400 }
      );
    }

    const currentRound = game.rounds.find((r) => r.completedAt === null) ?? null;

    await prisma.$transaction(async (tx) => {
      // Delete the round (scores cascade automatically)
      await tx.round.delete({ where: { id: lastCompleted.id } });

      if (game.status === "completed") {
        // Restore game to active and recreate the round slot
        await tx.game.update({
          where: { id: params.id },
          data: { status: "active" },
        });
        await tx.round.create({
          data: {
            number: lastCompleted.number,
            engine: lastCompleted.engine,
            gameId: params.id,
          },
        });
      } else if (currentRound) {
        // Game is active — fix the current uncompleted round's number and engine
        await tx.round.update({
          where: { id: currentRound.id },
          data: { number: lastCompleted.number, engine: lastCompleted.engine },
        });
      }
    });

    const updated = await fetchFullGame(params.id);
    if (updated) broadcastGameUpdate(params.id, "game:updated", updated);

    return NextResponse.json(updated);
  } catch (err) {
    console.error("DELETE /api/games/[id]/rounds/[roundId]:", err);
    return NextResponse.json({ error: "Failed to delete round" }, { status: 500 });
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
