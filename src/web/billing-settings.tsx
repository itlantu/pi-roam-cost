// The Pi's global billing settings thing ("Global settings → Billing settings"): the shared exchange rates (editable,
// or fetched from the internet on the server) and the models priced in their own primary currency (DeepSeek's Chinese
// official channel in yuan by default). Edited here by an Editor of the thing; everyone in the Pi reads it.

import { Stack } from "@earendil-works/elanor-react";
import {
	ActionRow,
	AddIcon,
	ErrorLine,
	InputRow,
	PickRow,
	RefreshIcon,
	RowHeading,
	RowList,
	RowNote,
	RowSheet,
	SettingsIcon,
	SwitchRow,
	type ThingSettingsProps,
	useAction,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useId, useState } from "react";
import { messages } from "../messages.ts";
import type { BILLING_READ, BillingKind } from "../model/billing.ts";
import type { NativePriceEntry } from "../model/pricing.ts";
import { CURRENCIES, type CurrencyCode, formatRate, type RateMap, roundRate } from "../model/rates.ts";
import styles from "./cost.module.css";

/** What the price editor edits: an entry's fields as text, and its index (`undefined`: a new one). */
type PriceDraft = {
	readonly index: number | undefined;
	readonly match: string;
	readonly currency: CurrencyCode;
	readonly input: string;
	readonly output: string;
	readonly cacheRead: string;
	readonly cacheWrite: string;
	readonly peak: boolean;
};

const NEW_PRICE: PriceDraft = {
	index: undefined,
	match: "",
	currency: "CNY",
	input: "",
	output: "",
	cacheRead: "",
	cacheWrite: "",
	peak: false,
};

function draftOf(entry: NativePriceEntry, index: number): PriceDraft {
	return {
		index,
		match: entry.match,
		currency: entry.currency,
		input: String(entry.input),
		output: String(entry.output),
		cacheRead: String(entry.cacheRead),
		cacheWrite: String(entry.cacheWrite),
		peak: entry.peak === true,
	};
}

/** The entry `draft` describes, or `undefined` when the key or a number is unusable. */
function parseDraft(draft: PriceDraft): NativePriceEntry | undefined {
	const match = draft.match.trim();
	if (match === "" || match.length > 200) return undefined;
	const numbers = [draft.input, draft.output, draft.cacheRead, draft.cacheWrite].map((text) => {
		const trimmed = text.trim();
		return trimmed === "" ? 0 : Number(trimmed);
	});
	if (numbers.some((value) => !Number.isFinite(value) || value < 0 || value > 1_000_000_000)) return undefined;
	const [input, output, cacheRead, cacheWrite] = numbers as [number, number, number, number];
	return { match, currency: draft.currency, input, output, cacheRead, cacheWrite, peak: draft.peak };
}

/** The currencies whose rate can be edited by hand (one US dollar is always one dollar). */
const EDITABLE_RATES = ["CNY", "EUR", "JPY", "GBP", "HKD", "TWD"] as const;
type EditableRate = (typeof EDITABLE_RATES)[number];

/** The rates editor's fields as text. */
type RatesDraft = Readonly<Record<EditableRate, string>>;

function ratesDraftOf(rates: RateMap): RatesDraft {
	return {
		CNY: formatRate(rates.CNY),
		EUR: formatRate(rates.EUR),
		JPY: formatRate(rates.JPY),
		GBP: formatRate(rates.GBP),
		HKD: formatRate(rates.HKD),
		TWD: formatRate(rates.TWD),
	};
}

/** The rates `draft` describes (USD fixed at 1), or `undefined` when a number is unusable. */
function parseRatesDraft(draft: RatesDraft, rates: RateMap): RateMap | undefined {
	const next: Record<CurrencyCode, number> = { ...rates, USD: 1 };
	for (const code of EDITABLE_RATES) {
		const parsed = Number(draft[code].trim());
		if (draft[code].trim() === "" || !Number.isFinite(parsed) || parsed <= 0 || parsed > 1_000_000_000)
			return undefined;
		next[code] = roundRate(parsed);
	}
	return next;
}

/** The billing thing's Settings part: shared rates and the models' primary-currency prices. */
export function BillingSettings({ held, readOnly }: ThingSettingsProps<typeof BillingKind, typeof BILLING_READ>) {
	const { t } = useMessages(messages);
	const { entries, rates, ratesUpdatedAt } = held.data;
	const edit = readOnly ? undefined : held.can.edit;
	const entriesAction = useAction(held);
	const ratesAction = useAction(held);
	const refreshAction = useAction(held);
	const [priceDraft, setPriceDraft] = useState<PriceDraft | undefined>(undefined);
	const [priceError, setPriceError] = useState<string | undefined>(undefined);
	const [ratesDraft, setRatesDraft] = useState<RatesDraft | undefined>(undefined);
	const [ratesError, setRatesError] = useState<string | undefined>(undefined);
	const matchId = useId();
	const matchHintId = useId();
	const refresh = () => {
		if (edit === undefined) return;
		void refreshAction.run((ctx) => edit.refreshRates(ctx));
	};
	const savePrice = () => {
		if (priceDraft === undefined || edit === undefined) return;
		const parsed = parseDraft(priceDraft);
		if (parsed === undefined) {
			setPriceError(t("priceInvalid"));
			return;
		}
		setPriceError(undefined);
		const index = priceDraft.index;
		void entriesAction.run(async (ctx) => {
			const next = [...entries];
			if (index === undefined) next.push(parsed);
			else next[index] = parsed;
			await edit.setEntries({ entries: next }, ctx);
			setPriceDraft(undefined);
		});
	};
	const removePrice = () => {
		if (priceDraft?.index === undefined || edit === undefined) return;
		const index = priceDraft.index;
		void entriesAction.run(async (ctx) => {
			await edit.setEntries({ entries: entries.filter((_, at) => at !== index) }, ctx);
			setPriceDraft(undefined);
		});
	};
	const saveRates = () => {
		if (ratesDraft === undefined || edit === undefined) return;
		const parsed = parseRatesDraft(ratesDraft, rates);
		if (parsed === undefined) {
			setRatesError(t("ratesInvalid"));
			return;
		}
		setRatesError(undefined);
		void ratesAction.run(async (ctx) => {
			await edit.setRates({ rates: parsed }, ctx);
			setRatesDraft(undefined);
		});
	};
	const rateList = CURRENCIES.filter(({ code }) => code !== "USD")
		.map(({ code }) => `${code} ${formatRate(rates[code])}`)
		.join(" · ");
	return (
		<Stack data-cost-billing="" gap="xxSmall">
			<RowHeading>{t("ratesHeading")}</RowHeading>
			<RowList>
				<ValueRow
					data={{ "data-cost-rate-summary": "" }}
					description={t("ratesPerDollar", rateList)}
					label={t("ratesCurrent")}
					{...(edit === undefined
						? {}
						: {
								onChoose: () => {
									setRatesError(undefined);
									setRatesDraft(ratesDraftOf(rates));
								},
							})}
				/>
				{edit === undefined ? null : (
					<ActionRow
						data={{ "data-cost-update-rates": "" }}
						disabled={refreshAction.pending}
						Icon={RefreshIcon}
						label={t("updateRates")}
						onChoose={refresh}
					/>
				)}
			</RowList>
			<ErrorLine text={refreshAction.error} />
			<RowNote data={{ "data-cost-rates-status": "" }}>
				{ratesUpdatedAt === null ? t("ratesNever") : t("ratesUpdated", new Date(ratesUpdatedAt).toLocaleString())}
			</RowNote>
			<RowHeading>{t("pricesHeading")}</RowHeading>
			<RowList>
				{entries.map((entry, index) => (
					<ValueRow
						data={{ "data-cost-price": entry.match }}
						description={t(
							"priceValue",
							entry.currency,
							String(entry.input),
							String(entry.output),
							String(entry.cacheRead),
							String(entry.cacheWrite),
						)}
						key={`${entry.match}-${index}`}
						label={entry.match}
						{...(edit === undefined
							? {}
							: {
									onChoose: () => {
										setPriceError(undefined);
										setPriceDraft(draftOf(entry, index));
									},
								})}
					/>
				))}
				{edit === undefined ? null : (
					<ActionRow
						data={{ "data-cost-price-add": "" }}
						Icon={AddIcon}
						label={t("addPrice")}
						onChoose={() => {
							setPriceError(undefined);
							setPriceDraft({ ...NEW_PRICE });
						}}
					/>
				)}
			</RowList>
			<RowNote data={{ "data-cost-prices-note": "" }}>{t("pricesNote")}</RowNote>
			<ErrorLine text={entriesAction.error} />
			{priceDraft === undefined ? null : (
				<RowSheet
					data={{ "data-cost-price-sheet": "" }}
					Icon={SettingsIcon}
					line={t("billingTitle")}
					onClose={() => setPriceDraft(undefined)}
					title={priceDraft.match === "" ? t("addPrice") : priceDraft.match}
				>
					{() => (
						<div className={styles.editor}>
							<div className={styles.field}>
								<label className={styles.fieldLabel} htmlFor={matchId}>
									{t("priceMatch")}
								</label>
								<input
									aria-describedby={matchHintId}
									autoComplete="off"
									className={styles.fieldInput}
									data-cost-price-match=""
									id={matchId}
									onChange={(event) => setPriceDraft({ ...priceDraft, match: event.currentTarget.value })}
									spellCheck={false}
									value={priceDraft.match}
								/>
								<p className={styles.fieldHint} id={matchHintId}>
									{t("priceMatchHint")}
								</p>
							</div>
							<RowList>
								<PickRow
									data={{ "data-cost-price-currency": "" }}
									label={t("priceCurrency")}
									onPick={(currency: CurrencyCode) => setPriceDraft({ ...priceDraft, currency })}
									options={CURRENCIES.map(({ code, label }) => ({ value: code, label: t(label) }))}
									value={priceDraft.currency}
								/>
								<InputRow
									data={{ "data-cost-price-input": "" }}
									label={t("costInput")}
									onChange={(input) => setPriceDraft({ ...priceDraft, input })}
									value={priceDraft.input}
								/>
								<InputRow
									data={{ "data-cost-price-output": "" }}
									label={t("costOutput")}
									onChange={(output) => setPriceDraft({ ...priceDraft, output })}
									value={priceDraft.output}
								/>
								<InputRow
									data={{ "data-cost-price-cache-read": "" }}
									label={t("costCacheRead")}
									onChange={(cacheRead) => setPriceDraft({ ...priceDraft, cacheRead })}
									value={priceDraft.cacheRead}
								/>
								<InputRow
									data={{ "data-cost-price-cache-write": "" }}
									label={t("costCacheWrite")}
									onChange={(cacheWrite) => setPriceDraft({ ...priceDraft, cacheWrite })}
									value={priceDraft.cacheWrite}
								/>
								<SwitchRow
									checked={priceDraft.peak}
									data={{ "data-cost-price-peak": "" }}
									description={t("pricePeakLine")}
									label={t("pricePeakLabel")}
									onChange={(peak) => setPriceDraft({ ...priceDraft, peak })}
								/>
							</RowList>
							<RowNote>{t("pricePerMillion")}</RowNote>
							{priceError === undefined ? null : <ErrorLine text={priceError} />}
							<RowList>
								<ActionRow
									data={{ "data-cost-price-save": "" }}
									disabled={entriesAction.pending}
									label={t("priceSave")}
									onChoose={savePrice}
								/>
								{priceDraft.index === undefined ? null : (
									<ActionRow
										danger
										data={{ "data-cost-price-delete": "" }}
										disabled={entriesAction.pending}
										label={t("priceDelete")}
										onChoose={removePrice}
									/>
								)}
							</RowList>
							<ErrorLine text={entriesAction.error} />
						</div>
					)}
				</RowSheet>
			)}
			{ratesDraft === undefined ? null : (
				<RowSheet
					data={{ "data-cost-rates-sheet": "" }}
					Icon={SettingsIcon}
					line={t("billingTitle")}
					onClose={() => setRatesDraft(undefined)}
					title={t("ratesEditTitle")}
				>
					{() => (
						<div className={styles.editor}>
							<RowList>
								{EDITABLE_RATES.map((code) => (
									<InputRow
										data={{ "data-cost-rate-input": code }}
										key={code}
										label={code}
										onChange={(text) => setRatesDraft({ ...ratesDraft, [code]: text })}
										value={ratesDraft[code]}
									/>
								))}
							</RowList>
							<RowNote>{t("ratesEditNote")}</RowNote>
							{ratesError === undefined ? null : <ErrorLine text={ratesError} />}
							<RowList>
								<ActionRow
									data={{ "data-cost-rates-save": "" }}
									disabled={ratesAction.pending}
									label={t("priceSave")}
									onChoose={saveRates}
								/>
							</RowList>
							<ErrorLine text={ratesAction.error} />
						</div>
					)}
				</RowSheet>
			)}
		</Stack>
	);
}
