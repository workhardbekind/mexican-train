import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { broadcastGameUpdate } from "@/lib/socket-server";
import type { GameRules } from "@/types";

// GET /api/games/[id] — fetch full game state
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const game = await prisma.game.findUnique({
      where: { id: params.id },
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

    if (!game) {
      return NextResponse.json({ error: "Game not found" }, { status: 404 });
    }

    return NextResponse.json(formatGame(game));
  } catch (err) {
    console.error("GET /api/games/[id]:", err);
    return NextResponse.json({ error: "Failed to fetch game" }, { status: 500 });
  }
}

// PATCH /api/games/[id] — update game metadata / start game
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const body = await req.json();
    const { status, name, scoreLimit, rules } = body as {
      status?: string;
      name?: string;
      scoreLimit?: number | null;
      rules?: Partial<GameRules>;
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updateData: any = {};
    if (status !== undefined) updateData.status = status;
    if (name !== undefined) updateData.name = name;
    if (scoreLimit !== undefined) updateData.scoreLimit = scoreLimit;
    if (rules !== undefined) {
      // Merge with existing rules
      const existing = await prisma.game.findUnique({ where: { id: params.id } });
      if (existing) {
        const currentRules = JSON.parse(existing.rules as string);
        updateData.rules = JSON.stringify({ ...currentRules, ...rules });
      }
    }

    const game = await prisma.game.update({
      where: { id: params.id },
      data: updateData,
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

    const formatted = formatGame(game);

    // Broadcast to all connected clients in this game
    broadcastGameUpdate(params.id, "game:updated", formatted);

    return NextResponse.json(formatted);
  } catch (err) {
    console.error("PATCH /api/games/[id]:", err);
    return NextResponse.json({ error: "Failed to update game" }, { status: 500 });
  }
}

// DELETE /api/games/[id] — delete a game
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await prisma.game.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/games/[id]:", err);
    return NextResponse.json({ error: "Failed to delete game" }, { status: 500 });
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
