/** What counts as news on the sign at the top. */

/** The same words with other numbers in them, as in a countdown: it goes on, and nobody has to read it again. */
export function onlyCounts(before: string, after: string): boolean {
	const [was] = before.gsub("%d+", "0");
	const [is] = after.gsub("%d+", "0");
	return was === is;
}
