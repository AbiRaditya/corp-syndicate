/**
 * One whole thing that turns to glass on this screen: somebody with their
 * clothes, hair and weapon, or a car with its wheels. What is put into their
 * hands meanwhile joins in, and what they let go of is itself again.
 */

type Skin = BasePart | Decal;

function isSkin(instance: Instance): instance is Skin {
	return instance.IsA("BasePart") || instance.IsA("Decal");
}

/** Letters on a sign. Name plates and health are not on anything, and stay as they are. */
function isLetter(instance: Instance): instance is TextLabel {
	return instance.IsA("TextLabel") && instance.FindFirstAncestorWhichIsA("SurfaceGui") !== undefined;
}

export class Glass {
	private readonly skins = new Set<Skin>();
	private readonly letters = new Map<TextLabel, number>();
	private readonly ears: ReadonlyArray<RBXScriptConnection>;
	private shown = 0;

	constructor(whole: Instance) {
		this.take(whole);
		for (const each of whole.GetDescendants()) this.take(each);
		this.ears = [
			whole.DescendantAdded.Connect((each) => this.take(each)),
			whole.DescendantRemoving.Connect((each) => this.drop(each)),
		];
	}

	public show(share: number): void {
		if (share === this.shown) return;
		this.shown = share;
		for (const each of this.skins) each.LocalTransparencyModifier = share;
		for (const [each, own] of this.letters) each.TextTransparency = 1 - (1 - own) * (1 - share);
	}

	/** Everything back to how it was. It is no use after this. */
	public destroy(): void {
		for (const ear of this.ears) ear.Disconnect();
		this.show(0);
	}

	private take(each: Instance): void {
		if (isSkin(each)) {
			this.skins.add(each);
			if (this.shown > 0) each.LocalTransparencyModifier = this.shown;
		} else if (isLetter(each)) {
			this.letters.set(each, each.TextTransparency);
			if (this.shown > 0) each.TextTransparency = 1 - (1 - each.TextTransparency) * (1 - this.shown);
		}
	}

	private drop(each: Instance): void {
		if (isSkin(each) && this.skins.delete(each)) each.LocalTransparencyModifier = 0;
		else if (each.IsA("TextLabel")) {
			const own = this.letters.get(each);
			if (own !== undefined) each.TextTransparency = own;
			this.letters.delete(each);
		}
	}
}
