import { ZodError } from 'zod';
import { logError } from '../db.js';

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const notFound = (req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found.' } });

// eslint-disable-next-line no-unused-vars
export async function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: { code: 'VALIDATION', message: 'Some fields are invalid.', details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) } });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }
  // Malformed JSON, oversized bodies and similar client mistakes are reported as such instead of as server errors.
  if (Number.isInteger(err?.status) && err.status >= 400 && err.status < 500 && err.type) {
    const map = { 'entity.too.large': ['TOO_LARGE', 'That request is too large.'], 'entity.parse.failed': ['BAD_JSON', 'The request could not be read.'] };
    const [code, message] = map[err.type] || ['BAD_REQUEST', 'The request could not be processed.'];
    return res.status(err.status).json({ error: { code, message } });
  }
  console.error(err);
  await logError('api', err);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong on our side.' } });
}
