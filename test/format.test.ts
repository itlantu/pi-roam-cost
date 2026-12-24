// The cost figure's formatting: currencies, the fallbacks it mirrors from the built-in figure, and the token equivalent.
import assert from "node:assert/strict";
import { it } from "node:test";
import { exactText, figureText, shortTokens, tokensText } from "../src/core/format.ts";
import { type CostSettings, DEFAULT_SETTINGS } from "../src/model/preferences.ts";
import { DEFAULT_RATES, formatRate, type RateMap, roundRate } from "../src/model/rates.ts";

function settings(patch: Partial<CostSettings>): CostSettings {
	return { ...DEFAULT_SETTINGS, ...patch };
}

function rates(patch: Partial<RateMap>): RateMap {
	return { ...DEFAULT_RATES, ...patch };
}

it("converts US dollars into yuan at the shared rate", () => {
	const yuan = settings({ currency: "CNY" });
	const r = rates({ CNY: 7.2 });
	assert.equal(figureText(0.17, yuan, r), "¥1.22");
	assert.equal(figureText(0, yuan, r), "¥0.00");
	assert.equal(figureText(0.001, yuan, r), "<¥0.01");
	assert.equal(figureText(50, yuan, r), "¥360");
	assert.equal(exactText(0.031, yuan, r), "¥0.22");
});

it("shows a currency with no cents (the yen) in whole units", () => {
	const yen = settings({ currency: "JPY" });
	const r = rates({ JPY: 155 });
	assert.equal(figureText(1, yen, r), "¥155");
	assert.equal(figureText(0.001, yen, r), "<¥1");
});

it("shows US dollars as the built-in figure does", () => {
	const dollars = settings({ currency: "USD" });
	assert.equal(figureText(0.17, dollars, DEFAULT_RATES), "$0.17");
	assert.equal(figureText(0.001, dollars, DEFAULT_RATES), "<$0.01");
	assert.equal(figureText(120, dollars, DEFAULT_RATES), "$120");
	assert.equal(exactText(0.031, dollars, DEFAULT_RATES), "$0.031");
});

it("rounds rates to three decimals", () => {
	assert.equal(roundRate(7.1234), 7.123);
	assert.equal(roundRate(7.1236), 7.124);
	assert.equal(roundRate(1), 1);
	assert.equal(formatRate(7.2), "7.200");
});

it("shows the token equivalent in tokens mode", () => {
	const tokens = settings({ mode: "tokens", tokensPerUsd: 1_000_000 });
	assert.equal(figureText(0.17, tokens, DEFAULT_RATES), tokensText(170_000));
	assert.equal(exactText(0.17, tokens, DEFAULT_RATES), tokensText(170_000));
	assert.ok(figureText(0.17, tokens, DEFAULT_RATES).endsWith(" tok"));
	assert.equal(tokensText(980), `${shortTokens(980)} tok`);
});
