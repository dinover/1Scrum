import { useMemo, useEffect } from 'react';
import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001';

export function useSocket(namespace) {
  const socket = useMemo(
    () => io(`${SOCKET_URL}${namespace}`, { autoConnect: true }),
    [namespace]
  );

  useEffect(() => {
    return () => {
      socket.disconnect();
    };
  }, [socket]);

  return socket;
}
