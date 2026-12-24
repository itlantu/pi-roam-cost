// The person's display preferences (how they see costs: a currency or tokens). Prices and exchange rates live in the
// Pi's global billing thing, not here.

import { num, obj, oneOf } from "@earendil-works/pi-roam/v1";
import { piRoamCostPlugin } from "../plugin.ts";
import { CURRENCIES, type CurrencyCode, CurrencyCodeSchema } from "./rates.ts";

/** Money in a currency, or the cost's token equivalent. */
export type CostMode = "currency" | "tokens";

/** What the person chose. */
export type CostSettings = {
	readonly mode: CostMode;
	readonly currency: CurrencyCode;
	/** Tokens one US dollar is, in tokens mode. */
	readonly tokensPerUsd: number;
};

/** What the person starts with: yuan, and a million tokens a dollar in tokens mode. */
export const DEFAULT_SETTINGS: CostSettings = {
	mode: "currency",
	currency: "CNY",
	tokensPerUsd: 1_000_000,
};

/** A currency code among those the plugin knows. */
function currencyOf(value: unknown): CurrencyCode | undefined {
	return CURRENCIES.find((currency) => currency.code === value)?.code;
}

/** The person's display settings, for all of their pages. */
export const CostDisplay = piRoamCostPlugin.preference<CostSettings>("settings", {
	version: 2,
	schema: obj({
		mode: oneOf("currency", "tokens"),
		currency: CurrencyCodeSchema,
		tokensPerUsd: num({ min: 1, max: 1_000_000_000_000 }),
	}),
	default: DEFAULT_SETTINGS,
	// Version 1 also held a personal rate (now shared in the Pi's billing settings): keep the rest.
	migrate: (old, from) => {
		if (from !== 1 || typeof old !== "object" || old === null) return DEFAULT_SETTINGS;
		const row = old as { readonly mode?: unknown; readonly currency?: unknown; readonly tokensPerUsd?: unknown };
		return {
			mode: row.mode === "tokens" || row.mode === "currency" ? row.mode : DEFAULT_SETTINGS.mode,
			currency: currencyOf(row.currency) ?? DEFAULT_SETTINGS.currency,
			tokensPerUsd: typeof row.tokensPerUsd === "number" ? row.tokensPerUsd : DEFAULT_SETTINGS.tokensPerUsd,
		};
	},
});
