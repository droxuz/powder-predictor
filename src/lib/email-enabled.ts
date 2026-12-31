/**
 * Off until NEXT_PUBLIC_EMAIL_ENABLED is "true". While off, sign-up logs the member straight in, no address
 * is confirmed, and there is no password reset. The forms read it too, so it is fixed at build time.
 */
export const EMAIL_ENABLED = process.env.NEXT_PUBLIC_EMAIL_ENABLED === "true";
