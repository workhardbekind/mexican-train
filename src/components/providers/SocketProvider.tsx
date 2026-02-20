"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";

const SocketContext = createContext<Socket | null>(null);

export function useSocketInstance() {
  return useContext(SocketContext);
}

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    // Dynamically import to avoid SSR issues
    import("@/lib/socket-client").then(({ getSocket }) => {
      const s = getSocket();
      setSocket(s);
    });

    return () => {
      // Don't disconnect on unmount — the singleton persists for the session
    };
  }, []);

  return (
    <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>
  );
}
