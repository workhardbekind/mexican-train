"use client";

import { create } from "zustand";
import type {
  Game,
  TrainStateMap,
  MexicanTrainState,
  PlayerTrainState,
} from "@/types";

interface GameStore {
  // ── Game state ──────────────────────────────────────────────
  game: Game | null;
  isLoading: boolean;
  error: string | null;

  // ── Connection state ────────────────────────────────────────
  isConnected: boolean;
  connectedCount: number;

  // ── Train state (ephemeral, socket-driven) ──────────────────
  trainStates: TrainStateMap;
  mexicanTrain: MexicanTrainState;

  // ── Actions ─────────────────────────────────────────────────
  setGame: (game: Game) => void;
  patchGame: (updates: Partial<Game>) => void;
  clearGame: () => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setConnected: (connected: boolean) => void;
  setConnectedCount: (count: number) => void;

  // Train actions
  setTrainState: (playerId: string, state: PlayerTrainState) => void;
  setMexicanTrain: (state: MexicanTrainState) => void;
  syncTrains: (trains: TrainStateMap, mexicanTrain: MexicanTrainState) => void;
  resetTrains: () => void;
}

export const useGameStore = create<GameStore>((set) => ({
  game: null,
  isLoading: false,
  error: null,
  isConnected: false,
  connectedCount: 0,
  trainStates: {},
  mexicanTrain: { isPublic: true, isMarked: false },

  setGame: (game) => set({ game, error: null }),

  patchGame: (updates) =>
    set((state) => ({
      game: state.game ? { ...state.game, ...updates } : null,
    })),

  clearGame: () => set({ game: null, trainStates: {}, mexicanTrain: { isPublic: true, isMarked: false } }),

  setLoading: (isLoading) => set({ isLoading }),

  setError: (error) => set({ error }),

  setConnected: (isConnected) => set({ isConnected }),

  setConnectedCount: (connectedCount) => set({ connectedCount }),

  setTrainState: (playerId, state) =>
    set((prev) => ({
      trainStates: { ...prev.trainStates, [playerId]: state },
    })),

  setMexicanTrain: (mexicanTrain) => set({ mexicanTrain }),

  syncTrains: (trains, mexicanTrain) => set({ trainStates: trains, mexicanTrain }),

  resetTrains: () =>
    set({
      trainStates: {},
      mexicanTrain: { isPublic: true, isMarked: false },
    }),
}));
