/** How a job or raid ended, then any promotions it earned. */

import React from "@rbxts/react";
import { DeskContext } from "client/ui/family/desk";
import { Button, Card, Columns, Dialog, Placed, Text } from "client/ui/family/kit";
import { Promotion } from "client/ui/family/Promotion";
import { FADED, GOLD, LIGHT, useSizes, WARNING } from "client/ui/family/theme";
import { crateCount, money } from "client/world";
import { waitingPromotions } from "shared/family/familyText";
import { OperationReport } from "shared/family/messages";

const WIDTH = 540;

function Figure({ title, text, order }: { readonly title: string; readonly text: string } & Placed) {
	return (
		<Card order={order}>
			<Text size="small" color={FADED} text={title} />
			<Text text={text} />
		</Card>
	);
}

export function ReportScreen({ report, onClose }: { readonly report: OperationReport; readonly onClose: () => void }) {
	const desk = React.useContext(DeskContext);
	const { compact, pad, screen } = useSizes();
	const inner = math.min(compact ? WIDTH : WIDTH * 1.2, screen.X - 24) - pad * 2 - 10;
	const promotions = desk !== undefined && !desk.view.busy ? waitingPromotions(desk.view.state) : [];
	const { pay, income, wallet } = report;
	return (
		<Dialog
			width={WIDTH}
			edge={report.success ? GOLD : WARNING}
			footer={<Button kind="primary" text="Done" onPress={onClose} />}
		>
			<Text size="title" text={report.title} />
			<Text
				color={report.success ? GOLD : WARNING}
				text={report.success ? "It went to plan" : "It didn't go to plan"}
			/>
			<Columns width={inner} count={3}>
				<Figure
					title="Payout"
					text={pay.cash + pay.crates > 0 ? `${money(pay.cash)} and ${crateCount(pay.crates)}` : "Nothing"}
				/>
				<Figure title="From your managers" text={income > 0 ? money(income) : "Nothing"} />
				<Figure title="Your own wallet" text={wallet > 0 ? money(wallet) : "Nothing"} />
			</Columns>
			{report.lines.map((line, index) => (
				<Text key={`Line${index}`} size="small" color={line.good ? LIGHT : WARNING} text={line.text} />
			))}
			{promotions.map((recruit) => (
				<Promotion key={`Promotion${recruit.id}`} recruit={recruit} width={inner} />
			))}
		</Dialog>
	);
}
