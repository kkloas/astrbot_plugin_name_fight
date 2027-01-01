// Daily rewards reset at Beijing midnight regardless of the client or server TZ.
export const beijingDay = (now = Date.now()) => new Date(now + 8 * 3600_000).toISOString().slice(0, 10);
