/**
 * Minimal headless spec framework for the Lune test runner.
 *
 * Specs live under src/tests/ and are compiled by rbxtsc into out/tests/,
 * which Rojo never maps into the DataModel — they exist purely so the
 * deterministic simulation logic can be executed and asserted outside
 * Roblox (tools/lune/run_tests.luau).
 *
 * A spec file calls describe()/it() at module scope; requiring the file
 * registers its suites into a shared registry which the runner executes
 * after all specs are loaded. Assertions throw plain strings so pcall
 * surfaces readable messages in any Luau environment.
 */

export interface TestCase {
	readonly suite: string;
	readonly name: string;
	run: () => void;
}

interface SuiteContext {
	name: string;
	beforeEach: Array<() => void>;
	tests: Array<{ name: string; run: () => void }>;
}

const REGISTRY_KEY = "__DSH_TEST_SUITES";

type SuiteRegistry = Map<string, SuiteContext>;

function registry(): SuiteRegistry {
	const globalRecord = _G as unknown as Record<string, unknown>;
	const existing = globalRecord[REGISTRY_KEY];
	if (existing !== undefined) return existing as SuiteRegistry;
	const created: SuiteRegistry = new Map<string, SuiteContext>();
	globalRecord[REGISTRY_KEY] = created;
	return created;
}

let currentSuite: SuiteContext | undefined;

export function describe(name: string, body: () => void): void {
	// Under the same name the later suite would replace the earlier one, and its tests would never run.
	if (registry().has(name)) error(`there already is a suite called "${name}"`, 2);
	const suite: SuiteContext = { name, beforeEach: [], tests: [] };
	registry().set(name, suite);
	const previous = currentSuite;
	currentSuite = suite;
	body();
	currentSuite = previous;
}

export function beforeEach(hook: () => void): void {
	if (currentSuite === undefined) error(`beforeEach outside describe`, 2);
	currentSuite.beforeEach.push(hook);
}

export function it(name: string, run: () => void): void {
	if (currentSuite === undefined) error(`it("${name}") called outside describe`, 2);
	currentSuite.tests.push({ name, run });
}

function fmt(value: unknown): string {
	const t = typeOf(value);
	if (t === "string") return `"${value}"`;
	if (t === "table") {
		if (isMap(value as object)) {
			return `Map(${(value as Map<unknown, unknown>).size()})`;
		}
		return `table@${tostring(value)}`;
	}
	return tostring(value);
}

function fail(message: string): never {
	throw message;
}

class Expect<T> {
	constructor(private readonly actual: T) {}

	toBe(expected: T): void {
		if (this.actual !== expected) fail(`expected ${fmt(expected)}, got ${fmt(this.actual)}`);
	}

	toEqual(expected: unknown): void {
		if (!deepEqual(this.actual, expected)) {
			fail(`expected ${fmt(expected)}, got ${fmt(this.actual)} (deep)`);
		}
	}

	toBeCloseTo(expected: number, precision = 4): void {
		const a = this.actual as unknown as number;
		if (math.abs(a - expected) > 10 ** -precision / 2) {
			fail(`expected ~${expected} (±1e-${precision}), got ${a}`);
		}
	}

	toBeGreaterThan(expected: number): void {
		if (!((this.actual as unknown as number) > expected)) {
			fail(`expected > ${expected}, got ${fmt(this.actual)}`);
		}
	}

	toBeGreaterThanOrEqual(expected: number): void {
		if (!((this.actual as unknown as number) >= expected)) {
			fail(`expected >= ${expected}, got ${fmt(this.actual)}`);
		}
	}

	toBeLessThan(expected: number): void {
		if (!((this.actual as unknown as number) < expected)) {
			fail(`expected < ${expected}, got ${fmt(this.actual)}`);
		}
	}

	toBeLessThanOrEqual(expected: number): void {
		if (!((this.actual as unknown as number) <= expected)) {
			fail(`expected <= ${expected}, got ${fmt(this.actual)}`);
		}
	}

	toBeTruthy(): void {
		if (!(this.actual as unknown as boolean)) fail(`expected truthy, got ${fmt(this.actual)}`);
	}

	toBeFalsy(): void {
		if (this.actual as unknown as boolean) fail(`expected falsy, got ${fmt(this.actual)}`);
	}

	toBeUndefined(): void {
		if (this.actual !== undefined) fail(`expected undefined, got ${fmt(this.actual)}`);
	}

	toBeDefined(): void {
		if (this.actual === undefined) fail(`expected value to be defined`);
	}

	toContain(fragment: string): void {
		const s = this.actual as unknown as string;
		if (typeOf(s) !== "string" || s.find(fragment, 1, true) === undefined) {
			fail(`expected string containing "${fragment}", got ${fmt(s)}`);
		}
	}

	toThrow(fragment?: string): void {
		const fn = this.actual as unknown as () => void;
		const [ok, err] = pcall(fn);
		if (ok) fail(`expected function to throw`);
		if (fragment !== undefined) {
			const message = tostring(err);
			if (message.find(fragment, 1, true) === undefined) {
				fail(`expected throw containing "${fragment}", got "${message}"`);
			}
		}
	}
}

export function expect<T>(actual: T): Expect<T> {
	return new Expect(actual);
}

function isMap(value: object): boolean {
	const candidate = value as unknown as Record<string, unknown>;
	return typeOf(candidate.size) === "function";
}

function deepEqual(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	const ta = typeOf(a);
	const tb = typeOf(b);
	if (ta !== tb || ta !== "table") return false;
	const at = a as object;
	const bt = b as object;
	if (isMap(at) && isMap(bt)) {
		const am = a as Map<unknown, unknown>;
		const bm = b as Map<unknown, unknown>;
		if (am.size() !== bm.size()) return false;
		for (const [k, v] of am) {
			if (!deepEqual(v, bm.get(k))) return false;
		}
		return true;
	}
	if (isMap(at) || isMap(bt)) return false;
	const ar = at as Record<string, unknown>;
	const br = bt as Record<string, unknown>;
	for (const [k, v] of pairs(ar)) {
		if (v !== undefined && br[k] === undefined) return false;
		if (!deepEqual(v, br[k])) return false;
	}
	return true;
}

/** Runner entry: execute every registered suite. Returns true when all pass. */
export function runAllSuites(): boolean {
	const suites = registry();
	let passed = 0;
	let failed = 0;
	let firstFailure: string | undefined;

	const ordered: Array<SuiteContext> = [];
	for (const [, suite] of suites) ordered.push(suite);

	for (const suite of ordered) {
		print(`\n[suite] ${suite.name}`);
		for (const test of suite.tests) {
			let hookError: string | undefined;
			for (const hook of suite.beforeEach) {
				const [ok, err] = pcall(hook);
				if (!ok) {
					hookError = tostring(err);
					break;
				}
			}
			if (hookError !== undefined) {
				failed++;
				const detail = `${suite.name} > ${test.name}: beforeEach failed: ${hookError}`;
				if (firstFailure === undefined) firstFailure = detail;
				print(`  [FAIL] ${test.name}\n         ${detail}`);
				continue;
			}
			const [ok, err] = pcall(test.run);
			if (ok) {
				passed++;
				print(`  [PASS] ${test.name}`);
			} else {
				failed++;
				const detail = `${suite.name} > ${test.name}: ${tostring(err)}`;
				if (firstFailure === undefined) firstFailure = detail;
				print(`  [FAIL] ${test.name}\n         ${tostring(err)}`);
			}
		}
	}

	print(`\n[summary] ${passed} passed, ${failed} failed across ${ordered.size()} suites.`);
	if (firstFailure !== undefined) print(`[first-failure] ${firstFailure}`);
	return failed === 0;
}
