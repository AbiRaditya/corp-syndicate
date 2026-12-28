/** A row of buttons where the picked one is gold. */

import React from "@rbxts/react";
import { Button, Columns, Placed, Stack, Text } from "client/ui/family/kit";
import { WARNING } from "client/ui/family/theme";

export interface Option<T extends string> {
	readonly id: T;
	readonly title: string;
	/** Why this one cannot be picked. */
	readonly lock?: string;
}

interface ChoiceProps<T extends string> extends Placed {
	readonly width: number;
	readonly count: number;
	readonly options: ReadonlyArray<Option<T>>;
	readonly picked: ReadonlyArray<T>;
	/** Why nothing here can be changed. */
	readonly lock?: string;
	readonly onPick: (id: T) => void;
}

export function Choice<T extends string>({ width, count, options, picked, lock, onPick, order }: ChoiceProps<T>) {
	const reasons = new Array<string>();
	if (lock !== undefined) reasons.push(lock);
	else {
		for (const option of options) {
			if (option.lock !== undefined) reasons.push(`${option.title}: ${option.lock.lower()}`);
		}
	}
	return (
		<Stack order={order} gap={4}>
			<Columns width={width} count={count} gap={6}>
				{options.map(({ id, title, lock: own }) => (
					<Button
						key={id}
						text={title}
						kind={picked.includes(id) ? "gold" : "plain"}
						disabled={lock !== undefined || own !== undefined}
						onPress={() => {
							if (!picked.includes(id)) onPick(id);
						}}
					/>
				))}
			</Columns>
			{reasons.map((reason) => (
				<Text key={reason} size="small" color={WARNING} text={reason} />
			))}
		</Stack>
	);
}
