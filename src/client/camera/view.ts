/** What the camera is about right now. Whoever takes it away from the player says so here, every frame. */

export interface View {
	readonly eye: Vector3;
	/** What has to be seen. Whatever is between the eye and one of these turns to glass. */
	readonly ends: ReadonlyArray<Vector3>;
	/** Bodies that stay as they are, wherever they stand. */
	readonly keep: ReadonlyArray<Instance>;
	/** Across a table: people only, from above. `room` is how close they may come to the camera, and the Boss is meant to be seen, mostly. */
	readonly over?: { readonly room?: number; readonly boss: "seen" | "aside" | "hidden" };
	/** This camera does not stop at walls, so they make way too. */
	readonly walls?: boolean;
	/** Goes before anybody else who wants the camera in the same frame. */
	readonly first?: boolean;
}

let asked: View | undefined;

/** Good for one frame. Nothing has to be given back: without it, the player is what has to be seen. */
export function showClearly(view: View): void {
	if (asked?.first !== true || view.first === true) asked = view;
}

/** The last one that was asked for, once. */
export function takeView(): View | undefined {
	const view = asked;
	asked = undefined;
	return view;
}
