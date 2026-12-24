// The Pi's global billing configuration: one thing of the kind in Pi (seeded when the kind registers), holding the
// models priced in their own primary currency and the shared exchange rates, edited in its Settings face by an Editor.

import { editor, method, nul, num, obj, opt, union, viewer } from "@earendil-works/pi-roam/v1";
import { messages } from "../messages.ts";
import { piRoamCostPlugin } from "../plugin.ts";
import { PriceEntriesSchema } from "./pricing.ts";
import { RateMapSchema } from "./rates.ts";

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
