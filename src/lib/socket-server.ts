import { Server } from "socket.io";
import type { Server as HTTPServer } from "http";
import type { TrainStateMap, MexicanTrainState } from "@/types";

// In-memory train state per game (ephemeral — resets on server restart)
// For a more robust solution, persist train state to DB
const gameTrainState = new Map<string, TrainStateMap>();
const mexicanTrainState = new Map<string, MexicanTrainState>();

let io: Server;

export function initSocketServer(httpServer: HTTPServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
    // Allow larger payloads for full game sync
    maxHttpBufferSize: 1e6,
  });

  io.on("connection", (socket) => {
    console.log(`[ws] client connected: ${socket.id}`);

    // Join a game room to receive game-specific events
    socket.on("join:game", (gameId: string) => {
      socket.join(`game:${gameId}`);
      console.log(`[ws] ${socket.id} joined game ${gameId}`);

      // Send current train state for this game
      const trains = gameTrainState.get(gameId) ?? {};
      const mexicanTrain = mexicanTrainState.get(gameId) ?? {
        isPublic: true,
        isMarked: false,
      };
      socket.emit("trains:sync", { trains, mexicanTrain });
    });

    socket.on("leave:game", (gameId: string) => {
      socket.leave(`game:${gameId}`);
    });

    // Train state updates (client-driven, broadcast to room)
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

        // Broadcast to all clients in the game room (including sender)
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

    // Reset train state for a new round
    socket.on("trains:reset", (gameId: string) => {
      gameTrainState.delete(gameId);
      mexicanTrainState.delete(gameId);
      io.to(`game:${gameId}`).emit("trains:sync", {
        trains: {},
        mexicanTrain: { isPublic: true, isMarked: false },
      });
    });

    socket.on("disconnect", () => {
      console.log(`[ws] client disconnected: ${socket.id}`);
    });
  });

  return io;
}

export function getIO(): Server {
  if (!io) throw new Error("Socket.io server not initialized");
  return io;
}

// Broadcast a game update to all clients in that game's room
export function broadcastGameUpdate(gameId: string, event: string, data: unknown) {
  if (!io) return;
  io.to(`game:${gameId}`).emit(event, data);
}
