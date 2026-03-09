// ─── Types ────────────────────────────────────────────────────────────────────

/** A domino tile in canonical form (h >= l). */
export interface Tile {
  h: number; // higher pip
  l: number; // lower pip
}

/** A tile that has been placed on a train. exposedEnd is the pip facing outward. */
export interface PlacedTile {
  h: number;
  l: number;
  exposedEnd: number;
}

// ─── Tile Set ─────────────────────────────────────────────────────────────────

/**
 * Create a full double-N tile set.
 * For double-12: 91 tiles (0-0 through 12-12).
 */
export function createTileSet(maxPip: number): Tile[] {
  const tiles: Tile[] = [];
  for (let h = 0; h <= maxPip; h++) {
    for (let l = 0; l <= h; l++) {
      tiles.push({ h, l });
    }
  }
  return tiles;
}

/**
 * Fisher-Yates shuffle (returns a new array).
 */
export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * How many tiles each player receives based on player count.
 * Based on standard Mexican Train dealing rules for double-12.
 */
export function tilesPerPlayer(playerCount: number): number {
  const table: Record<number, number> = {
    2: 15,
    3: 13,
    4: 10,
    5: 10,
    6: 9,
    7: 7,
    8: 6,
  };
  return table[playerCount] ?? 6;
}

/**
 * Deal tiles to players. The engine tile is removed first (pre-placed in center).
 * Returns per-player hands and the remaining boneyard.
 */
export function dealTiles(
  playerIds: string[],
  engine: number
): { hands: Record<string, Tile[]>; boneyard: Tile[] } {
  const allTiles = createTileSet(12); // always double-12 set
  // Remove engine tile
  const engineIdx = allTiles.findIndex((t) => t.h === engine && t.l === engine);
  if (engineIdx !== -1) allTiles.splice(engineIdx, 1);

  const shuffled = shuffle(allTiles);
  const count = tilesPerPlayer(playerIds.length);

  const hands: Record<string, Tile[]> = {};
  let offset = 0;
  for (const pid of playerIds) {
    hands[pid] = shuffled.slice(offset, offset + count);
    offset += count;
  }

  const boneyard = shuffled.slice(offset);
  return { hands, boneyard };
}

// ─── Train Helpers ────────────────────────────────────────────────────────────

/**
 * Get the open (exposed) end pip of a train.
 * An empty train's open end is the engine pip.
 */
export function getOpenEnd(train: PlacedTile[], enginePip: number): number {
  if (train.length === 0) return enginePip;
  return train[train.length - 1].exposedEnd;
}

/**
 * Returns true if the tile is a double (both ends are equal).
 */
export function isDouble(tile: Tile): boolean {
  return tile.h === tile.l;
}

/**
 * Check if a tile can be placed on a train with the given open end.
 */
export function canPlace(tile: Tile, openEnd: number): boolean {
  return tile.h === openEnd || tile.l === openEnd;
}

/**
 * Orient a tile for placement on a train with the given open end.
 * The connector end matches openEnd; the exposedEnd is the other pip.
 */
export function orientTile(tile: Tile, openEnd: number): PlacedTile {
  if (tile.h === openEnd) {
    return { h: tile.h, l: tile.l, exposedEnd: tile.l };
  }
  // tile.l === openEnd
  return { h: tile.h, l: tile.l, exposedEnd: tile.h };
}

/**
 * Count total pips remaining in a hand.
 */
export function countPips(hand: Tile[]): number {
  return hand.reduce((sum, t) => sum + t.h + t.l, 0);
}

/**
 * Get train IDs a player can legally play a tile on.
 *
 * If pendingDouble is provided, the only valid destination is that train and
 * the tile must match doublePip — all 3 chicken-foot legs connect to the same
 * pip as the original double, not to the previous leg's exposed end.
 */
export function getValidTrains(
  tile: Tile,
  playerId: string,
  publicTrains: string[],
  trains: Record<string, PlacedTile[]>,
  mexicanTrain: PlacedTile[],
  enginePip: number,
  pendingDouble?: { trainId: string; doublePip: number } | null
): string[] {
  // While a chicken foot is pending, the only legal play is to satisfy it.
  // All satisfaction tiles connect to the double's pip, not the prior tile's end.
  if (pendingDouble) {
    return canPlace(tile, pendingDouble.doublePip) ? [pendingDouble.trainId] : [];
  }

  const ownTrain = trains[playerId] ?? [];
  const ownOpen = getOpenEnd(ownTrain, enginePip);

  // A player must play on their own train first (establish it) before they
  // can access the Mexican Train or any other public train.
  if (ownTrain.length === 0) {
    return canPlace(tile, ownOpen) ? [playerId] : [];
  }

  const valid: string[] = [];

  // Own train — always accessible once established
  if (canPlace(tile, ownOpen)) {
    valid.push(playerId);
  }

  // Mexican Train — accessible only after own train is established
  const mexicanOpen = getOpenEnd(mexicanTrain, enginePip);
  if (canPlace(tile, mexicanOpen)) {
    valid.push("mexican");
  }

  // Other players' public trains — accessible only after own train is established
  for (const pid of publicTrains) {
    if (pid === playerId) continue; // own train already covered
    const open = getOpenEnd(trains[pid] ?? [], enginePip);
    if (canPlace(tile, open)) {
      valid.push(pid);
    }
  }

  return valid;
}

/**
 * Check if a player has any playable tile given current board state.
 * Respects the pending chicken-foot constraint.
 */
export function hasAnyPlayableMove(
  hand: Tile[],
  playerId: string,
  publicTrains: string[],
  trains: Record<string, PlacedTile[]>,
  mexicanTrain: PlacedTile[],
  enginePip: number,
  pendingDouble?: { trainId: string; doublePip: number } | null
): boolean {
  return hand.some(
    (tile) =>
      getValidTrains(
        tile,
        playerId,
        publicTrains,
        trains,
        mexicanTrain,
        enginePip,
        pendingDouble
      ).length > 0
  );
}
