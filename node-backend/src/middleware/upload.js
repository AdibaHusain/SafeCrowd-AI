const multer = require('multer');
const env = require('../config/env');

// Files stay in memory (they are forwarded to the ML service and never written to disk).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 2 },
});

module.exports = upload;
