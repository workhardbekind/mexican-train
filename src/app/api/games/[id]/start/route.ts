import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { broadcastGameUpdate } from "@/lib/socket-server";
import { getEngineForRound } from "@/lib/game-logic";

// POST /api/games/[id]/start — transition from setup to active, create round 1
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const game = await prisma.game.findUnique({
      where: { id: params.id },
      include: { players: true, rounds: true },
    });

    if (!game) {
      return NextResponse.json({ error: "Game not found" }, { status: 404 });
    }

    if (game.status !== "setup") {
      return NextResponse.json({ error: "Game already started" }, { status: 400 });
    }

    if (game.players.length < 2) {
      return NextResponse.json({ error: "Need at least 2 players" }, { status: 400 });
    }

    const engine = getEngineForRound(game.startingDouble, 1);

    const updated = await prisma.game.update({
      where: { id: params.id },
      data: {
        status: "active",
        rounds: {
          create: {
            number: 1,
            engine,
          },
        },
      },
      include: {
        players: {
          orderBy: { position: "asc" },
          include: { scores: true },
        },
        rounds: {
          orderBy: { number: "asc" },
          include: { scores: true },
        },
      },
    });

    const formatted = formatGame(updated);
    broadcastGameUpdate(params.id, "game:updated", formatted);

    return NextResponse.json(formatted);
  } catch (err) {
    console.error("POST /api/games/[id]/start:", err);
    return NextResponse.json({ error: "Failed to start game" }, { status: 500 });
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
