/** Roblox's own upper() also changes the bytes inside curly quotes, and what is left can no longer be read. */
export function capitals(text: string): string {
	return text.gsub("[a-z]+", (word) => word.upper())[0];
}
