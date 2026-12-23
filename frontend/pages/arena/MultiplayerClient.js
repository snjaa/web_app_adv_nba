export function connect(room, receive, status) {
  let socket,
    timer,
    pulse,
    closed = false,
    tries = 0,
    last,
    seq = 0;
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
      if (m.type !== 'pong') receive(m);
    };
    socket.onclose = (e) => {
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
    close() {
      closed = true;
      clearInterval(pulse);
      clearTimeout(timer);
      socket.onmessage = null;
      socket.close();
    },
  };
}
