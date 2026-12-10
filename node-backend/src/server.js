const http = require('http');
const env = require('./config/env');
const { connectDb } = require('./config/db');
const { createApp } = require('./app');
const { initSockets } = require('./sockets');

async function main() {
  await connectDb();
  console.log('MongoDB connected');

  // Order matters: the Express app must be the request handler BEFORE Socket.IO attaches,
  // otherwise Express also answers /socket.io/ requests with a 404.
  const app = createApp();
  const server = http.createServer(app);
  const io = initSockets(server);
  app.set('io', io);

  server.listen(env.port, () => {
    console.log(`SafeCrowd backend on http://localhost:${env.port}`);
    console.log(`  ML service : ${env.mlServiceUrl}`);
    console.log(`  Capture UI : http://localhost:${env.port}/capture/`);
  });
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});