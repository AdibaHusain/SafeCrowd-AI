const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const { notFound, errorHandler } = require('./middleware/errors');

function createApp({ io } = {}) {
  const app = express();
  app.set('io', io);
  app.set('trust proxy', 1);          // behind Render/Vercel proxies req.ip is the visitor, not the proxy

  app.use(cors({ origin: env.clientOrigins.includes('*') ? true : env.clientOrigins }));
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', require('./routes'));

  // The capture client (../capture-client) is served from the same origin at /capture,
  // so the webcam works on http://localhost and there is no CORS problem.
  const captureDir = path.join(__dirname, '..', '..', 'capture-client');
  if (fs.existsSync(path.join(captureDir, 'index.html'))) app.use('/capture', express.static(captureDir));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
