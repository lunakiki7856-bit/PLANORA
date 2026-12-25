/** Default categories are stored by key (so they translate); custom ones are stored as the user typed them. */
export const catLabel = (prefix, key, t) => { const k = `${prefix}.${key}`; const v = t(k); return v === k ? key : v; };
