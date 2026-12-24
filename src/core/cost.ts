// What a conversation cost in the person's display unit: the chosen currency, or the token equivalent.
//
// A model matched by a primary-currency price entry is priced from its tokens at that currency's own prices, so a
// DeepSeek conversation on the Chinese official channel is billed in yuan without an exchange rate in between. Any
// other model (and a tool's spend, which has no model identity) uses the US dollar cost the ledger recorded, converted
// with the rates. Converting a primary amount to the display currency goes through the US dollar as the common base;
// a primary currency equal to the display currency is shown as it is.

import type { CostSettings } from "../model/preferences.ts";
import type { NativePriceEntry } from "../model/pricing.ts";
import type { CurrencyCode, RateMap } from "../model/rates.ts";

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

/** One model message as a transcript entry holds it. */
export type ModelMessage = {
	readonly role?: string;
	readonly provider?: string;
	readonly model?: string;
	readonly usage?: {
		readonly input?: number;
		readonly output?: number;
		readonly cacheRead?: number;
		readonly cacheWrite?: number;
		readonly cost?: Partial<CostBuckets>;
	};
};

/** One committed transcript item, as far as the newest answer's cost reads it. */
export type TranscriptItemLike = {
	readonly kind?: string;
	readonly entry?: { readonly model?: readonly ModelMessage[] };
};

/** Token counts by kind. */
type TokenCounts = {
	readonly input: number;
	readonly output: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
};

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

/** `counts` priced at `entry`'s prices per million tokens, in the entry's own currency. */
function priced(entry: NativePriceEntry, counts: TokenCounts): TokenCounts {
	const per = 1_000_000;
	return {
		input: (counts.input * entry.input) / per,
		output: (counts.output * entry.output) / per,
		cacheRead: (counts.cacheRead * entry.cacheRead) / per,
		cacheWrite: (counts.cacheWrite * entry.cacheWrite) / per,
	};
}

/** The four buckets' total. */
function totalOf(buckets: TokenCounts): number {
	return buckets.input + buckets.output + buckets.cacheRead + buckets.cacheWrite;
}

/** What the ledger spent, in display units, and the tokens it counted. */
export function ledgerCost(
	ledger: Ledger | undefined,
	entries: readonly NativePriceEntry[],
	settings: CostSettings,
	rates: RateMap,
): { readonly amounts: CostBuckets; readonly tokens: number } {
	const convert = converterFor(settings, rates);
	const sum = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
	let tokens = 0;
	const add = (key: string | undefined, usage: LedgerUsage) => {
		const counts: TokenCounts = {
			input: usage.input ?? 0,
			output: usage.output ?? 0,
			cacheRead: usage.cacheRead ?? 0,
			cacheWrite: usage.cacheWrite ?? 0,
		};
		tokens += usage.totalTokens ?? totalOf(counts);
		const entry = key === undefined ? undefined : matchEntry(entries, key);
		if (entry !== undefined) {
			const native = priced(entry, counts);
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
			const usage = message.usage;
			const counts: TokenCounts = {
				input: usage.input ?? 0,
				output: usage.output ?? 0,
				cacheRead: usage.cacheRead ?? 0,
				cacheWrite: usage.cacheWrite ?? 0,
			};
			if (counts.input + counts.cacheRead + counts.cacheWrite <= 0) continue;
			const key =
				message.provider !== undefined && message.model !== undefined
					? `${message.provider}/${message.model}`
					: undefined;
			const entry = key === undefined ? undefined : matchEntry(entries, key);
			if (entry !== undefined) return convert(totalOf(priced(entry, counts)), entry.currency);
			const cost = usage.cost;
			const total =
				cost?.total ?? (cost?.input ?? 0) + (cost?.output ?? 0) + (cost?.cacheRead ?? 0) + (cost?.cacheWrite ?? 0);
			return convert(total, "USD");
		}
	}
	return undefined;
}
