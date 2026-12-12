import { useCallback, useEffect, useRef, useState } from "react";
import {
  SICMIK_WS_PATH,
  type SicmikClientMessage,
  type SicmikServerMessage,
} from "@shared/sicmik";

export type SocketStatus = "connecting" | "open" | "reconnecting";

type Send = (msg: SicmikClientMessage) => boolean;

interface Handlers {
  onOpen: (send: Send) => void;
  onMessage: (msg: SicmikServerMessage) => void;
}

const RETRY_BASE_MS = 400;
const RETRY_MAX_MS = 8_000;
const PING_MS = 20_000;

/** One socket for the component's lifetime; reconnects forever with backoff. */
export function useSicmikSocket(handlers: Handlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const wsRef = useRef<WebSocket | null>(null);
  const [status, setStatus] = useState<SocketStatus>("connecting");

  const send = useCallback<Send>((msg) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(msg));
    return true;
  }, []);

  useEffect(() => {
    let disposed = false;
    let attempt = 0;
    let retryTimer: number | undefined;
    let pingTimer: number | undefined;

    const open = () => {
      if (disposed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}${SICMIK_WS_PATH}`);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setStatus("open");
        window.clearInterval(pingTimer);
        pingTimer = window.setInterval(() => send({ type: "ping" }), PING_MS);
        handlersRef.current.onOpen(send);
      };
      ws.onmessage = (event) => {
        let msg: SicmikServerMessage;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        handlersRef.current.onMessage(msg);
      };
      ws.onclose = () => {
        window.clearInterval(pingTimer);
        if (wsRef.current === ws) wsRef.current = null;
        if (disposed) return;
        setStatus("reconnecting");
        const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** attempt);
        attempt += 1;
        retryTimer = window.setTimeout(open, delay);
      };
      ws.onerror = () => ws.close();
    };

    open();
    return () => {
      disposed = true;
      window.clearTimeout(retryTimer);
      window.clearInterval(pingTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [send]);

  return { status, send };
}
