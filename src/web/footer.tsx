// The composer footer's replacement: the built-in row with the built-in figures, whose cost figure is hidden, kept, and
// a cost figure of our own beside them that reads the same conversation model in the chosen currency or tokens.
//
// The built-in figures come as the finished element (`figures`: ConversationFigures over the conversation's model and
// the model's context window). The model is what holds the conversation's spend ledger and its committed items, so the
// figure subscribes to it and formats the amounts itself; context and cache stay the built-in figures.

import { Skeleton } from "@earendil-works/elanor-react";
import { Popover, usePopup } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { ComposerFooterViewProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { isValidElement, type ReactNode, useMemo, useSyncExternalStore } from "react";
import { type CostBuckets, type Ledger, lastAnswerCost, ledgerCost, type TranscriptItemLike } from "../core/cost.ts";
import { exactAmount, figureAmount, tokensText } from "../core/format.ts";
import { messages } from "../messages.ts";
import { CostDisplay, type CostSettings } from "../model/preferences.ts";
import { billingOf, useBilling } from "./billing.ts";
import styles from "./cost.module.css";

/** The parts of the transcript's `ConversationModel` the cost figure uses. */
type FigureModel = {
	subscribe(listener: () => void): () => void;
	state(): string;
	items(): readonly TranscriptItemLike[];
	ledger(): Ledger | undefined;
};

/** The conversation model of the built-in figures element, when it is one (else the built-in row stays untouched). */
function figuresModel(node: ReactNode): FigureModel | undefined {
	if (!isValidElement(node)) return undefined;
	const model = (node.props as { readonly model?: Partial<FigureModel> }).model;
	if (
		model === undefined ||
		model === null ||
		typeof model.subscribe !== "function" ||
		typeof model.state !== "function" ||
		typeof model.items !== "function" ||
		typeof model.ledger !== "function"
	)
		return undefined;
	return model as FigureModel;
}

/** The composer footer: the built-in row over our wrapper of the figures. */
export function CostFooter(props: ComposerFooterViewProps) {
	const model = figuresModel(props.figures);
	const BuiltIn = props.BuiltIn;
	if (model === undefined) return <BuiltIn {...props} />;
	return (
		<BuiltIn
			{...props}
			figures={
				<div className={styles.split} data-cost-figures="">
					{props.figures}
					<ConversationCost model={model} />
				</div>
			}
		/>
	);
}

/** The conversation's cost in the person's currency or tokens: the footer's figure and its popover in detail. */
function ConversationCost({ model }: { readonly model: FigureModel }) {
	const [settings] = usePreference(CostDisplay);
	const billing = billingOf(useBilling());
	const state = useSyncExternalStore(model.subscribe, () => model.state());
	const ledger = useSyncExternalStore(model.subscribe, () => model.ledger());
	const items = useSyncExternalStore(model.subscribe, () => model.items());
	const { entries, rates } = billing;
	const { amounts, tokens } = useMemo(
		() => ledgerCost(ledger, items, entries, settings, rates),
		[ledger, items, entries, settings, rates],
	);
	const last = useMemo(() => lastAnswerCost(items, entries, settings, rates), [items, entries, settings, rates]);
	const loading = state !== "ready";
	const shown = figureAmount(amounts.total, settings);
	const popup = usePopup();
	return (
		<Popover.Root popup={popup}>
			<Popover.Trigger
				aria-label={loading ? messages("costName") : messages("costFigureName", shown)}
				className={styles.figure}
				data-cost=""
				data-figure="cost"
			>
				{loading ? (
					<Skeleton data-figure-loading="" loading>
						{figureAmount(0, settings)}
					</Skeleton>
				) : (
					<span data-figure-value="">{shown}</span>
				)}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="end" side="top" sideOffset={4}>
					<Popover.Popup data-cost-detail="">
						<CostDetail amounts={amounts} last={last} settings={settings} tokens={tokens} />
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

/** The parts of the cost, in the popover's bar and rows. */
const PARTS = [
	{ key: "input", label: "costInput", field: "input" },
	{ key: "output", label: "costOutput", field: "output" },
	{ key: "read", label: "costCacheRead", field: "cacheRead" },
	{ key: "written", label: "costCacheWrite", field: "cacheWrite" },
] as const;

/** The cost in detail: the conversation's by kind, the last answer's, and the tokens actually used. */
function CostDetail({
	amounts,
	last,
	settings,
	tokens,
}: {
	readonly amounts: CostBuckets;
	readonly last: number | undefined;
	readonly settings: CostSettings;
	readonly tokens: number;
}) {
	return (
		<section className={styles.section}>
			<header className={styles.head}>
				<Popover.Title>{messages("costTitle")}</Popover.Title>
				<span className={styles.headline} data-figure-headline="">
					{exactAmount(amounts.total, settings)}
				</span>
			</header>
			<span aria-hidden className={styles.bar}>
				{amounts.total > 0
					? PARTS.map((part) =>
							amounts[part.field] > 0 ? (
								<span data-part={part.key} key={part.key} style={{ flexGrow: amounts[part.field] }} />
							) : null,
						)
					: null}
			</span>
			<dl className={styles.rows}>
				{PARTS.map((part) => (
					<div data-part={part.key} key={part.key}>
						<dt>{messages(part.label)}</dt>
						<dd>{exactAmount(amounts[part.field], settings)}</dd>
					</div>
				))}
				<div>
					<dt>{messages("costLast")}</dt>
					<dd>{last === undefined ? messages("noFigure") : exactAmount(last, settings)}</dd>
				</div>
				<div>
					<dt>{messages("tokensUsed")}</dt>
					<dd>{tokensText(tokens)}</dd>
				</div>
			</dl>
		</section>
	);
}
