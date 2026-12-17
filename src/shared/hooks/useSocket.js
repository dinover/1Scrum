import { useMemo, useEffect } from 'react';
import { io } from 'socket.io-client';

// En producción el backend vive en la VM de Oracle (ver deploy/vm/README.md).
// VITE_SOCKET_URL lo pisa si hace falta (por ejemplo, en Vercel o en .env local).
const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.PROD ? 'https://1scrum-api.leinonair.com' : 'http://localhost:3001');

export function useSocket(namespace) {
  const socket = useMemo(
    () => io(`${SOCKET_URL}${namespace}`, { autoConnect: true }),
    [namespace]
  );

  useEffect(() => {
    // StrictMode (dev) monta, desmonta y vuelve a montar: sin esto el socket queda desconectado
    if (!socket.connected) socket.connect();
    return () => {
      socket.disconnect();
    };
  }, [socket]);

  return socket;
}
