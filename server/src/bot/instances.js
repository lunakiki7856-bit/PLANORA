// Holds the running bot instances so other modules (broadcast, notifier) can use them without circular imports.
let publicBot = null;
export const setPublicBot = (b) => { publicBot = b; };
export const getPublicBot = () => publicBot;
let adminBot = null;
export const setAdminBot = (b) => { adminBot = b; };
export const getAdminBot = () => adminBot;
