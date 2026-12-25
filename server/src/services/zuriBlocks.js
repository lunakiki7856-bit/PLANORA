import { z } from 'zod';
import { ymd } from '../validate.js';
import { parseJson } from './zuriCore.js';
import { looksSecret } from './zuriMemory.js';

// What ZURI may suggest. Nothing here is saved: the app turns these into buttons and the user decides.
const proposalSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).optional().default(''),
  category: z.enum(['education', 'career', 'finance', 'personal', 'health']).catch('personal'),
  priority: z.enum(['low', 'medium', 'high']).catch('medium'),
  deadline: ymd.optional().catch(undefined), // an impossible date is dropped instead of discarding the whole suggestion
  tasks: z.array(z.object({ title: z.string().trim().min(1).max(200) }).catch(null)).default([]),
});
const memorySchema = z.object({ content: z.string().trim().min(2).max(300), sensitive: z.boolean().catch(false) });

/** Raw JSON text from a planora-proposal block -> a safe proposal object, or null. At most 12 valid tasks are kept. */
export function parseProposal(rawJson) {
  const r = proposalSchema.safeParse(parseJson(rawJson));
  if (!r.success) return null;
  return { ...r.data, tasks: r.data.tasks.filter(Boolean).slice(0, 12) };
}

/** Raw JSON text from a planora-memory block -> { content, sensitive } or null. Secrets are never offered. */
export function parseMemoryProposal(rawJson) {
  const r = memorySchema.safeParse(parseJson(rawJson));
  return r.success && !looksSecret(r.data.content) ? r.data : null;
}
