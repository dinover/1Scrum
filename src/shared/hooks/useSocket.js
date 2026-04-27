import { useMemo } from 'react';
import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001';

/**
 * Returns a stable socket instance for a given namespace.
 * Each mini-app connects to its own namespace: /retro, /plan, etc.
 *
 * @param {string} namespace  e.g. '/retro' | '/plan'
 */
export function useSocket(namespace) {
  const socket = useMemo(
    () => io(`${SOCKET_URL}${namespace}`, { autoConnect: true }),
    [namespace]
  );
  return socket;
}
