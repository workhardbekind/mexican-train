import { Server } from "socket.io";
import type { Server as HTTPServer } from "http";
import type { TrainStateMap, MexicanTrainState, VirtualGamePublicState } from "@/types";
import {
  dealTiles,
  getOpenEnd,
  canPlace,
  orientTile,
  countPips,
  getValidTrains,
  hasAnyPlayableMove,
  isDouble,
} from "@/lib/domino-engine";
import type { Tile, PlacedTile } from "@/lib/domino-engine";
import { prisma } from "@/lib/db";
import { getEngineForRound, getTotalRounds } from "@/lib/game-logic";

// ─── Train State (existing) ───────────────────────────────────────────────────

const gameTrainState = new Map<string, TrainStateMap>();
const mexicanTrainState = new Map<string, MexicanTrainState>();

// ─── Virtual Game State ───────────────────────────────────────────────────────

interface VirtualGameServerState {
  phase: "idle" | "playing" | "round_over";
  engine: number;
  playerOrder: string[]; // player IDs in turn order
  currentPlayerIndex: number;
  boneyard: Tile[];
  hands: Record<string, Tile[]>; // server-only — never sent to clients
  trains: Record<string, PlacedTile[]>; // playerId → placed tiles
  mexicanTrain: PlacedTile[];
  publicTrains: Set<string>; // playerIds with open trains
  drawnThisTurn: boolean; // current player has drawn this turn
  /**
   * Set when a chicken-foot double has been played and not yet fully satisfied.
   * tilesNeeded counts down from 3; doublePip is shared by all 3 legs.
   * Each player in turn must satisfy one leg before playing elsewhere.
   */
  pendingDouble: { trainId: string; doublePip: number; tilesNeeded: number } | null;
  roundScores?: Record<string, number>; // set on round_over
}

const virtualGameState = new Map<string, VirtualGameServerState>();

// socketId → { gameId, playerId }
const socketPlayerMap = new Map<string, { gameId: string; playerId: string }>();

// ─── Socket.io Server ─────────────────────────────────────────────────────────

let io: Server;

export function initSocketServer(httpServer: HTTPServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
    maxHttpBufferSize: 1e6,
  });

  io.on("connection", (socket) => {
    console.log(`[ws] client connected: ${socket.id}`);

    // ── Room management ────────────────────────────────────────────────────

    socket.on("join:game", (gameId: string) => {
      socket.join(`game:${gameId}`);
      console.log(`[ws] ${socket.id} joined game ${gameId}`);

      // Send current train state
      const trains = gameTrainState.get(gameId) ?? {};
      const mexicanTrain = mexicanTrainState.get(gameId) ?? {
        isPublic: true,
        isMarked: false,
      };
      socket.emit("trains:sync", { trains, mexicanTrain });

      // Send current virtual game state if one exists
      const vg = virtualGameState.get(gameId);
      if (vg) {
        socket.emit("vgame:state", buildPublicState(vg));
      }

      // Broadcast updated connected count
      broadcastConnectedCount(gameId);
    });

    socket.on("leave:game", (gameId: string) => {
      socket.leave(`game:${gameId}`);
      broadcastConnectedCount(gameId);
    });

    // ── Train state (existing) ─────────────────────────────────────────────

    socket.on(
      "train:update",
      (data: {
        gameId: string;
        playerId: string;
        isPublic?: boolean;
        isMarked?: boolean;
      }) => {
        const { gameId, playerId, ...updates } = data;
        const trains = gameTrainState.get(gameId) ?? {};
        trains[playerId] = {
          isPublic: updates.isPublic ?? trains[playerId]?.isPublic ?? false,
          isMarked: updates.isMarked ?? trains[playerId]?.isMarked ?? false,
        };
        gameTrainState.set(gameId, trains);
        io.to(`game:${gameId}`).emit("train:updated", { playerId, ...trains[playerId] });
      }
    );

    socket.on(
      "mexican-train:update",
      (data: { gameId: string; isPublic?: boolean; isMarked?: boolean }) => {
        const { gameId, ...updates } = data;
        const current = mexicanTrainState.get(gameId) ?? {
          isPublic: true,
          isMarked: false,
        };
        const next: MexicanTrainState = {
          isPublic: updates.isPublic ?? current.isPublic,
          isMarked: updates.isMarked ?? current.isMarked,
        };
        mexicanTrainState.set(gameId, next);
        io.to(`game:${gameId}`).emit("mexican-train:updated", next);
      }
    );

    socket.on("trains:reset", (gameId: string) => {
      gameTrainState.delete(gameId);
      mexicanTrainState.delete(gameId);
      io.to(`game:${gameId}`).emit("trains:sync", {
        trains: {},
        mexicanTrain: { isPublic: true, isMarked: false },
      });
    });

    // ── Virtual Game ───────────────────────────────────────────────────────

    /**
     * vgame:claim — player claims a player slot for this socket.
     */
    socket.on("vgame:claim", ({ gameId, playerId }: { gameId: string; playerId: string }) => {
      socketPlayerMap.set(socket.id, { gameId, playerId });
      console.log(`[ws] ${socket.id} claimed player ${playerId} in game ${gameId}`);

      const vg = virtualGameState.get(gameId);
      if (vg) {
        socket.emit("vgame:state", buildPublicState(vg));
        socket.emit("vgame:hand", vg.hands[playerId] ?? []);
      } else {
        socket.emit("vgame:state", null);
        socket.emit("vgame:hand", []);
      }
    });

    /**
     * vgame:start-round — deal tiles and start the virtual round.
     * Uses the current active round's engine from the DB.
     */
    socket.on("vgame:start-round", async ({ gameId }: { gameId: string }) => {
      try {
        const game = await prisma.game.findUnique({
          where: { id: gameId },
          include: {
            players: { orderBy: { position: "asc" } },
            rounds: { orderBy: { number: "asc" }, include: { scores: true } },
          },
        });

        if (!game || game.status !== "active") {
          socket.emit("vgame:error", { message: "Game is not active" });
          return;
        }

        const currentRound = game.rounds.find((r) => r.completedAt === null);
        if (!currentRound) {
          socket.emit("vgame:error", { message: "No active round" });
          return;
        }

        const playerOrder = game.players.map((p) => p.id);
        const { hands, boneyard } = dealTiles(playerOrder, currentRound.engine);

        const state: VirtualGameServerState = {
          phase: "playing",
          engine: currentRound.engine,
          playerOrder,
          currentPlayerIndex: 0,
          boneyard,
          hands,
          trains: Object.fromEntries(playerOrder.map((pid) => [pid, []])),
          mexicanTrain: [],
          publicTrains: new Set<string>(),
          drawnThisTurn: false,
          pendingDouble: null,
        };

        virtualGameState.set(gameId, state);
        emitVGameState(gameId);
        console.log(`[ws] vgame started for game ${gameId}, engine=${currentRound.engine}`);
      } catch (err) {
        console.error("[ws] vgame:start-round error:", err);
        socket.emit("vgame:error", { message: "Failed to start round" });
      }
    });

    /**
     * vgame:play-tile — play a tile from hand onto a train.
     */
    socket.on(
      "vgame:play-tile",
      ({ gameId, tileIndex, trainId }: { gameId: string; tileIndex: number; trainId: string }) => {
        const claim = socketPlayerMap.get(socket.id);
        if (!claim || claim.gameId !== gameId) {
          socket.emit("vgame:error", { message: "You are not a player in this game" });
          return;
        }

        const vg = virtualGameState.get(gameId);
        if (!vg || vg.phase !== "playing") {
          socket.emit("vgame:error", { message: "No active virtual game" });
          return;
        }

        const { playerId } = claim;
        const currentPlayerId = vg.playerOrder[vg.currentPlayerIndex];

        if (playerId !== currentPlayerId) {
          socket.emit("vgame:error", { message: "It is not your turn" });
          return;
        }

        const hand = vg.hands[playerId] ?? [];
        const tile = hand[tileIndex];
        if (!tile) {
          socket.emit("vgame:error", { message: "Invalid tile index" });
          return;
        }

        // Get the train array
        const trainTiles = trainId === "mexican" ? vg.mexicanTrain : vg.trains[trainId];
        if (!trainTiles) {
          socket.emit("vgame:error", { message: "Invalid train" });
          return;
        }

        // Validate the play against the current board state.
        // When a chicken foot is pending, only the pending train is legal and
        // the tile must match doublePip (not the last tile's exposed end).
        const validTrains = getValidTrains(
          tile,
          playerId,
          [...vg.publicTrains],
          vg.trains,
          vg.mexicanTrain,
          vg.engine,
          vg.pendingDouble
        );
        if (!validTrains.includes(trainId)) {
          const msg = vg.pendingDouble
            ? `Must play on the chicken foot (train ${vg.pendingDouble.trainId}) — ${vg.pendingDouble.tilesNeeded} tile(s) still needed`
            : "Cannot play that tile on that train";
          socket.emit("vgame:error", { message: msg });
          return;
        }

        // When satisfying a chicken foot, all legs connect to the same double pip.
        const openEnd = vg.pendingDouble
          ? vg.pendingDouble.doublePip
          : getOpenEnd(trainTiles, vg.engine);
        const placed = orientTile(tile, openEnd);

        // Place tile
        if (trainId === "mexican") {
          vg.mexicanTrain.push(placed);
        } else {
          vg.trains[trainId].push(placed);
        }

        // Remove from hand
        vg.hands[playerId] = hand.filter((_, i) => i !== tileIndex);
        vg.drawnThisTurn = false;

        // If player played on their own train and it was public, it becomes private again
        if (trainId === playerId) {
          vg.publicTrains.delete(playerId);
        }

        // ── Chicken Foot / Double satisfaction logic ─────────────────────────
        //
        // When a double is played, a "chicken foot" opens: 3 tiles must branch
        // from it before normal play resumes. All 3 legs use doublePip as the
        // connecting end. Turn stays with the player who played the double so
        // they immediately attempt to satisfy leg 1; after each leg the turn
        // advances until tilesNeeded reaches 0.
        //
        // • Double played anywhere      → new chicken foot, tilesNeeded=3, turn stays
        // • Non-double on pending train → tilesNeeded--; if 0: foot satisfied; advance turn
        // • Double on pending train     → counts as leg 1, opens new foot on same train

        if (isDouble(placed)) {
          // Start a new chicken foot (3 legs needed). Turn stays so this player
          // immediately attempts to satisfy leg 1.
          vg.pendingDouble = { trainId, doublePip: placed.h, tilesNeeded: 3 };
        } else if (vg.pendingDouble) {
          // This tile satisfies one leg of the chicken foot.
          vg.pendingDouble.tilesNeeded -= 1;
          if (vg.pendingDouble.tilesNeeded === 0) {
            vg.pendingDouble = null; // All 3 legs played — chicken foot satisfied
          }

          if (vg.hands[playerId].length === 0) {
            endRound(gameId, vg).catch((err) =>
              console.error("[ws] endRound error:", err)
            );
            return;
          }

          advanceTurn(vg); // Advance after each satisfaction leg
        } else {
          // Normal play — no chicken foot active.
          if (vg.hands[playerId].length === 0) {
            endRound(gameId, vg).catch((err) =>
              console.error("[ws] endRound error:", err)
            );
            return;
          }

          advanceTurn(vg);
        }

        emitVGameState(gameId);
      }
    );

    /**
     * vgame:draw-tile — draw a tile from the boneyard.
     */
    socket.on("vgame:draw-tile", ({ gameId }: { gameId: string }) => {
      const claim = socketPlayerMap.get(socket.id);
      if (!claim || claim.gameId !== gameId) {
        socket.emit("vgame:error", { message: "You are not a player in this game" });
        return;
      }

      const vg = virtualGameState.get(gameId);
      if (!vg || vg.phase !== "playing") {
        socket.emit("vgame:error", { message: "No active virtual game" });
        return;
      }

      const { playerId } = claim;
      if (playerId !== vg.playerOrder[vg.currentPlayerIndex]) {
        socket.emit("vgame:error", { message: "It is not your turn" });
        return;
      }

      if (vg.drawnThisTurn) {
        socket.emit("vgame:error", { message: "You have already drawn this turn" });
        return;
      }

      // If a double is pending and the player already holds a tile that can
      // satisfy it, they must play it — drawing is not allowed regardless of
      // whether the boneyard has tiles or not.
      if (vg.pendingDouble) {
        const canSatisfy = hasAnyPlayableMove(
          vg.hands[playerId],
          playerId,
          [...vg.publicTrains],
          vg.trains,
          vg.mexicanTrain,
          vg.engine,
          vg.pendingDouble
        );
        if (canSatisfy) {
          socket.emit("vgame:error", {
            message: "You have a tile that can satisfy the chicken foot — play it",
          });
          return;
        }
      }

      if (vg.boneyard.length === 0) {
        // No satisfying tile and boneyard is empty — forced pass.
        vg.publicTrains.add(playerId);
        advanceTurn(vg);
        emitVGameState(gameId);
        return;
      }

      const drawn = vg.boneyard.pop()!;
      vg.hands[playerId].push(drawn);
      vg.drawnThisTurn = true;

      // Send private hand update to this player
      socket.emit("vgame:hand", vg.hands[playerId]);

      // Broadcast updated public state (boneyardCount + handSizes changed)
      io.to(`game:${gameId}`).emit("vgame:state", buildPublicState(vg));
    });

    /**
     * vgame:pass — pass turn after drawing when drawn tile can't be played.
     * Train becomes public (marked) if it wasn't already.
     */
    socket.on("vgame:pass", ({ gameId }: { gameId: string }) => {
      const claim = socketPlayerMap.get(socket.id);
      if (!claim || claim.gameId !== gameId) {
        socket.emit("vgame:error", { message: "You are not a player in this game" });
        return;
      }

      const vg = virtualGameState.get(gameId);
      if (!vg || vg.phase !== "playing") {
        socket.emit("vgame:error", { message: "No active virtual game" });
        return;
      }

      const { playerId } = claim;
      if (playerId !== vg.playerOrder[vg.currentPlayerIndex]) {
        socket.emit("vgame:error", { message: "It is not your turn" });
        return;
      }

      if (!vg.drawnThisTurn) {
        socket.emit("vgame:error", { message: "You must draw before passing" });
        return;
      }

      // If a chicken foot is pending and the player holds a satisfying tile,
      // they must play it — passing is not allowed.
      if (vg.pendingDouble) {
        const canSatisfy = hasAnyPlayableMove(
          vg.hands[playerId],
          playerId,
          [...vg.publicTrains],
          vg.trains,
          vg.mexicanTrain,
          vg.engine,
          vg.pendingDouble
        );
        if (canSatisfy) {
          socket.emit("vgame:error", {
            message: "You must play a tile to satisfy the chicken foot — you cannot pass",
          });
          return;
        }
      }

      // Player couldn't play (even after drawing) — their own train becomes public.
      vg.publicTrains.add(playerId);

      // If a double was pending and this player couldn't satisfy it, the double
      // remains open for the next player. Do not clear pendingDouble here.
      advanceTurn(vg);
      emitVGameState(gameId);
    });

    /**
     * vgame:reset — reset virtual game state for current game (host action).
     */
    socket.on("vgame:reset", ({ gameId }: { gameId: string }) => {
      virtualGameState.delete(gameId);
      io.to(`game:${gameId}`).emit("vgame:state", null);
      io.to(`game:${gameId}`).emit("vgame:hand", []);
    });

    // ── Disconnect ─────────────────────────────────────────────────────────

    socket.on("disconnect", () => {
      const claim = socketPlayerMap.get(socket.id);
      if (claim) {
        broadcastConnectedCount(claim.gameId);
        socketPlayerMap.delete(socket.id);
      }
      console.log(`[ws] client disconnected: ${socket.id}`);
    });
  });

  return io;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildPublicState(vg: VirtualGameServerState): VirtualGamePublicState {
  const handSizes: Record<string, number> = {};
  for (const [pid, hand] of Object.entries(vg.hands)) {
    handSizes[pid] = hand.length;
  }

  return {
    phase: vg.phase,
    engine: vg.engine,
    playerOrder: vg.playerOrder,
    currentPlayerIndex: vg.currentPlayerIndex,
    boneyardCount: vg.boneyard.length,
    handSizes,
    trains: vg.trains,
    mexicanTrain: vg.mexicanTrain,
    publicTrains: [...vg.publicTrains],
    drawnThisTurn: vg.drawnThisTurn,
    pendingDouble: vg.pendingDouble,
    roundScores: vg.roundScores,
  };
}

/**
 * Broadcast public state to the room and send private hands to each claimed socket.
 */
function emitVGameState(gameId: string) {
  const vg = virtualGameState.get(gameId);
  if (!vg || !io) return;

  const publicState = buildPublicState(vg);
  io.to(`game:${gameId}`).emit("vgame:state", publicState);

  // Send private hands
  for (const [socketId, claim] of socketPlayerMap) {
    if (claim.gameId === gameId) {
      io.to(socketId).emit("vgame:hand", vg.hands[claim.playerId] ?? []);
    }
  }
}

function advanceTurn(vg: VirtualGameServerState) {
  vg.currentPlayerIndex = (vg.currentPlayerIndex + 1) % vg.playerOrder.length;
  vg.drawnThisTurn = false;
}

async function endRound(gameId: string, vg: VirtualGameServerState) {
  // Calculate pip counts from remaining hands
  const roundScores: Record<string, number> = {};
  for (const pid of vg.playerOrder) {
    roundScores[pid] = countPips(vg.hands[pid] ?? []);
  }

  vg.phase = "round_over";
  vg.roundScores = roundScores;

  // Broadcast round-over state first
  emitVGameState(gameId);

  // Save scores to DB
  try {
    const game = await prisma.game.findUnique({
      where: { id: gameId },
      include: {
        players: { orderBy: { position: "asc" }, include: { scores: true } },
        rounds: { orderBy: { number: "asc" }, include: { scores: true } },
      },
    });

    if (!game || game.status !== "active") return;

    const currentRound = game.rounds.find((r) => r.completedAt === null);
    if (!currentRound) return;

    const scoreLimit = game.scoreLimit;
    let gameOver = false;

    if (scoreLimit !== null) {
      for (const player of game.players) {
        const existing = player.scores.reduce((s, sc) => s + sc.pips, 0);
        const thisRound = roundScores[player.id] ?? 0;
        if (existing + thisRound >= scoreLimit) {
          gameOver = true;
          break;
        }
      }
    }

    const totalRounds = getTotalRounds(game.startingDouble);
    const completedCount = game.rounds.filter((r) => r.completedAt !== null).length;
    if (completedCount + 1 >= totalRounds) gameOver = true;

    const nextRoundNumber = currentRound.number + 1;
    const nextEngine = getEngineForRound(game.startingDouble, nextRoundNumber);

    await prisma.$transaction(async (tx) => {
      for (const player of game.players) {
        const pips = roundScores[player.id] ?? 0;
        await tx.score.upsert({
          where: { playerId_roundId: { playerId: player.id, roundId: currentRound.id } },
          update: { pips },
          create: { pips, playerId: player.id, roundId: currentRound.id },
        });
      }

      await tx.round.update({
        where: { id: currentRound.id },
        data: { completedAt: new Date() },
      });

      if (!gameOver) {
        await tx.round.create({
          data: { number: nextRoundNumber, engine: nextEngine, gameId },
        });
      } else {
        await tx.game.update({
          where: { id: gameId },
          data: { status: "completed" },
        });
      }
    });

    const updated = await prisma.game.findUnique({
      where: { id: gameId },
      include: {
        players: { orderBy: { position: "asc" }, include: { scores: true } },
        rounds: { orderBy: { number: "asc" }, include: { scores: true } },
      },
    });

    if (updated) {
      const formatted = {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
        rules: typeof updated.rules === "string" ? JSON.parse(updated.rules) : updated.rules,
        rounds: updated.rounds.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
          completedAt: r.completedAt?.toISOString() ?? null,
        })),
      };
      broadcastGameUpdate(gameId, "game:updated", formatted);
    }
  } catch (err) {
    console.error("[ws] endRound DB error:", err);
  }
}

function broadcastConnectedCount(gameId: string) {
  if (!io) return;
  const room = io.sockets.adapter.rooms.get(`game:${gameId}`);
  const count = room?.size ?? 0;
  io.to(`game:${gameId}`).emit("players:count", count);
}

// ─── Exports ──────────────────────────────────────────────────────────────────

export function getIO(): Server {
  if (!io) throw new Error("Socket.io server not initialized");
  return io;
}

export function broadcastGameUpdate(gameId: string, event: string, data: unknown) {
  if (!io) return;
  io.to(`game:${gameId}`).emit(event, data);
}
