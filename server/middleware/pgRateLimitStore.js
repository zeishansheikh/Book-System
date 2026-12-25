export class PgRateLimitStore {
  constructor(pgPool, { prefix = 'rl:', windowMs = 10 * 60 * 1000 } = {}) {
    this.pgPool = pgPool;
    this.prefix = prefix;
    this.windowMs = windowMs;
    this.localKeys = false;
  }

  init(options) {
    if (options?.windowMs) {
      this.windowMs = options.windowMs;
    }
  }

  _key(key) {
    return `${this.prefix}${key}`;
  }

  async increment(key) {
    const dbKey = this._key(key);
    const now = new Date();
    const nextReset = new Date(now.getTime() + this.windowMs);

    const { rows } = await this.pgPool.query(
      `INSERT INTO "rate_limits" ("key", "hits", "resetAt")
       VALUES ($1, 1, $2)
       ON CONFLICT ("key") DO UPDATE SET
         "hits" = CASE
           WHEN "rate_limits"."resetAt" <= $3 THEN 1
           ELSE "rate_limits"."hits" + 1
         END,
         "resetAt" = CASE
           WHEN "rate_limits"."resetAt" <= $3 THEN $2
           ELSE "rate_limits"."resetAt"
         END
       RETURNING "hits", "resetAt"`,
      [dbKey, nextReset, now]
    );

    return {
      totalHits: Number(rows[0].hits),
      resetTime: new Date(rows[0].resetAt),
    };
  }

  async decrement(key) {
    await this.pgPool.query(
      `UPDATE "rate_limits"
       SET "hits" = GREATEST(0, "hits" - 1)
       WHERE "key" = $1`,
      [this._key(key)]
    );
  }

  async resetKey(key) {
    await this.pgPool.query('DELETE FROM "rate_limits" WHERE "key" = $1', [this._key(key)]);
  }

  async cleanupExpired() {
    await this.pgPool.query('DELETE FROM "rate_limits" WHERE "resetAt" <= NOW()');
  }
}

