import { verifyInitData } from '../services/telegramAuth.js';
import { config } from '../config.js';
import { query } from '../db.js';
import { HttpError } from './error.js';
import { upsertUser } from '../services/userUpsert.js';

export async function requireAuth(req, res, next) {
  try {
    let tgUser = null;
    const header = req.get('authorization') || '';
    if (header.startsWith('tma ')) tgUser = verifyInitData(header.slice(4), config.botToken);
    if (!tgUser && config.devAuthBypass && !header) {
      tgUser = { id: 999000111, first_name: 'Dev', last_name: 'User', username: 'dev_user' };
    }
    if (!tgUser) throw new HttpError(401, 'UNAUTHORIZED', 'Please open PLANORA from Telegram.');

    req.user = await upsertUser(query, tgUser);
    if (!req.user) throw new HttpError(401, 'UNAUTHORIZED', 'Please open PLANORA from Telegram.');
    next();
  } catch (e) {
    next(e);
  }
}

export function requireAdmin(req, res, next) {
  if (!config.adminIds.includes(String(req.user?.telegram_id))) {
    return next(new HttpError(403, 'FORBIDDEN', 'Not allowed.'));
  }
  next();
}
