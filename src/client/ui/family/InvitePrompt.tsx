/** Another Boss asks for a friendly practice raid. It never stops the player from walking on. */

import React from "@rbxts/react";
import { Button, Card, Columns, Text } from "client/ui/family/kit";
import { DARK, FADED, GOLD, useSizes } from "client/ui/family/theme";
import { useNow } from "client/ui/family/time";
import { ChallengeRequest, Invitation, InviteAbout } from "shared/family/messages";

/** What each invitation asks, and what a yes means. */
const ABOUT: Record<InviteAbout, { readonly asks: string; readonly means: string }> = {
	practice: {
		asks: "invites you to a friendly practice raid",
		means: "They attack a copy of your block and will see your guards' places and your alarm. Nothing is at stake, and you can stay where you are.",
	},
	rivalry: {
		asks: "wants to be your rival",
		means: "Your cards will show how your raids against each other went. Either of you can end it at any time.",
	},
	"two cars": {
		asks: "invites you to a job for two families",
		means: "Two cases, two cars, about four minutes. You each bring one recruit, and you both get paid in full.",
	},
	alliance: {
		asks: "invites you into their alliance",
		means: "Up to five families who do jobs together. Nobody in it can raid another, and you can leave whenever you like.",
	},
};
const WIDTH = 440;
/** Below the lines at the top of the screen. */
const TOP = 82;

interface InviteProps {
	readonly invitation: Invitation;
	readonly onAnswer: (request: ChallengeRequest) => void;
}

export function InvitePrompt({ invitation, onAnswer }: InviteProps) {
	const { screen, pad } = useSizes();
	const left = math.max(0, math.ceil(invitation.endsAt - useNow(true)));
	const width = math.min(WIDTH, screen.X - 24);
	return (
		<frame
			AnchorPoint={new Vector2(0.5, 0)}
			Position={new UDim2(0.5, 0, 0, TOP)}
			Size={UDim2.fromOffset(width, 0)}
			AutomaticSize={Enum.AutomaticSize.Y}
			BackgroundTransparency={1}
			ZIndex={20}
		>
			<Card color={DARK} edge={GOLD} gap={6}>
				<Text text={`${invitation.from} ${ABOUT[invitation.about].asks}`} />
				<Text size="small" light={true} text={ABOUT[invitation.about].means} />
				<Text size="small" color={FADED} text={`${left} seconds to answer`} />
				<Columns width={width - pad * 2} count={3} gap={6}>
					<Button kind="primary" text="Yes" onPress={() => onAnswer({ kind: "answer", yes: true })} />
					<Button text="No" onPress={() => onAnswer({ kind: "answer", yes: false })} />
					<Button text="No, mute these" onPress={() => onAnswer({ kind: "mute", on: true })} />
				</Columns>
			</Card>
		</frame>
	);
}
