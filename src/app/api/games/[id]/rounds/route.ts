import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { broadcastGameUpdate } from "@/lib/socket-server";
import {
  getEngineForRound,
  getTotalRounds,
  isValidPipCount,
} from "@/lib/game-logic";

// POST /api/games/[id]/rounds — submit scores for the current round and advance
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const body = await req.json();
    const { scores } = body as {
      // scores: { playerId, pips }[]
      scores: Array<{ playerId: string; pips: number }>;
    };

    if (!scores || !Array.isArray(scores)) {
      return NextResponse.json({ error: "scores array is required" }, { status: 400 });
    }

    // Validate pip counts
    for (const s of scores) {
      if (!isValidPipCount(s.pips)) {
        return NextResponse.json(
          { error: `Invalid pip count ${s.pips} for player ${s.playerId}` },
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

    if (game.status !== "active") {
      return NextResponse.json({ error: "Game is not active" }, { status: 400 });
    }

    const currentRound = game.rounds.find((r) => r.completedAt === null);
    if (!currentRound) {
      return NextResponse.json({ error: "No active round found" }, { status: 400 });
    }

    // Verify all players have a score submitted
    const playerIds = game.players.map((p) => p.id);
    const submittedIds = scores.map((s) => s.playerId);
    const missing = playerIds.filter((id) => !submittedIds.includes(id));
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing scores for ${missing.length} player(s)` },
        { status: 400 }
      );
    }

    // Calculate new totals to check score limit
    const scoreLimit = game.scoreLimit;
    let gameOver = false;

    // Compute updated totals
    if (scoreLimit !== null) {
      for (const player of game.players) {
        const existingTotal = player.scores.reduce((s, sc) => s + sc.pips, 0);
        const thisRound = scores.find((s) => s.playerId === player.id)?.pips ?? 0;
        if (existingTotal + thisRound >= scoreLimit) {
          gameOver = true;
          break;
        }
      }
    }

    const totalRounds = getTotalRounds(game.startingDouble);
    const completedCount = game.rounds.filter((r) => r.completedAt !== null).length;
    const isLastRound = completedCount + 1 >= totalRounds;
    if (isLastRound) gameOver = true;

    // Prepare next round if game continues
    const nextRoundNumber = currentRound.number + 1;
    const nextEngine = getEngineForRound(game.startingDouble, nextRoundNumber);

    // Run all DB writes in a transaction
    await prisma.$transaction(async (tx) => {
      // Upsert scores for this round
      for (const { playerId, pips } of scores) {
        await tx.score.upsert({
          where: { playerId_roundId: { playerId, roundId: currentRound.id } },
          update: { pips },
          create: { pips, playerId, roundId: currentRound.id },
        });
      }

      // Mark round as completed
      await tx.round.update({
        where: { id: currentRound.id },
        data: { completedAt: new Date() },
      });

      // Create next round or end game
      if (!gameOver) {
        await tx.round.create({
          data: {
            number: nextRoundNumber,
            engine: nextEngine,
            gameId: params.id,
          },
        });
      } else {
        await tx.game.update({
          where: { id: params.id },
          data: { status: "completed" },
        });
      }
    });

    // Fetch fresh game state
    const updated = await prisma.game.findUnique({
      where: { id: params.id },
      include: {
        players: { orderBy: { position: "asc" }, include: { scores: true } },
        rounds: { orderBy: { number: "asc" }, include: { scores: true } },
      },
    });

    const formatted = formatGame(updated!);
    broadcastGameUpdate(params.id, "game:updated", formatted);

    return NextResponse.json(formatted);
  } catch (err) {
    console.error("POST /api/games/[id]/rounds:", err);
    return NextResponse.json({ error: "Failed to submit round" }, { status: 500 });
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function formatGame(game: any) {
  return {
    ...game,
    createdAt: game.createdAt.toISOString(),
    updatedAt: game.updatedAt.toISOString(),
    rules: typeof game.rules === "string" ? JSON.parse(game.rules) : game.rules,
    rounds: game.rounds.map((r: any) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      completedAt: r.completedAt?.toISOString() ?? null,
    })),
  };
}
