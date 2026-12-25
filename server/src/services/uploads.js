import crypto from 'node:crypto';
import { config } from '../config.js';
import { query } from '../db.js';
import { HttpError } from '../middleware/error.js';
import { sniffImage } from './imageSniff.js';
import { limitsFor } from './premiumCore.js';

export async function saveImage(user, buffer) {
  const mime = sniffImage(buffer);
  if (!mime) throw new HttpError(415, 'BAD_IMAGE', 'Only JPEG, PNG or WebP images are accepted.');
  if (buffer.length > config.uploads.maxBytes) throw new HttpError(413, 'IMAGE_TOO_LARGE', 'Image is too large.');
  const { rows: [use] } = await query('SELECT COUNT(*)::int AS n, COALESCE(SUM(size),0)::bigint AS bytes FROM uploads WHERE user_id=$1', [user.id]);
  if (use.n >= limitsFor(user).images || use.bytes + buffer.length > config.uploads.maxTotalBytes) {
    throw new HttpError(403, 'LIMIT_IMAGES', 'Image limit reached.');
  }
  const id = crypto.randomBytes(12).toString('hex');
  await query('INSERT INTO uploads (id, user_id, mime, size, data) VALUES ($1,$2,$3,$4,$5)', [id, user.id, mime, buffer.length, buffer]);
  return id;
}

export async function getOwnedImage(userId, id) {
  const { rows } = await query('SELECT mime, data FROM uploads WHERE id=$1 AND user_id=$2', [id, userId]);
  return rows[0] || null;
}

/** Throws unless the image exists and belongs to this user. Call before attaching an image id to anything. */
export async function assertOwnsImage(userId, id) {
  if (!id) return;
  const { rowCount } = await query('SELECT 1 FROM uploads WHERE id=$1 AND user_id=$2', [id, userId]);
  if (!rowCount) throw new HttpError(404, 'NOT_FOUND', 'Image not found.');
}

export const deleteImages = (userId, ids) => {
  const list = ids.filter(Boolean);
  return list.length ? query('DELETE FROM uploads WHERE user_id=$1 AND id = ANY($2::text[])', [userId, list]) : null;
};

/** Removes images that were uploaded but never attached to a memory or dream (abandoned forms). */
export const cleanOrphanUploads = () => query(
  `DELETE FROM uploads u WHERE u.created_at < now() - interval '1 day'
     AND NOT EXISTS (SELECT 1 FROM memories m WHERE m.photo_id = u.id)
     AND NOT EXISTS (SELECT 1 FROM dreams d WHERE d.image_id = u.id)`);
