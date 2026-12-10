const { Server } = require('socket.io');
const env = require('../config/env');
const { verifyToken } = require('../middleware/auth');

/** Socket.IO: clients must send the same JWT:  io(url, { auth: { token } })  */
function initSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.clientOrigins.includes('*') ? '*' : env.clientOrigins },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next(new Error('unauthorized'));
      socket.data.user = verifyToken(token);
      return next();
    } catch (e) {
      return next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`socket connected: ${socket.data.user.name}`);
  });
  return io;
}

module.exports = { initSockets };
