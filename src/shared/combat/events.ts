/** What the server tells every screen about a fight, so it can be seen, heard and felt. Never changes the game. */

import { Contact, Phase } from "shared/combat/melee";
import { GunId, MeleeId, Strike, WeaponId } from "shared/combat/weapons";
import { ThingId } from "shared/props/kinds";

export type FightEvent =
	/** Someone has started a strike that lands after this many seconds. */
	| {
			readonly kind: "strike";
			readonly id: string;
			readonly strike: Strike;
			readonly weapon: MeleeId;
			/** Which of the three light strikes. */
			readonly step: number;
			readonly seconds: number;
			/** The first punch anyone ever throws at a new Boss: slow, and worth a hint. */
			readonly lesson?: boolean;
			/** Who it is meant for. */
			readonly at?: string;
	  }
	/** A strike or a shot reached somebody. */
	| {
			readonly kind: "contact";
			readonly id: string;
			readonly by: string;
			readonly weapon: WeaponId;
			readonly heavy: boolean;
			readonly contact: Contact;
			readonly at: Vector3;
			/** Which way it pushed. */
			readonly push: Vector3;
			readonly damage: number;
			/** Armor took all of it. */
			readonly armored: boolean;
			/** Their vest gave out with this blow. */
			readonly stripped: boolean;
			readonly down: boolean;
			/** Their joints already give way for real, so no screen has to draw it. */
			readonly gives: boolean;
			/** It ended a swing of theirs before it landed. */
			readonly stops?: boolean;
			/** They have lost their balance with this. */
			readonly reels?: boolean;
			/** The blow that ends it for somebody who was reeling. */
			readonly ends?: boolean;
			/** After a parry: which light strike answers it. */
			readonly answer?: number;
			/** Something from the room did it, and not what somebody holds. */
			readonly thing?: ThingId;
			/** Head over heels. */
			readonly tumbles?: boolean;
			/** And now it sits on their head. */
			readonly caps?: boolean;
	  }
	| {
			readonly kind: "shot";
			readonly id: string;
			readonly gun: GunId;
			readonly from: Vector3;
			readonly ends: ReadonlyArray<Vector3>;
			/** For each end, whether it struck something solid. */
			readonly solid: ReadonlyArray<boolean>;
	  }
	| { readonly kind: "reload"; readonly id: string; readonly gun: GunId; readonly seconds: number }
	/** A gun is being pointed at somebody, this long before it goes off. */
	| { readonly kind: "aim"; readonly id: string; readonly seconds: number }
	| { readonly kind: "step"; readonly id: string; readonly way: Vector3 };

/** Phases that others can see on somebody. */
export type SeenPhase = Extract<Phase, "guard" | "broken" | "open"> | "";

export function seenPhase(phase: Phase): SeenPhase {
	return phase === "guard" || phase === "broken" || phase === "open" ? phase : "";
}
