/**
 * Where this code is running.
 *
 *  - The public website on Vercel (VERCEL is set): customers only. Admin pages are
 *    left out of the build, and an Admin sign-in is refused if one is ever attempted.
 *  - The Admin desktop app (SITHUMINA_DESKTOP=1): the Admin dashboard, run locally.
 *  - Local development (neither): everything, as before.
 */
export const isDesktopApp = () => process.env.SITHUMINA_DESKTOP === "1";

/** The Admin dashboard may run here. Never on the public website. */
export const adminAllowed = () => isDesktopApp() || !process.env.VERCEL;
