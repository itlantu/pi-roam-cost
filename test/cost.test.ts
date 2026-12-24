// The conversation's cost: primary-currency prices by tokens (DeepSeek's yuan list), dollar fallback, and the newest
// answer's cost.
import assert from "node:assert/strict";
import { it } from "node:test";
import { type Ledger, lastAnswerCost, ledgerCost, matchEntry } from "../src/core/cost.ts";
import { figureAmount, tokensText } from "../src/core/format.ts";
import { beijingDate, isPeakTime, OFF_PEAK_FACTOR } from "../src/core/schedule.ts";
import { type CostSettings, DEFAULT_SETTINGS } from "../src/model/preferences.ts";
import { DEFAULT_PRICE_ENTRIES } from "../src/model/pricing.ts";
import { DEFAULT_RATES, type RateMap } from "../src/model/rates.ts";

function settings(patch: Partial<CostSettings>): CostSettings {
	return { ...DEFAULT_SETTINGS, ...patch };
}

function rates(patch: Partial<RateMap>): RateMap {
	return { ...DEFAULT_RATES, ...patch };
}

function close(actual: number, expected: number): void {
	assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);
}

/** A moment in Beijing time (UTC+8), as Unix milliseconds. */
function bj(year: number, month: number, day: number, hour: number, minute = 0): number {
	return Date.UTC(year, month - 1, day, hour - 8, minute);
}

/** DeepSeek Flash's yuan usage: 0.5M input, 0.1M output, 2M cache reads = ¥1.88. */
const FLASH_LEDGER: Ledger = {
	models: {
		"deepseek/deepseek-flash": {
			input: 500_000,
			output: 100_000,
			cacheRead: 2_000_000,
			cacheWrite: 0,
			totalTokens: 2_600_000,
			// What the US dollar catalog would have said; the yuan price ignores it.
			cost: { input: 0.15, output: 0.12, cacheRead: 0.012, cacheWrite: 0, total: 0.282 },
		},
	},
	tools: {},
};

it("prices a matching model from its tokens in its own currency", () => {
	const yuan = settings({ currency: "CNY" });
	// The shared dollar rate does not touch a yuan-priced model shown in yuan.
	const { amounts, tokens } = ledgerCost(FLASH_LEDGER, [], DEFAULT_PRICE_ENTRIES, yuan, rates({ CNY: 7.2 }));
	assert.equal(tokens, 2_600_000);
	close(amounts.input, 1);
	close(amounts.output, 0.8);
	close(amounts.cacheRead, 0.08);
	close(amounts.total, 1.88);
	assert.equal(figureAmount(amounts.total, yuan), "¥1.88");
});

it("converts a primary-currency model through the shared rates for another display currency", () => {
	const dollars = settings({ currency: "USD" });
	const { amounts } = ledgerCost(FLASH_LEDGER, [], DEFAULT_PRICE_ENTRIES, dollars, DEFAULT_RATES);
	close(amounts.total, 1.88 / 6.711);
	assert.equal(figureAmount(amounts.total, dollars), "$0.28");
	const tokens = settings({ mode: "tokens" });
	const inTokens = ledgerCost(FLASH_LEDGER, [], DEFAULT_PRICE_ENTRIES, tokens, DEFAULT_RATES);
	const expected = (1.88 / 6.711) * 1_000_000;
	close(inTokens.amounts.total, expected);
	assert.equal(figureAmount(inTokens.amounts.total, tokens), tokensText(expected));
});

it("keeps the dollar catalog for unmatched models and tools", () => {
	const yuan = settings({ currency: "CNY" });
	const mixed: Ledger = {
		models: {
			...FLASH_LEDGER.models,
			"acme/other": { cost: { input: 0.05, output: 0.09, cacheRead: 0.02, cacheWrite: 0.01, total: 0.17 } },
		},
		tools: { search: { cost: { input: 0.01, output: 0, cacheRead: 0, cacheWrite: 0, total: 0.01 } } },
	};
	const { amounts } = ledgerCost(mixed, [], DEFAULT_PRICE_ENTRIES, yuan, DEFAULT_RATES);
	close(amounts.total, 1.88 + 0.18 * 6.711);
	assert.equal(figureAmount(amounts.total, yuan), "¥3.09");
});

it("matches wildcard keys", () => {
	const entry = matchEntry(DEFAULT_PRICE_ENTRIES, "deepseek/deepseek-v4-flash-vision-exp");
	assert.equal(entry?.match, "deepseek/deepseek-v4-flash*");
	assert.equal(matchEntry(DEFAULT_PRICE_ENTRIES, "deepseek/deepseek-v4-pro")?.currency, "CNY");
	assert.equal(matchEntry(DEFAULT_PRICE_ENTRIES, "deepseek/deepseek-v4-pro-max"), undefined);
});

it("knows DeepSeek's peak hours in Beijing time", () => {
	// Monday 2026-12-21: peak 09:00-12:00 and 14:00-18:00, off at lunch and from 18:00.
	assert.equal(isPeakTime(bj(2026, 12, 21, 9)), true);
	assert.equal(isPeakTime(bj(2026, 12, 21, 11, 59)), true);
	assert.equal(isPeakTime(bj(2026, 12, 21, 12)), false);
	assert.equal(isPeakTime(bj(2026, 12, 21, 14)), true);
	assert.equal(isPeakTime(bj(2026, 12, 21, 18)), false);
	// Weekends are off-peak, even a make-up working Saturday (2026-02-14).
	assert.equal(isPeakTime(bj(2026, 12, 19, 10)), false);
	assert.equal(isPeakTime(bj(2026, 2, 14, 10)), false);
	// A Chinese statutory holiday (2026 National Day, Thursday 2026-10-01) is off-peak all day.
	assert.equal(isPeakTime(bj(2026, 10, 1, 10)), false);
	assert.equal(beijingDate(bj(2026, 12, 21, 10)), "2026-12-21");
	assert.equal(OFF_PEAK_FACTOR, 0.5);
});

it("prices loaded DeepSeek requests at their own peak or off-peak time, the rest at peak", () => {
	const yuan = settings({ currency: "CNY" });
	const ledger: Ledger = {
		models: {
			"deepseek/deepseek-flash": {
				input: 1_000_000,
				output: 0,
				cacheRead: 0,
				cacheWrite: 0,
				totalTokens: 1_000_000,
				cost: { input: 0.3, output: 0, cacheRead: 0, cacheWrite: 0, total: 0.3 },
			},
		},
		tools: {},
	};
	const message = (timestamp: number) => [
		{
			kind: "entry",
			entry: {
				model: [
					{
						role: "assistant",
						provider: "deepseek",
						model: "deepseek-flash",
						timestamp,
						usage: { input: 400_000, output: 0, cacheRead: 0, cacheWrite: 0 },
					},
				],
			},
		},
	];
	// Loaded 0.4M at off-peak (× 2 × 0.5 = ¥0.4) + 0.6M unpriced remainder at peak (× 2 = ¥1.2) = ¥1.6.
	const offPeak = ledgerCost(ledger, message(bj(2026, 12, 21, 20)), DEFAULT_PRICE_ENTRIES, yuan, DEFAULT_RATES);
	close(offPeak.amounts.total, 1.6);
	// Loaded at peak (× 2 = ¥0.8) + remainder ¥1.2 = ¥2.0.
	const peak = ledgerCost(ledger, message(bj(2026, 12, 21, 10)), DEFAULT_PRICE_ENTRIES, yuan, DEFAULT_RATES);
	close(peak.amounts.total, 2);
});

it("keeps an entry flat when peak/off-peak is off", () => {
	const yuan = settings({ currency: "CNY" });
	const flat = DEFAULT_PRICE_ENTRIES.map((entry) => ({ ...entry, peak: false }));
	const ledger: Ledger = {
		models: {
			"deepseek/deepseek-flash": {
				input: 1_000_000,
				output: 0,
				cacheRead: 0,
				cacheWrite: 0,
				totalTokens: 1_000_000,
				cost: { input: 0.3, output: 0, cacheRead: 0, cacheWrite: 0, total: 0.3 },
			},
		},
		tools: {},
	};
	const items = [
		{
			kind: "entry",
			entry: {
				model: [
					{
						role: "assistant",
						provider: "deepseek",
						model: "deepseek-flash",
						timestamp: bj(2026, 12, 21, 20),
						usage: { input: 400_000, output: 0, cacheRead: 0, cacheWrite: 0 },
					},
				],
			},
		},
	];
	const { amounts } = ledgerCost(ledger, items, flat, yuan, DEFAULT_RATES);
	// Off-peak time and no loaded remainder discount: 1M tokens × ¥2 = ¥2.
	close(amounts.total, 2);
});

it("prices the newest answer in its own primary currency", () => {
	const items = [
		{
			kind: "entry",
			entry: {
				model: [
					{
						role: "assistant",
						provider: "deepseek",
						model: "deepseek-flash",
						usage: { input: 1000, output: 200, cacheRead: 5000, cacheWrite: 0, cost: { total: 0.05 } },
					},
				],
			},
		},
	];
	const yuan = settings({ currency: "CNY" });
	const last = lastAnswerCost(items, DEFAULT_PRICE_ENTRIES, yuan, DEFAULT_RATES);
	// 1000 × 2 + 200 × 8 + 5000 × 0.04, per million: ¥0.0038.
	close(last ?? Number.NaN, 0.0038);
	const dollars = settings({ currency: "USD" });
	close(lastAnswerCost(items, DEFAULT_PRICE_ENTRIES, dollars, DEFAULT_RATES) ?? Number.NaN, 0.0038 / 6.711);
	// An off-peak request costs half.
	const offPeakItems = [
		{
			kind: "entry",
			entry: {
				model: [
					{
						role: "assistant",
						provider: "deepseek",
						model: "deepseek-flash",
						timestamp: bj(2026, 12, 21, 20),
						usage: { input: 1000, output: 200, cacheRead: 5000, cacheWrite: 0 },
					},
				],
			},
		},
	];
	close(lastAnswerCost(offPeakItems, DEFAULT_PRICE_ENTRIES, yuan, DEFAULT_RATES) ?? Number.NaN, 0.0019);
});
