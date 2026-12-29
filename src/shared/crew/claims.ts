/** Who has what in one fight. Two people never go for the same case, casualty or shutter. */

interface Holder {
	readonly who: string;
	readonly boss: boolean;
}

export class ClaimBoard {
	private readonly holders = new Map<string, Holder>();

	/** A Boss takes over from their crew as long as nobody has it in their hands yet. */
	public claim(key: string, who: string, boss = false): boolean {
		const holder = this.holders.get(key);
		if (holder !== undefined && holder.who !== who && (!boss || holder.boss)) return false;
		this.holders.set(key, { who, boss });
		return true;
	}

	public holder(key: string): string | undefined {
		return this.holders.get(key)?.who;
	}

	/** Let go of everything, except what they are still on. */
	public release(who: string, except?: string): void {
		for (const [key, holder] of this.holders) if (holder.who === who && key !== except) this.holders.delete(key);
	}
}
