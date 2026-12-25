import { addDays, localNow } from './dates.js';

/** A scheduled letter arrives on its date, from the user's chosen summary hour (so it never arrives at 3am). */
export function isLetterDue({ deliverOn }, timezone, summaryHour, now = new Date()) {
  const local = localNow(timezone, now);
  return local.date > deliverOn || (local.date === deliverOn && local.hour >= summaryHour);
}

/** The earliest date a letter can be scheduled for: tomorrow, in the user's own time zone. */
export const earliestDelivery = (timezone, now = new Date()) => addDays(localNow(timezone, now).date, 1);
