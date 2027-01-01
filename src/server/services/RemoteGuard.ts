/**
 * RemoteGuard: rate limiting for every client → server remote.
 * Each (player, channel) pair has a token bucket; floods are dropped.
 */

/** How many at once, and how many a second after that. */
interface Allowance {
	readonly most: number;
	readonly perSecond: number;
}
const PLAIN: Allowance = { most: 12, perSecond: 6 };
/** Ten fingers on a piano. */
export const NIMBLE: Allowance = { most: 30, perSecond: 15 };

interface Bucket {
	tokens: number;
	last: number;
}

export class RemoteGuard {
	private readonly buckets = new Map<string, Bucket>();

	/** Consume one token from (player, channel); false when rate-limited. */
	public allow(userId: number, channel: string, now = os.clock(), { most, perSecond } = PLAIN): boolean {
		const key = `${userId}:${channel}`;
		let bucket = this.buckets.get(key);
		if (bucket === undefined) {
			bucket = { tokens: most, last: now };
			this.buckets.set(key, bucket);
		}
		bucket.tokens = math.min(most, bucket.tokens + (now - bucket.last) * perSecond);
		bucket.last = now;
		if (bucket.tokens < 1) return false;
		bucket.tokens -= 1;
		return true;
	}

	public forget(userId: number): void {
		const prefix = `${userId}:`;
		for (const [key] of this.buckets) {
			if (key.sub(1, prefix.size()) === prefix) this.buckets.delete(key);
		}
	}
}
