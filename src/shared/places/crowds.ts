/** Who belongs to which place. A place carries the tag and the name, and every screen looks up the rest here. */

import { Crowd } from "shared/places/crowd";
import { STEEL_CROWD } from "shared/places/steelworks";

export const CROWD_TAG = "Crowd";
export const CROWD_ATTRIBUTE = "CrowdName";
/** They know this Boss, and are glad to. */
export const FRIENDS_ATTRIBUTE = "Friends";

export const CROWDS: Readonly<Record<string, Crowd>> = { steelworks: STEEL_CROWD };
