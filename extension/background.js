(() => {
  const BRIDGE_URL = 'ws://127.0.0.1:3020';
  const clients = new Map();
  let socket;
  let retryTimer;
  let latestMessage;
  let lastSentText = '';
  let retryDelay = 1000;

  function connect() {
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
    try {
      socket = new WebSocket(BRIDGE_URL);
      socket.addEventListener('open', () => {
        retryDelay = 1000;
        if (latestMessage) sendPayload(latestMessage, true);
      });
      socket.addEventListener('close', scheduleReconnect);
      socket.addEventListener('error', () => socket.close());
    } catch {
      scheduleReconnect();
    }
  }

  function scheduleReconnect() {
    socket = undefined;
    if (retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      retryDelay = Math.min(retryDelay * 1.7, 15000);
      connect();
    }, retryDelay);
  }

  function selectPresence() {
    const active = [...clients.values()]
      .filter((entry) => entry.payload && entry.payload.type !== 'idle')
      .sort((a, b) => b.updatedAt - a.updatedAt);
    if (active.length) return active[0].payload;
    const idle = [...clients.values()].filter((entry) => entry.payload).sort((a, b) => b.updatedAt - a.updatedAt);
    return idle.length ? idle[0].payload : { type: 'idle' };
  }

  function sendPayload(payload, force = false) {
    latestMessage = payload;
    const text = JSON.stringify(payload);
    if (!force && text === lastSentText) return;
    lastSentText = text;
    connect();
    if (socket?.readyState === WebSocket.OPEN) socket.send(text);
  }

  function publishSelected(force = false) {
    sendPayload(selectPresence(), force);
  }

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'chess-presence') return;
    clients.set(port, { payload: null, updatedAt: Date.now() });
    port.onMessage.addListener((message) => {
      if (message?.type !== 'state') return;
      clients.set(port, { payload: message.payload, updatedAt: Date.now() });
      publishSelected(true);
    });
    port.onDisconnect.addListener(() => {
      clients.delete(port);
      publishSelected(true);
    });
  });
})();
