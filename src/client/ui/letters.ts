/** Roblox's own upper() also changes the bytes inside curly quotes, and what is left can no longer be read. */
export function capitals(text: string): string {
	return text.gsub("[a-z]+", (word) => word.upper())[0];
}

/** How wide each sign letter is, as a share of its size, measured in the engine. Buttons are as wide as their words without asking it. */
const WIDTHS = new Map<string, number>([
	...([
		["A", 0.699],
		["B", 0.65],
		["C", 0.7],
		["D", 0.775],
		["E", 0.669],
		["F", 0.603],
		["G", 0.766],
	] as const),
	...([
		["H", 0.813],
		["I", 0.337],
		["J", 0.402],
		["K", 0.707],
		["L", 0.644],
		["M", 0.953],
		["N", 0.857],
	] as const),
	...([
		["O", 0.856],
		["P", 0.639],
		["Q", 0.897],
		["R", 0.689],
		["S", 0.586],
		["T", 0.589],
		["U", 0.76],
	] as const),
	...([
		["V", 0.74],
		["W", 1.028],
		["X", 0.728],
		["Y", 0.725],
		["Z", 0.725],
		["0", 0.631],
		["1", 0.346],
	] as const),
	...([
		["2", 0.586],
		["3", 0.502],
		["4", 0.556],
		["5", 0.52],
		["6", 0.564],
		["7", 0.505],
		["8", 0.535],
	] as const),
	...([
		["9", 0.549],
		[".", 0.173],
		[",", 0.206],
		[":", 0.18],
		["'", 0.176],
		["!", 0.203],
		["?", 0.466],
	] as const),
	...([
		["&", 0.744],
		["$", 0.57],
		["+", 0.557],
		["-", 0.307],
		["/", 0.423],
		["%", 0.814],
		[" ", 0.33],
	] as const),
]);
/** Anything that is not in the table. */
const USUAL = 0.72;

/** How wide capitals will be, in the units of their size. */
export function signWidth(text: string, size: number): number {
	let wide = 0;
	for (const [, code] of utf8.codes(text)) wide += WIDTHS.get(utf8.char(code)) ?? USUAL;
	return math.ceil(wide * size) + 2;
}
