import { z } from 'zod';
import { isRealDate } from './services/dates.js';

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Trimmed text without control characters, with length limits. React escapes output; this keeps stored text clean. */
export const str = (max, min = 0) => z.string().transform((s) => s.replace(CONTROL, '')).pipe(z.string().trim().min(min).max(max));
export const ymd = z.string().refine((s) => isRealDate(s) && !s.startsWith('0000'), 'Use a real date as YYYY-MM-DD');
export const idOf = (v) => z.coerce.number().int().positive().safe().parse(v);
export const imageId = z.string().regex(/^[0-9a-f]{24}$/);
