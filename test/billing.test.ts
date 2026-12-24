// The global billing thing's stored value: version 1 migrates to version 2 by giving every price entry a `peak`
// setting, on for DeepSeek entries and off for the rest.
import assert from "node:assert/strict";
import { it } from "node:test";
import { migrateBillingValue } from "../src/model/billing.ts";

it("migrates version 1 billing values with peak on DeepSeek entries", () => {
	const old = {
		entries: [
			{ match: "deepseek/deepseek-flash", currency: "CNY", input: 2, output: 8, cacheRead: 0.04, cacheWrite: 0 },
			{ match: "acme/model", currency: "USD", input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
		],
		rates: { CNY: 7.1, USD: 1, EUR: 0.9, JPY: 150, GBP: 0.8, HKD: 7.8, TWD: 32 },
		ratesUpdatedAt: 123,
	};
	const next = migrateBillingValue(old, 1);
	assert.equal(next.entries[0]?.peak, true);
	assert.equal(next.entries[1]?.peak, false);
	assert.equal(next.rates.CNY, 7.1);
	assert.equal(next.ratesUpdatedAt, 123);
});
