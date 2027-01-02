import { check } from './store.js';
import { Hub } from './hub.js';
import { GameRoom } from './room.js';
// Same serialized dispatcher for Workers and the standalone development server.
export function channel(io, id) {
  const clients = new Set();
  const encoder = new TextEncoder();
  io.clients = () => [...clients];
  const actor = id ? new GameRoom(io, id) : new Hub(io);
  let tail = Promise.resolve();
  function serial(task) {
    const job = tail.then(task);
    tail = job.catch(() => {});
    return job;
  }
  const report = (client, e, replyTo) => {
    if (!e.public) console.error('Arena operation failed', e.message);
    client.send({
      type: 'error',
      replyTo,
      message: e.public ? e.message : 'Operation failed. Please try again.',
    });
  };
  return {
    run: (fn) => serial(() => fn(actor)),
    size: () => clients.size,
    attach(socket, uid, verify) {
      const c = {
        id: uid,
        send: (msg) => {
          if (socket.readyState === 1) socket.send(JSON.stringify(msg));
        },
        close: () => socket.close(4003, 'Not authorized'),
      };
      let seq = 0,
        last = Date.now(),
        count = 0,
        ended = false;
      let idle;
      function pulse() {
        clearTimeout(idle);
        idle = setTimeout(() => {
          if (!ended) socket.close(4008, 'Heartbeat expired');
        }, 65000);
        idle.unref?.();
      }
      pulse();
      serial(async () => {
        if (!(await verify())) return c.close();
        if (ended || socket.readyState !== 1) return;
        clients.add(c);
        try {
          await actor.connect(c);
        } catch (e) {
          report(c, e);
          c.close();
        }
      }).catch(() => c.close());
      return {
        message(raw) {
          if (ended || socket.readyState !== 1) return;
          if (typeof raw !== 'string' || raw.length > 4096 || encoder.encode(raw).length > 4096)
            return socket.close(4009, 'Invalid packet');
          pulse();
          if (Date.now() - last >= 5000) {
            count = 0;
            last = Date.now();
          }
          if (++count > 35) return socket.close(4029, 'Too many requests');
          let replyTo;
          serial(async () => {
            if (!clients.has(c) || ended || socket.readyState !== 1) return;
            let m;
            try {
              m = JSON.parse(raw);
            } catch {
              return c.close();
            }
            check(typeof m?.action === 'string' && Number.isSafeInteger(m.seq) && m.seq > seq);
            seq = m.seq;
            if (!id && m.reply === true) replyTo = m.seq;
            if (!(await verify())) return c.close();
            if (ended || socket.readyState !== 1) return;
            if (m.action === 'ping') {
              if (actor.authorized && !(await actor.authorized(c))) return c.close();
              return c.send({ type: 'pong' });
            }
            await actor.command(c, m);
            if (replyTo && !['search', 'history', 'replay'].includes(m.action))
              c.send({ type: 'ack', replyTo });
          }).catch((e) => report(c, e, replyTo));
        },
        end() {
          if (ended) return;
          ended = true;
          clearTimeout(idle);
          serial(async () => {
            if (clients.delete(c)) await actor.disconnect(c);
          }).catch((e) => console.error(e.message));
        },
      };
    },
  };
}
