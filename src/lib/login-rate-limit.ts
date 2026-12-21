type AttemptRecord = {
  count: number;
  firstAttemptAt: number;
  lockedUntil: number | null;
};

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

const globalForRateLimit = globalThis as unknown as {
  loginAttempts: Map<string, AttemptRecord> | undefined;
};

const attempts =
  globalForRateLimit.loginAttempts ??
  (() => {
    const map = new Map<string, AttemptRecord>();
    globalForRateLimit.loginAttempts = map;
    return map;
  })();

export function isLoginRateLimited(email: string): boolean {
  const key = email.toLowerCase().trim();
  const record = attempts.get(key);
  if (!record) return false;

  const now = Date.now();
  if (record.lockedUntil && record.lockedUntil > now) {
    return true;
  }

  if (record.lockedUntil && record.lockedUntil <= now) {
    attempts.delete(key);
    return false;
  }

  if (now - record.firstAttemptAt > WINDOW_MS) {
    attempts.delete(key);
    return false;
  }

  return false;
}

export function recordFailedLogin(email: string): void {
  const key = email.toLowerCase().trim();
  const now = Date.now();
  const existing = attempts.get(key);

  if (!existing || now - existing.firstAttemptAt > WINDOW_MS) {
    attempts.set(key, {
      count: 1,
      firstAttemptAt: now,
      lockedUntil: null,
    });
    return;
  }

  const nextCount = existing.count + 1;
  attempts.set(key, {
    count: nextCount,
    firstAttemptAt: existing.firstAttemptAt,
    lockedUntil: nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : null,
  });
}

export function clearFailedLogins(email: string): void {
  attempts.delete(email.toLowerCase().trim());
}
