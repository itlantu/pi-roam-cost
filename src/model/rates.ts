// The currencies offered, their preset rates, and the rules every rate follows: three decimals, one US dollar's worth.

import { num, obj, oneOf } from "@earendil-works/pi-roam/v1";

/** The currencies offered, with the message key of each one's label. */
export const CURRENCIES = [
	{ code: "CNY", label: "cny" },
	{ code: "USD", label: "usd" },
	{ code: "EUR", label: "eur" },
	{ code: "JPY", label: "jpy" },
	{ code: "GBP", label: "gbp" },
	{ code: "HKD", label: "hkd" },
	{ code: "TWD", label: "twd" },
] as const;

/** A currency's code, e.g. CNY. */
export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

/** The schema of a currency code the plugin knows. */
export const CurrencyCodeSchema = oneOf("CNY", "USD", "EUR", "JPY", "GBP", "HKD", "TWD");

/** The rates used until the Pi's billing settings change them: units of each currency one US dollar is. */
export const PRESET_RATES: Readonly<Record<CurrencyCode, number>> = {
	CNY: 6.711,
	USD: 1,
	EUR: 0.936,
	JPY: 161.815,
	GBP: 0.784,
	HKD: 7.836,
	TWD: 33.099,
};

/** Units of each currency one US dollar is. */
export type RateMap = Readonly<Record<CurrencyCode, number>>;

/** The built-in rates, until the Pi's billing settings fetch or set others. */
export const DEFAULT_RATES: RateMap = PRESET_RATES;

/** One rate's schema: a positive number up to a billion. */
export const RateValueSchema = num({ min: 0.000001, max: 1_000_000_000 });

/** The schema of every currency's rate. */
export const RateMapSchema = obj({
	CNY: RateValueSchema,
	USD: RateValueSchema,
	EUR: RateValueSchema,
	JPY: RateValueSchema,
	GBP: RateValueSchema,
	HKD: RateValueSchema,
	TWD: RateValueSchema,
});

/** The rates' decimals: three places (7.123). */
export const RATE_DECIMALS = 3;

/** `value` rounded to the rates' three decimals. */
export function roundRate(value: number): number {
	const factor = 10 ** RATE_DECIMALS;
	return Math.round(value * factor) / factor;
}

/** `value` written with the rates' three decimals (7.200). */
export function formatRate(value: number): string {
	return value.toFixed(RATE_DECIMALS);
}
