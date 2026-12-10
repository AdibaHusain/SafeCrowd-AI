// Every error leaves the API as {"detail": "<message>"}  (see docs/api-contract.md, section 3)
class AppError extends Error {
  constructor(status, detail) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

const notFound = (req, res) => res.status(404).json({ detail: `Not found: ${req.method} ${req.originalUrl}` });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err instanceof AppError) return res.status(err.status).json({ detail: err.detail });
  if (err && err.name === 'MulterError') return res.status(400).json({ detail: `Upload error: ${err.message}` });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ detail: 'Invalid JSON body.' });
  console.error(err);
  return res.status(500).json({ detail: 'Internal server error.' });
};

// Lets route handlers be async without try/catch.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { AppError, notFound, errorHandler, wrap };
