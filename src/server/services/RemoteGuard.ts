/**
 * RemoteGuard: rate limiting for every client → server remote.
 * Each (player, channel) pair has a token bucket; floods are dropped.
 */

const BUCKET_CAPACITY = 12;
const BUCKET_REFILL_PER_SECOND = 6;

interface Bucket {
	tokens: number;
	last: number;
}

export class RemoteGuard {
	private readonly buckets = new Map<string, Bucket>();

	/** Consume one token from (player, channel); false when rate-limited. */
	public allow(userId: number, channel: string, now = os.clock()): boolean {
		const key = `${userId}:${channel}`;
		let bucket = this.buckets.get(key);
		if (bucket === undefined) {
			bucket = { tokens: BUCKET_CAPACITY, last: now };
			this.buckets.set(key, bucket);
		}
		bucket.tokens = math.min(BUCKET_CAPACITY, bucket.tokens + (now - bucket.last) * BUCKET_REFILL_PER_SECOND);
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
