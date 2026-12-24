// What a conversation cost in the person's display unit: the chosen currency, or the token equivalent.
//
// A model matched by a primary-currency price entry is priced from its tokens at that currency's own prices, so a
// DeepSeek conversation on the Chinese official channel is billed in yuan without an exchange rate in between. DeepSeek
// models also follow their official peak/off-peak schedule: the entry's prices are the peak-hour prices, and each
// request whose start time is off-peak (Beijing time) costs half. The transcript's own messages carry those times, so
// loaded messages are priced one by one; tokens the ledger counts beyond them (earlier pages not loaded yet, or a
// host's own request with no message) are priced at peak, the conservative default.
//
// Any other model (and a tool's spend, which has no model identity) uses the US dollar cost the ledger recorded,
// converted with the shared rates. Converting a primary amount to the display currency goes through the US dollar as
// the common base; a primary currency equal to the display currency is shown as it is.

import type { CostSettings } from "../model/preferences.ts";
import type { NativePriceEntry } from "../model/pricing.ts";
import type { CurrencyCode, RateMap } from "../model/rates.ts";
import { isPeakTime, OFF_PEAK_FACTOR } from "./schedule.ts";

/** The cost buckets, in display units. */
export type CostBuckets = {
	readonly input: number;
	readonly output: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
	readonly total: number;
};

/** One usage in a conversation's ledger, as far as the cost figure reads it. */
export type LedgerUsage = {
	readonly input?: number;
	readonly output?: number;
	readonly cacheRead?: number;
	readonly cacheWrite?: number;
	readonly totalTokens?: number;
	readonly cost?: Partial<CostBuckets>;
};

/** A conversation's spend ledger (Durable's `UsageState`): models keyed `provider/modelId`, tools by name. */
export type Ledger = {
	readonly models?: Readonly<Record<string, LedgerUsage>>;
	readonly tools?: Readonly<Record<string, LedgerUsage>>;
};

/** One model message as a transcript entry holds it (`timestamp`: Unix milliseconds when the request started). */
export type ModelMessage = {
	readonly role?: string;
	readonly provider?: string;
	readonly model?: string;
	readonly timestamp?: number;
	readonly usage?: {
		readonly input?: number;
		readonly output?: number;
		readonly cacheRead?: number;
		readonly cacheWrite?: number;
		readonly cost?: Partial<CostBuckets>;
	};
};

/** One committed transcript item, as far as the cost figure reads it. */
export type TranscriptItemLike = {
	readonly kind?: string;
	readonly entry?: { readonly model?: readonly ModelMessage[] };
};

/** Token counts (or costs) by kind. */
type TokenCounts = {
	readonly input: number;
	readonly output: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
};

const ZERO: TokenCounts = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

/** Converts `amount` in `currency` into the person's display unit (currency or tokens). */
export type Converter = (amount: number, currency: CurrencyCode) => number;

/** The conversion of any currency's amount into the person's display unit. */
export function converterFor(settings: CostSettings, rates: RateMap): Converter {
	return (amount, currency) => {
		// One US dollar is one dollar; other currencies go through the shared rates (units per US dollar).
		const perUsd = currency === "USD" ? 1 : rates[currency] || 1;
		if (settings.mode === "tokens") return (amount / perUsd) * settings.tokensPerUsd;
		if (currency === settings.currency) return amount;
		return (amount / perUsd) * (rates[settings.currency] || 1);
	};
}

/** The first price entry `key` matches: the same text, or a prefix when the entry's text ends with `*`. */
export function matchEntry(entries: readonly NativePriceEntry[], key: string): NativePriceEntry | undefined {
	for (const entry of entries) {
		if (entry.match.endsWith("*")) {
			if (key.startsWith(entry.match.slice(0, -1))) return entry;
		} else if (entry.match === key) {
			return entry;
		}
	}
	return undefined;
}

/** Whether `entry` follows DeepSeek's peak/off-peak schedule (its provider or model name starts with `deepseek`). */
export function followsPeakSchedule(entry: NativePriceEntry): boolean {
	const text = entry.match.endsWith("*") ? entry.match.slice(0, -1) : entry.match;
	return text.split("/").some((part) => part.toLowerCase().startsWith("deepseek"));
}

/** The price factor of a request by `entry` that started at `timestamp`: half off-peak for DeepSeek, else one. */
function factorAt(entry: NativePriceEntry, timestamp: number | undefined): number {
	if (!followsPeakSchedule(entry) || timestamp === undefined) return 1;
	return isPeakTime(timestamp) ? 1 : OFF_PEAK_FACTOR;
}

/** `counts` priced at `entry`'s prices per million tokens, times `factor`, in the entry's own currency. */
function priced(entry: NativePriceEntry, counts: TokenCounts, factor = 1): TokenCounts {
	const per = 1_000_000;
	return {
		input: (counts.input * entry.input * factor) / per,
		output: (counts.output * entry.output * factor) / per,
		cacheRead: (counts.cacheRead * entry.cacheRead * factor) / per,
		cacheWrite: (counts.cacheWrite * entry.cacheWrite * factor) / per,
	};
}

/** The buckets' sum. */
function totalOf(buckets: TokenCounts): number {
	return buckets.input + buckets.output + buckets.cacheRead + buckets.cacheWrite;
}

/** The token counts of one usage. */
function countsOf(usage: {
	readonly input?: number;
	readonly output?: number;
	readonly cacheRead?: number;
	readonly cacheWrite?: number;
}): TokenCounts {
	return {
		input: usage.input ?? 0,
		output: usage.output ?? 0,
		cacheRead: usage.cacheRead ?? 0,
		cacheWrite: usage.cacheWrite ?? 0,
	};
}

/** The sum of two buckets. */
function addCounts(a: TokenCounts, b: TokenCounts): TokenCounts {
	return {
		input: a.input + b.input,
		output: a.output + b.output,
		cacheRead: a.cacheRead + b.cacheRead,
		cacheWrite: a.cacheWrite + b.cacheWrite,
	};
}

/** Each bucket of `a` over `b`, never negative. */
function subtractCounts(a: TokenCounts, b: TokenCounts): TokenCounts {
	return {
		input: Math.max(a.input - b.input, 0),
		output: Math.max(a.output - b.output, 0),
		cacheRead: Math.max(a.cacheRead - b.cacheRead, 0),
		cacheWrite: Math.max(a.cacheWrite - b.cacheWrite, 0),
	};
}

/** What the loaded messages spent at the peak/off-peak prices of their own start times. */
function loadedPeakCost(
	items: readonly TranscriptItemLike[],
	peakEntries: ReadonlyMap<string, NativePriceEntry>,
): Map<string, { readonly counts: TokenCounts; readonly cost: TokenCounts }> {
	const loaded = new Map<string, { readonly counts: TokenCounts; readonly cost: TokenCounts }>();
	for (const item of items) {
		if (item.kind !== "entry") continue;
		const messages = item.entry?.model;
		if (messages === undefined) continue;
		for (const message of messages) {
			if (message.role !== "assistant" || message.usage === undefined) continue;
			if (message.provider === undefined || message.model === undefined) continue;
			const key = `${message.provider}/${message.model}`;
			const entry = peakEntries.get(key);
			if (entry === undefined) continue;
			const counts = countsOf(message.usage);
			if (totalOf(counts) === 0) continue;
			const before = loaded.get(key) ?? { counts: ZERO, cost: ZERO };
			loaded.set(key, {
				counts: addCounts(before.counts, counts),
				cost: addCounts(before.cost, priced(entry, counts, factorAt(entry, message.timestamp))),
			});
		}
	}
	return loaded;
}

/** What the ledger spent, in display units, and the tokens it counted. */
export function ledgerCost(
	ledger: Ledger | undefined,
	items: readonly TranscriptItemLike[],
	entries: readonly NativePriceEntry[],
	settings: CostSettings,
	rates: RateMap,
): { readonly amounts: CostBuckets; readonly tokens: number } {
	const convert = converterFor(settings, rates);
	const sum = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
	let tokens = 0;
	// The peak-scheduled entries the ledger has: their loaded messages are priced by each request's own time.
	const peakEntries = new Map<string, NativePriceEntry>();
	for (const key of Object.keys(ledger?.models ?? {})) {
		const entry = matchEntry(entries, key);
		if (entry !== undefined && followsPeakSchedule(entry)) peakEntries.set(key, entry);
	}
	const loaded = loadedPeakCost(items, peakEntries);
	const add = (key: string | undefined, usage: LedgerUsage) => {
		const counts = countsOf(usage);
		tokens += usage.totalTokens ?? totalOf(counts);
		const entry = key === undefined ? undefined : matchEntry(entries, key);
		if (entry !== undefined) {
			let native: TokenCounts;
			if (followsPeakSchedule(entry)) {
				const one = key === undefined ? undefined : loaded.get(key);
				// Messages the page holds are priced at their own times; the rest of the ledger's tokens at peak prices.
				native = addCounts(one?.cost ?? ZERO, priced(entry, subtractCounts(counts, one?.counts ?? ZERO)));
			} else {
				native = priced(entry, counts);
			}
			sum.input += convert(native.input, entry.currency);
			sum.output += convert(native.output, entry.currency);
			sum.cacheRead += convert(native.cacheRead, entry.currency);
			sum.cacheWrite += convert(native.cacheWrite, entry.currency);
			return;
		}
		const cost = usage.cost;
		if (cost === undefined) return;
		sum.input += convert(cost.input ?? 0, "USD");
		sum.output += convert(cost.output ?? 0, "USD");
		sum.cacheRead += convert(cost.cacheRead ?? 0, "USD");
		sum.cacheWrite += convert(cost.cacheWrite ?? 0, "USD");
	};
	for (const [key, usage] of Object.entries(ledger?.models ?? {})) add(key, usage);
	for (const usage of Object.values(ledger?.tools ?? {})) add(undefined, usage);
	return {
		amounts: { ...sum, total: sum.input + sum.output + sum.cacheRead + sum.cacheWrite },
		tokens,
	};
}

/** The newest answer's cost in display units: its usage with a prompt, across head markers, as the built-in reads it. */
export function lastAnswerCost(
	items: readonly TranscriptItemLike[],
	entries: readonly NativePriceEntry[],
	settings: CostSettings,
	rates: RateMap,
): number | undefined {
	const convert = converterFor(settings, rates);
	for (let index = items.length - 1; index >= 0; index--) {
		const item = items[index];
		if (item?.kind !== "entry") break;
		const messages = item.entry?.model;
		if (messages === undefined) continue;
		for (let at = messages.length - 1; at >= 0; at--) {
			const message = messages[at];
			if (message?.role !== "assistant" || message.usage === undefined) continue;
			const counts = countsOf(message.usage);
			if (counts.input + counts.cacheRead + counts.cacheWrite <= 0) continue;
			const key =
				message.provider !== undefined && message.model !== undefined
					? `${message.provider}/${message.model}`
					: undefined;
			const entry = key === undefined ? undefined : matchEntry(entries, key);
			if (entry !== undefined)
				return convert(totalOf(priced(entry, counts, factorAt(entry, message.timestamp))), entry.currency);
			const cost = message.usage.cost;
			const total =
				cost?.total ?? (cost?.input ?? 0) + (cost?.output ?? 0) + (cost?.cacheRead ?? 0) + (cost?.cacheWrite ?? 0);
			return convert(total, "USD");
		}
	}
	return undefined;
}
