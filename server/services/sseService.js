// Simple in-memory SSE subscription manager for live bidding updates
const lotSubscribers = new Map();

export function subscribeLot(lotId, res) {
  const key = String(lotId);
  if (!lotSubscribers.has(key)) {
    lotSubscribers.set(key, new Set());
  }
  lotSubscribers.get(key).add(res);

  return () => {
    const set = lotSubscribers.get(key);
    if (set) {
      set.delete(res);
      if (set.size === 0) {
        lotSubscribers.delete(key);
      }
    }
  };
}

export function broadcastLotEvent(lotId, eventType, payload) {
  const key = String(lotId);
  const set = lotSubscribers.get(key);
  if (!set || set.size === 0) return;

  const message = `event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) {
    try {
      res.write(message);
    } catch {
      set.delete(res);
    }
  }
}
