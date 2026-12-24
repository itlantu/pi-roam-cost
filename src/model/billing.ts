// The Pi's global billing configuration: one thing of the kind in Pi (seeded when the kind registers), holding the
// models priced in their own primary currency and the shared exchange rates, edited in its Settings face by an Editor.

import { editor, type JsonValue, method, nul, num, obj, opt, union, viewer } from "@earendil-works/pi-roam/v1";
import { messages } from "../messages.ts";
import { piRoamCostPlugin } from "../plugin.ts";
import { DEFAULT_PRICE_ENTRIES, isDeepSeekMatch, PriceEntriesSchema } from "./pricing.ts";
import { CURRENCIES, type CurrencyCode, DEFAULT_RATES, RateMapSchema } from "./rates.ts";

/** When the rates were last fetched from the internet (`null`: the presets, or manually set). */
export const RatesUpdatedSchema = union([num(), nul()]);

/** The global billing thing's state. */
export const BillingKind = piRoamCostPlugin.thing("billing", {
	version: 1,
	state: {
		entries: PriceEntriesSchema,
		rates: RateMapSchema,
		ratesUpdatedAt: RatesUpdatedSchema,
	},
	methods: {
		/** Replaces the models' primary-currency price entries. */
		setEntries: method(obj({ entries: PriceEntriesSchema })),
		/** Replaces the exchange rates (1 USD in each currency); `ratesUpdatedAt` goes back to null. */
		setRates: method(obj({ rates: RateMapSchema })),
		/** Fetches the current rates from the internet on the server, rounded to three decimals. */
		refreshRates: method(),
	},
	ticks: {
		read: {
			label: messages.message("billingRead"),
			gives: ["entries", "rates", "ratesUpdatedAt"],
			atLeast: viewer,
		},
		edit: {
			label: messages.message("billingEdit"),
			for: "people",
			gives: ["read", "setEntries", "setRates", "refreshRates"],
			atLeast: editor,
		},
	},
	input: obj({ entries: opt(PriceEntriesSchema), rates: opt(RateMapSchema) }),
	seed: { name: "Billing settings", input: {} },
});

/** The state members the settings part and the pages read. */
export const BILLING_READ = ["entries", "rates", "ratesUpdatedAt"] as const;

/** The billing thing's value shape (version 2: every price entry has a `peak` setting). */
export type BillingValue = {
	entries: Array<{
		match: string;
		currency: CurrencyCode;
		input: number;
		output: number;
		cacheRead: number;
		cacheWrite: number;
		peak?: boolean;
	}>;
	rates: Record<CurrencyCode, number>;
	ratesUpdatedAt: number | null;
};

/** A non-negative number in `value`, else `fallback`. */
function numberOf(value: unknown, fallback: number): number {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
}

/** A new billing thing's value: the DeepSeek defaults with peak/off-peak on, and preset rates. */
export function seedBillingValue(): BillingValue {
	return {
		entries: DEFAULT_PRICE_ENTRIES.map((entry) => ({ ...entry })),
		rates: { ...DEFAULT_RATES },
		ratesUpdatedAt: null,
	};
}

/** Version 1 → 2: every price entry gets `peak`, on for DeepSeek entries, off for the rest. */
export function migrateBillingValue(old: JsonValue, from: number): BillingValue {
	if (from !== 1 || typeof old !== "object" || old === null || Array.isArray(old)) return seedBillingValue();
	const value = old as Record<string, JsonValue>;
	const entries: BillingValue["entries"] = Array.isArray(value.entries)
		? value.entries.map((raw) => {
				const row =
					typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, JsonValue>) : {};
				const match = typeof row.match === "string" ? row.match : "";
				const currency = CURRENCIES.find(({ code }) => code === row.currency)?.code ?? "CNY";
				return {
					match,
					currency,
					input: numberOf(row.input, 0),
					output: numberOf(row.output, 0),
					cacheRead: numberOf(row.cacheRead, 0),
					cacheWrite: numberOf(row.cacheWrite, 0),
					peak: typeof row.peak === "boolean" ? row.peak : isDeepSeekMatch(match),
				};
			})
		: DEFAULT_PRICE_ENTRIES.map((entry) => ({ ...entry }));
	const rates: Record<CurrencyCode, number> = { ...DEFAULT_RATES };
	if (typeof value.rates === "object" && value.rates !== null && !Array.isArray(value.rates)) {
		const stored = value.rates as Record<string, JsonValue>;
		for (const { code } of CURRENCIES) {
			const rate = stored[code];
			if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) rates[code] = rate;
		}
	}
	return {
		entries,
		rates,
		ratesUpdatedAt: typeof value.ratesUpdatedAt === "number" ? value.ratesUpdatedAt : null,
	};
}
