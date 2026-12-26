// Pure game rules (no database access), so they are easy to test.
export const XP_PER_TASK = 10;
export const XP_PER_PLAN = 50;
export const XP_PER_FOCUS = 5;
// Only a finished focus session of at least 10 minutes earns a star (short test runs do not).
export const STAR_FOCUS_SECONDS = 600;
// Sky colours that open with a level. The original colours stay free.
export const THEME_LEVELS = { rose: 2, emerald: 4 };

export const levelInfo = (xp) => {
  const level = Math.floor(Math.sqrt(xp / 100)) + 1;
  const floor = 100 * (level - 1) ** 2;
  const next = 100 * level ** 2;
  return { level, xp, floor, next, progress: (xp - floor) / (next - floor) };
};

// Titles and descriptions live in the frontend translations (ach.<code>, unlock.<code>).
export const ACHIEVEMENTS = [
  { code: 'first_step', test: (s) => s.tasksDone >= 1 },
  { code: 'ten_tasks', test: (s) => s.tasksDone >= 10 },
  { code: 'fifty_tasks', test: (s) => s.tasksDone >= 50 },
  { code: 'first_plan', test: (s) => s.plansCompleted >= 1 },
  { code: 'three_plans', test: (s) => s.plansCompleted >= 3 },
  { code: 'planner', test: (s) => s.plansTotal >= 5 },
  { code: 'streak_3', test: (s) => s.streak >= 3 },
  { code: 'streak_7', test: (s) => s.streak >= 7 },
  { code: 'focus_1', test: (s) => s.focusDone >= 1 },
  { code: 'focus_10', test: (s) => s.focusDone >= 10 },
  { code: 'dream_achieved', test: (s) => s.dreamsAchieved >= 1 },
  { code: 'goal_reached', test: (s) => s.goalsReached >= 1 },
  { code: 'letter_arrived', test: (s) => s.lettersDelivered >= 1 },
];

export const UNLOCKS = [
  { code: 'stardust', level: 1 },
  { code: 'constellation', level: 2 },
  { code: 'nebula', level: 3 },
  { code: 'ringed', level: 4 },
  { code: 'aurora', level: 5 },
  { code: 'moon', level: 7 },
  { code: 'comet', level: 10 },
  { code: 'galaxy', level: 15 },
];
