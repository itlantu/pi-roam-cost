// The Pi's global billing thing as pages read it: the seeded billing thing at Global (Pi), live, or the built-in
// defaults while it isn't ready. Prices and rates are shared by everyone in the Pi.

import { idOf, PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { type Hold, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import { BILLING_READ, BillingKind } from "../model/billing.ts";
import { DEFAULT_PRICE_ENTRIES, type NativePriceEntry } from "../model/pricing.ts";
import { DEFAULT_RATES, type RateMap } from "../model/rates.ts";

/** The billing settings a page reads: the models' primary-currency prices, the shared rates and when they were fetched. */
export type BillingData = {
	readonly entries: readonly NativePriceEntry[];
	readonly rates: RateMap;
	readonly ratesUpdatedAt: number | null;
};

/** What a page uses while the billing thing isn't ready (or where the Pi holds none). */
export const DEFAULT_BILLING: BillingData = {
	entries: DEFAULT_PRICE_ENTRIES,
	rates: DEFAULT_RATES,
	ratesUpdatedAt: null,
};

/** The hold of the Pi's billing thing, reading its entries, rates and when they were fetched. */
export type BillingHold = Hold<typeof BillingKind.contract, typeof BILLING_READ>;

/** The Pi's billing thing, held for the page: the one living in Global. */
export function useBilling(): BillingHold {
	const listed = useThings(PI_WORKSPACE, { kind: BillingKind, from: "here" });
	const row = listed.kind === "ready" ? listed.rows[0] : undefined;
	return useThing(BillingKind, PI_WORKSPACE, row === undefined ? undefined : idOf(BillingKind, row), BILLING_READ);
}

/** The billing values `hold` answers, or the built-in defaults while it isn't ready. */
export function billingOf(hold: BillingHold): BillingData {
	return hold.kind === "ready" ? hold.held.data : DEFAULT_BILLING;
}
