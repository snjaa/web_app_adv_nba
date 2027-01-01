export function connect(room, receive, status) {
  let socket,
    timer,
    pulse,
    closed = false,
    tries = 0,
    last,
    seq = 0;
  const waiting = new Map();
  function disconnect() {
    for (const finish of waiting.values())
      finish(null, new Error('Connection lost. Please try again.'));
  }
  function open() {
    const url = new URL('/api/arena', location.origin);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    if (room) url.searchParams.set('room', room);
    socket = new WebSocket(url);
    socket.onopen = () => {
      tries = 0;
      last = Date.now();
      status('Connected');
      pulse = setInterval(() => {
        if (Date.now() - last > 40000) socket.close();
        else send('ping');
      }, 15000);
    };
    socket.onmessage = (e) => {
      last = Date.now();
      const m = JSON.parse(e.data);
      if (m.replyTo) {
        waiting.get(m.replyTo)?.(m, m.type === 'error' ? new Error(m.message) : null);
        return;
      }
      if (m.type !== 'pong') receive(m);
    };
    socket.onclose = (e) => {
      disconnect();
      clearInterval(pulse);
      if (closed) return;
      if (e.code === 4003) {
        status('Access denied');
        return;
      }
      status('Reconnecting…');
      timer = setTimeout(open, Math.min(10000, 500 * 2 ** tries++));
    };
  }
  function send(action, data = {}) {
    if (socket?.readyState !== 1) return false;
    socket.send(JSON.stringify({ ...data, action, seq: ++seq }));
    return true;
  }
  open();
  return {
    send,
    // Replies belong to one command on this socket. Aborted searches never update the view.
    request(action, data, signal) {
      return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(signal.reason);
        if (!send(action, { ...data, reply: true }))
          return reject(new Error('Waiting for connection.'));
        const id = seq;
        const abort = () => finish(null, signal.reason);
        const timer = setTimeout(
          () => finish(null, new Error('Request timed out. Please try again.')),
          10000
        );
        function finish(message, error) {
          clearTimeout(timer);
          signal?.removeEventListener('abort', abort);
          waiting.delete(id);
          if (error) reject(error);
          else resolve(message);
        }
        waiting.set(id, finish);
        signal?.addEventListener('abort', abort, { once: true });
      });
    },
    resync() {
      if (!closed) socket.close();
    },
    close() {
      disconnect();
      closed = true;
      clearInterval(pulse);
      clearTimeout(timer);
      socket.onmessage = null;
      socket.close();
    },
  };
}
