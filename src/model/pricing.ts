// A model's own prices per million tokens in its primary currency, and the defaults: DeepSeek's official Chinese
// channel in yuan (peak hours), not a dollar conversion.

import { arr, num, obj, str } from "@earendil-works/pi-roam/v1";
import { type CurrencyCode, CurrencyCodeSchema } from "./rates.ts";

/** One price per million tokens: zero or more, up to a billion. */
export const PriceValueSchema = num({ min: 0, max: 1_000_000_000 });

/** One model price entry's schema: `match` is the ledger key `provider/modelId`, or a prefix ending with `*`. */
export const NativePriceEntrySchema = obj({
	match: str({ min: 1, max: 200 }),
	currency: CurrencyCodeSchema,
	input: PriceValueSchema,
	output: PriceValueSchema,
	cacheRead: PriceValueSchema,
	cacheWrite: PriceValueSchema,
});

/** The entries' schema. */
export const PriceEntriesSchema = arr(NativePriceEntrySchema);

/** A model's own prices per million tokens in its primary currency. */
export type NativePriceEntry = {
	readonly match: string;
	readonly currency: CurrencyCode;
	readonly input: number;
	readonly output: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
};

/** DeepSeek Flash's Chinese official prices (CNY per million tokens, peak hours). */
const DEEPSEEK_FLASH: Omit<NativePriceEntry, "match"> = {
	currency: "CNY",
	input: 2,
	output: 8,
	cacheRead: 0.04,
	cacheWrite: 0,
};

/** DeepSeek V4 Pro's Chinese official prices (CNY per million tokens, peak hours). */
const DEEPSEEK_PRO: Omit<NativePriceEntry, "match"> = {
	currency: "CNY",
	input: 9,
	output: 27,
	cacheRead: 0.3,
	cacheWrite: 0,
};

/** The prices a new Pi starts with: DeepSeek's official Chinese channel in yuan. */
export const DEFAULT_PRICE_ENTRIES: NativePriceEntry[] = [
	{ match: "deepseek/deepseek-flash", ...DEEPSEEK_FLASH },
	{ match: "deepseek/deepseek-v4-pro", ...DEEPSEEK_PRO },
	{ match: "deepseek/deepseek-v4-flash*", ...DEEPSEEK_FLASH },
];
