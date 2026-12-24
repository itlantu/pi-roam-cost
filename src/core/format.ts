// Formatting a cost already in the display unit (a currency or tokens), and from US dollars for the preview.

import { formatNumber } from "@earendil-works/pi-roam/v1";
import { messages } from "../messages.ts";
import type { CostSettings } from "../model/preferences.ts";
import type { RateMap } from "../model/rates.ts";
import { converterFor } from "./cost.ts";

/** Compact token counts, as the built-in figures show them (9.3K, 128K, 1.1M). */
const TOKENS: Intl.NumberFormatOptions = {
	notation: "compact",
	maximumFractionDigits: 1,
	maximumSignificantDigits: 3,
	roundingPriority: "lessPrecision",
};
/** Whole units, once the figure passes 99.995. */
const WHOLE: Intl.NumberFormatOptions = { maximumFractionDigits: 0 };
/** Compact units, from a thousand. */
const COMPACT: Intl.NumberFormatOptions = { notation: "compact", maximumFractionDigits: 1 };
/** A small amount with two significant digits (0.031). */
const SMALL: Intl.NumberFormatOptions = { maximumSignificantDigits: 2 };

/** `amount` in `currency`, in the reader's language, with the currency's narrow symbol (¥, $, €). */
function money(amount: number, currency: string, options: Intl.NumberFormatOptions): string {
	return formatNumber(amount, {
		style: "currency",
		currency,
		currencyDisplay: "narrowSymbol",
		...options,
	});
}

/** `tokens` as the built-in context figure shows a count: 980, 170K, 1.2M. */
export function shortTokens(tokens: number): string {
	return formatNumber(tokens, TOKENS);
}

/** `tokens` with the token unit, for the footer and the popover's token rows. */
export function tokensText(tokens: number): string {
	return `${shortTokens(tokens)} ${messages("tok")}`;
}

/** What `usd` is in the display unit: tokens at the rate, else the currency, converted with the shared rates. */
function amountOf(usd: number, settings: CostSettings, rates: RateMap): number {
	return converterFor(settings, rates)(usd, "USD");
}

/** The exact figure of a popover row, from an amount already in the display unit. */
export function exactAmount(amount: number, settings: CostSettings): string {
	if (settings.mode === "tokens") return tokensText(amount);
	if (amount === 0 || amount >= 1) return money(amount, settings.currency, { maximumFractionDigits: 2 });
	return money(amount, settings.currency, SMALL);
}

/** The exact figure of a popover row from US dollars. */
export function exactText(usd: number, settings: CostSettings, rates: RateMap): string {
	return exactAmount(amountOf(usd, settings, rates), settings);
}

/**
 * The footer's short figure from an amount already in the display unit, mirroring the built-in cost figure's thresholds:
 * below a cent "<¥0.01", cents through 99.995, whole units through 999, compact from a thousand (or the tokens).
 */
export function figureAmount(amount: number, settings: CostSettings): string {
	if (settings.mode === "tokens") return tokensText(amount);
	// A currency with no cents (the yen) shows whole units, so its least figure is one unit.
	const least = settings.currency === "JPY" ? 1 : 0.01;
	if (amount > 0 && amount < least) return messages("costLessThan", money(least, settings.currency, {}));
	if (amount < 99.995) return money(amount, settings.currency, {});
	if (amount < 1000) return money(amount, settings.currency, WHOLE);
	return money(amount, settings.currency, COMPACT);
}

/** The footer's short figure from US dollars (the settings section's preview). */
export function figureText(usd: number, settings: CostSettings, rates: RateMap): string {
	return figureAmount(amountOf(usd, settings, rates), settings);
}
