// The person's settings section ("Your settings → Currency and costs"): how they see costs (money in a currency, or
// tokens). Prices and exchange rates are shared in the Pi's global billing settings ("Global settings → Billing
// settings"); this section only shows the shared rate their display currency uses.

import {
	ErrorLine,
	InputRow,
	RowHeading,
	RowList,
	RowNote,
	useAction,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { PreferenceChoice, usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useEffect, useState } from "react";
import { figureText } from "../core/format.ts";
import { messages } from "../messages.ts";
import { CostDisplay, type CostMode, type CostSettings } from "../model/preferences.ts";
import { CURRENCIES, type CurrencyCode, formatRate } from "../model/rates.ts";
import { billingOf, useBilling } from "./billing.ts";
import styles from "./cost.module.css";

/** The settings section's pane. */
export function CostSettingsSection() {
	const { t } = useMessages(messages);
	const [settings, set] = usePreference(CostDisplay);
	const { rates } = billingOf(useBilling());
	const action = useAction();
	const save = (patch: Partial<CostSettings>) => {
		void action.overlap((ctx) => set({ ...settings, ...patch }, ctx));
	};
	const preview = figureText(0.17, settings, rates);
	return (
		<div className={styles.body} data-cost-settings="">
			<section className={styles.group}>
				<RowList>
					<PreferenceChoice
						data={{ "data-cost-mode": "" }}
						description={t("modeLine")}
						label={t("mode")}
						onPick={(mode: CostMode, ctx) => set({ ...settings, mode }, ctx)}
						options={[
							{ value: "currency", label: t("modeCurrency") },
							{ value: "tokens", label: t("modeTokens") },
						]}
						value={settings.mode}
					/>
				</RowList>
			</section>
			{settings.mode === "currency" ? (
				<>
					<section className={styles.group}>
						<RowHeading>{t("currencyHeading")}</RowHeading>
						<RowList>
							<PreferenceChoice
								data={{ "data-cost-currency": "" }}
								description={t("currencyLine")}
								label={t("currency")}
								onPick={(currency: CurrencyCode, ctx) => set({ ...settings, currency }, ctx)}
								options={CURRENCIES.map(({ code, label }) => ({ value: code, label: t(label) }))}
								value={settings.currency}
							/>
							<ValueRow
								data={{ "data-cost-rate": "" }}
								description={t("rateGlobalLine")}
								label={t("rate")}
								value={`1 USD = ${formatRate(rates[settings.currency])} ${settings.currency}`}
							/>
						</RowList>
					</section>
					<RowNote data={{ "data-cost-preview": "" }}>{t("preview", preview)}</RowNote>
				</>
			) : (
				<>
					<section className={styles.group}>
						<RowHeading>{t("tokensHeading")}</RowHeading>
						<RowList>
							<NumberRow
								data={{ "data-cost-tokens": "" }}
								description={t("tokensPerUsdLine")}
								label={t("tokensPerUsd")}
								onSave={(tokensPerUsd) => save({ tokensPerUsd })}
								value={settings.tokensPerUsd}
							/>
						</RowList>
					</section>
					<RowNote data={{ "data-cost-preview": "" }}>{t("preview", preview)}</RowNote>
				</>
			)}
			<RowNote data={{ "data-cost-global-note": "" }}>{t("settingsGlobalNote")}</RowNote>
			<ErrorLine text={action.error} />
		</div>
	);
}

const asText = (value: number): string => String(value);
const unchanged = (value: number): number => value;

/** A number field in a row: each valid change saves, and the field keeps up with the saved value. */
function NumberRow({
	label,
	description,
	value,
	onSave,
	format = asText,
	round = unchanged,
	data,
}: {
	readonly label: string;
	readonly description: string;
	readonly value: number;
	readonly onSave: (value: number) => void;
	readonly format?: (value: number) => string;
	readonly round?: (value: number) => number;
	readonly data?: Readonly<Record<`data-${string}`, string | undefined>>;
}) {
	const [draft, setDraft] = useState(format(value));
	// The saved value changed outside the field: show it. A draft that already is the saved value stays as typed, so
	// typing decimals is never rewritten under the caret.
	useEffect(() => {
		setDraft((current) => {
			const parsed = round(Number(current));
			return current.trim() !== "" && Number.isFinite(parsed) && parsed === value ? current : format(value);
		});
	}, [format, round, value]);
	return (
		<InputRow
			data={data}
			description={description}
			label={label}
			onChange={(text) => {
				setDraft(text);
				const parsed = round(Number(text));
				if (text.trim() === "" || !Number.isFinite(parsed) || parsed <= 0) return;
				if (parsed !== value) onSave(parsed);
			}}
			value={draft}
		/>
	);
}
