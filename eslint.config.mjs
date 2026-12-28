// ESLint flat config (ESLint 10 dropped .eslintrc). Mirrors the original
// legacy settings: TS parser with type-aware project, roblox-ts rules,
// prettier as warnings.
import { FlatCompat } from "@eslint/eslintrc";
import js from "@eslint/js";
import { fileURLToPath } from "node:url";

const compat = new FlatCompat({
	baseDirectory: fileURLToPath(new URL(".", import.meta.url)),
	recommendedConfig: js.configs.recommended,
});

export default [
	{
		ignores: ["out/**", "include/**", "node_modules/**", ".lunecache/**", "*.rbxlx"],
	},
	...compat.extends(
		"eslint:recommended",
		"plugin:@typescript-eslint/recommended",
		"plugin:roblox-ts/recommended-legacy",
		"plugin:prettier/recommended",
	),
	{
		files: ["src/**/*.ts", "src/**/*.tsx"],
		languageOptions: {
			parserOptions: {
				jsx: true,
				project: "./tsconfig.json",
			},
		},
		rules: {
			"prettier/prettier": "warn",
		},
	},
];
