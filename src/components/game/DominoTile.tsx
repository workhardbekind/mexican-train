"use client";

import { cn } from "@/lib/utils";

interface DominoTileProps {
  h: number;
  l: number;
  /** Tile is selected in the player's hand */
  selected?: boolean;
  /** This train is a valid play target (highlights train endpoint) */
  valid?: boolean;
  /** Face-down (hide pips — for showing hand counts) */
  faceDown?: boolean;
  /** Compact size for displaying on trains; default is larger hand size */
  size?: "sm" | "md";
  onClick?: () => void;
  className?: string;
}

export function DominoTile({
  h,
  l,
  selected = false,
  valid = false,
  faceDown = false,
  size = "md",
  onClick,
  className,
}: DominoTileProps) {
  const isSmall = size === "sm";

  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className={cn(
        "inline-flex items-center rounded border select-none transition-all shrink-0",
        isSmall ? "h-8 text-xs" : "h-12 text-sm",
        faceDown
          ? "bg-zinc-800 border-zinc-700"
          : selected
          ? "bg-zinc-900 border-zinc-900 text-white ring-2 ring-blue-400 ring-offset-1"
          : valid
          ? "bg-green-50 border-green-400"
          : onClick
          ? "bg-white border-zinc-300 hover:border-zinc-500 hover:bg-zinc-50 cursor-pointer"
          : "bg-white border-zinc-200 cursor-default",
        className
      )}
    >
      {faceDown ? (
        <div className={cn("flex items-center justify-center", isSmall ? "w-8" : "w-12")}>
          <div className="w-1 h-1 rounded-full bg-zinc-600" />
        </div>
      ) : (
        <>
          <PipHalf pips={h} size={size} />
          <div
            className={cn(
              "self-stretch border-l",
              selected ? "border-zinc-700" : "border-zinc-300"
            )}
          />
          <PipHalf pips={l} size={size} />
        </>
      )}
    </button>
  );
}

function PipHalf({ pips, size }: { pips: number; size: "sm" | "md" }) {
  const isSmall = size === "sm";
  return (
    <div
      className={cn(
        "flex items-center justify-center font-semibold tabular-nums",
        isSmall ? "w-6" : "w-9"
      )}
    >
      {pips}
    </div>
  );
}

/** A small indicator showing a tile's exposed end (for train display) */
export function ExposedEnd({ pip }: { pip: number }) {
  return (
    <div className="inline-flex items-center justify-center w-7 h-7 rounded border-2 border-dashed border-zinc-400 text-xs font-semibold text-zinc-500 bg-zinc-50">
      {pip}
    </div>
  );
}
