import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getPlayerColor } from "@/lib/game-logic";
import type { GameRules } from "@/types";

const defaultRules: GameRules = {
  doubleSatisfaction: false,
  orphanDoubles: false,
  publicTrainAfterRounds: null,
  chickenFoot: false,
};

// GET /api/games — list all games (summaries)
export async function GET() {
  try {
    const games = await prisma.game.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        players: { select: { id: true, name: true } },
        rounds: {
          select: { id: true, completedAt: true, scores: true },
        },
      },
    });

    const summaries = games.map((game) => {
      const completedRounds = game.rounds.filter((r) => r.completedAt !== null);
      let winner: string | null = null;

      if (game.status === "completed" && game.players.length > 0) {
        // Find player with lowest total score
        const totals = game.players.map((player) => {
          const total = game.rounds.reduce((sum, round) => {
            const score = round.scores.find((s) => s.playerId === player.id);
            return sum + (score?.pips ?? 0);
          }, 0);
          return { name: player.name, total };
        });
        totals.sort((a, b) => a.total - b.total);
        winner = totals[0]?.name ?? null;
      }

      return {
        id: game.id,
        name: game.name,
        createdAt: game.createdAt.toISOString(),
        status: game.status,
        playerCount: game.players.length,
        roundCount: completedRounds.length,
        winner,
      };
    });

    return NextResponse.json(summaries);
  } catch (err) {
    console.error("GET /api/games:", err);
    return NextResponse.json({ error: "Failed to fetch games" }, { status: 500 });
  }
}

// POST /api/games — create a new game
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      name,
      players: playerNames,
      startingDouble = 12,
      scoreLimit = null,
      rules = defaultRules,
    } = body as {
      name?: string;
      players: string[];
      startingDouble?: number;
      scoreLimit?: number | null;
      rules?: Partial<GameRules>;
    };

    if (!playerNames || playerNames.length < 2) {
      return NextResponse.json(
        { error: "At least 2 players are required" },
        { status: 400 }
      );
    }

    if (playerNames.length > 8) {
      return NextResponse.json(
        { error: "Maximum 8 players allowed" },
        { status: 400 }
      );
    }

    if (startingDouble < 0 || startingDouble > 12) {
      return NextResponse.json(
        { error: "Starting double must be between 0 and 12" },
        { status: 400 }
      );
    }

    const mergedRules: GameRules = { ...defaultRules, ...rules };

    const game = await prisma.game.create({
      data: {
        name: name?.trim() || null,
        startingDouble,
        scoreLimit,
        rules: JSON.stringify(mergedRules),
        status: "setup",
        players: {
          create: playerNames.map((name: string, i: number) => ({
            name: name.trim(),
            color: getPlayerColor(i),
            position: i,
          })),
        },
      },
      include: {
        players: { include: { scores: true } },
        rounds: { include: { scores: true } },
      },
    });

    const formatted = formatGame(game);
    return NextResponse.json(formatted, { status: 201 });
  } catch (err) {
    console.error("POST /api/games:", err);
    return NextResponse.json({ error: "Failed to create game" }, { status: 500 });
  }
}

// Helper to convert Prisma dates to ISO strings and parse JSON rules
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
