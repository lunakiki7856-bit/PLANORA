// Sign-in for the admin Mini App. It is opened from the ADMIN bot, so Telegram signs the data with the admin bot's token.
// Every request is verified; nothing is stored in the browser and the login expires after a few hours.
import { verifyInitData } from '../services/telegramAuth.js';
import { HttpError } from './error.js';

export const ADMIN_SESSION_SECONDS = 4 * 3600;

export function adminAuth({ botToken, ownerIds, viewerIds = [] }) {
  return (req, res, next) => {
    const header = req.get('authorization') || '';
    const user = header.startsWith('tma ') ? verifyInitData(header.slice(4), botToken, ADMIN_SESSION_SECONDS) : null;
    if (!user) return next(new HttpError(401, 'UNAUTHORIZED', 'Open this dashboard from the admin bot. If it was open for a long time, close it and open it again.'));
    const id = String(user.id);
    const role = ownerIds.includes(id) ? 'owner' : viewerIds.includes(id) ? 'viewer' : null;
    if (!role) return next(new HttpError(403, 'FORBIDDEN', 'This account is not an administrator.'));
    req.admin = { id: user.id, firstName: user.first_name || '', role };
    // Viewers may look but never change anything.
    if (role !== 'owner' && req.method !== 'GET') return next(new HttpError(403, 'FORBIDDEN', 'Your role can only view.'));
    return next();
  };
}
