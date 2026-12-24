// The server facet: the Pi's global billing thing (its models' primary-currency prices and the shared exchange rates)
// and the refresh that fetches the rates from the internet on the server, once for everyone.

import { type Context, defineFacet, invalid, obj } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { messages } from "./messages.ts";
import { BillingKind, migrateBillingValue, RatesUpdatedSchema, seedBillingValue } from "./model/billing.ts";
import { isDeepSeekMatch, PriceEntriesSchema } from "./model/pricing.ts";
import { CURRENCIES, type CurrencyCode, RateMapSchema, roundRate } from "./model/rates.ts";
import { piRoamCostPlugin } from "./plugin.ts";

/** The billing thing's values, stored as a value per thing: its prices, rates and when the rates were fetched. */
const BillingValues = piRoamCostPlugin.thingValue(BillingKind, "values", {
	version: 2,
	schema: obj({ entries: PriceEntriesSchema, rates: RateMapSchema, ratesUpdatedAt: RatesUpdatedSchema }),
	empty: seedBillingValue(),
	migrate: migrateBillingValue,
});

/** The free sources of rates, tried in this order; each answers `{ rates: { <code>: number } }`, USD as its base. */
const SOURCES = [
	{ name: "open.er-api.com", url: "https://open.er-api.com/v6/latest/USD" },
	{ name: "frankfurter.app", url: "https://api.frankfurter.app/latest?from=USD" },
] as const;

/** Its longest wait per source. */
const TIMEOUT_MS = 8_000;

/** The `rates` object of a source's JSON answer, when it has one. */
function ratesOf(json: unknown): Record<string, unknown> | undefined {
	if (typeof json !== "object" || json === null) return undefined;
	const rates = (json as { readonly rates?: unknown }).rates;
	return typeof rates === "object" && rates !== null ? (rates as Record<string, unknown>) : undefined;
}

/** The rows of one source's `rates` our currencies read, each rounded to three decimals. */
function picked(rates: Record<string, unknown>): Partial<Record<CurrencyCode, number>> {
	const found: Partial<Record<CurrencyCode, number>> = {};
	for (const { code } of CURRENCIES) {
		const value = rates[code];
		if (typeof value === "number" && Number.isFinite(value) && value > 0) found[code] = roundRate(value);
	}
	return found;
}

/** Asks each source in turn for the rates; throws a refusal with the reader's words when none answers. */
async function fetchRates(ctx: Context): Promise<Partial<Record<CurrencyCode, number>>> {
	const timeout = AbortSignal.timeout(TIMEOUT_MS);
	const signal = ctx.abortSignal === undefined ? timeout : AbortSignal.any([ctx.abortSignal, timeout]);
	for (const source of SOURCES) {
		try {
			const response = await fetch(source.url, { headers: { accept: "application/json" }, signal });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const rates = ratesOf(await response.json());
			if (rates === undefined) throw new Error("no rates in the answer");
			const found = picked(rates);
			if (Object.keys(found).length > 0) return found;
		} catch {
			// The server's context gone: nothing waits for another source.
			if (ctx.abortSignal?.aborted === true) break;
		}
	}
	throw invalid("args", "cost: exchange rates unavailable", { message: messages.message("updateFailed") });
}

export default defineFacet((host) => {
	thingServer(host, BillingKind, {
		values: [BillingValues],
		implement: ({ thing, self }) => {
			const values = BillingValues.at(self, thing);
			return {
				entries: () => self.derive([values.value], ([value]) => value.entries),
				rates: () => self.derive([values.value], ([value]) => value.rates),
				ratesUpdatedAt: () => self.derive([values.value], ([value]) => value.ratesUpdatedAt),
				setEntries: async ({ entries }, ctx) => {
					await values.update((current) => {
						current.entries = entries.map((entry) => ({ ...entry }));
						return current;
					}, ctx);
					return null;
				},
				setRates: async ({ rates }, ctx) => {
					await values.update((current) => {
						current.rates = { ...rates };
						current.ratesUpdatedAt = null;
						return current;
					}, ctx);
					return null;
				},
				refreshRates: async (ctx) => {
					const found = await fetchRates(ctx);
					await values.update((current) => {
						const rates: Record<CurrencyCode, number> = { ...current.rates };
						for (const { code } of CURRENCIES) {
							const value = found[code];
							if (typeof value === "number") rates[code] = value;
						}
						current.rates = rates;
						current.ratesUpdatedAt = Date.now();
						return current;
					}, ctx);
					return null;
				},
			};
		},
		making: async ({ thing, input }, ctx) => {
			await BillingValues.start(
				thing,
				{
					entries:
						input.entries?.map((entry) => ({
							...entry,
							peak: entry.peak ?? isDeepSeekMatch(entry.match),
						})) ?? seedBillingValue().entries,
					rates: input.rates === undefined ? seedBillingValue().rates : { ...input.rates },
					ratesUpdatedAt: null,
				},
				ctx,
			);
		},
	});
});
