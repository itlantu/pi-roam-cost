// The cost figure and the settings section on page stand-ins (`/v1/testing/page`): the footer cost reads the
// conversation's ledger and formats it in the chosen currency or tokens, and the settings section previews the change.
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { type PageStandIns, pageStandIns, standIn, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { ThingPart } from "@earendil-works/pi-roam/v1/web";
import type { ComposerFooterViewProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { waitFor } from "@testing-library/dom";
import { BillingKind } from "../src/model/billing.ts";
import { CostDisplay, DEFAULT_SETTINGS } from "../src/model/preferences.ts";
import { DEFAULT_PRICE_ENTRIES, type NativePriceEntry } from "../src/model/pricing.ts";
import { DEFAULT_RATES, type RateMap } from "../src/model/rates.ts";
import { CostFooter } from "../src/web/footer.tsx";
import { CostSettingsSection } from "../src/web/settings.tsx";
import costWeb from "../src/web.tsx";

/** A small ledger: cost buckets in dollars and the tokens used. */
type FakeLedger = {
	models: Record<
		string,
		{
			input?: number;
			output?: number;
			cacheRead?: number;
			cacheWrite?: number;
			totalTokens?: number;
			cost?: { input?: number; output?: number; cacheRead?: number; cacheWrite?: number; total?: number };
		}
	>;
	tools: Record<string, never>;
};

/** The ledger and items the fake conversation model answers with. */
function fakeModel() {
	const listeners = new Set<() => void>();
	let ledger: FakeLedger = {
		models: {
			"deepseek-v4": {
				totalTokens: 123_456,
				cost: { input: 0.05, output: 0.09, cacheRead: 0.02, cacheWrite: 0.01, total: 0.17 },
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
						usage: { input: 1000, cacheRead: 800, cacheWrite: 0, cost: { total: 0.05 } },
					},
				],
			},
		},
	];
	return {
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		state: () => "ready",
		items: () => items,
		ledger: () => ledger,
		set(next: FakeLedger) {
			ledger = next;
			for (const listener of listeners) listener();
		},
	};
}

/** The built-in figures element our replacement inspects: its props carry the conversation model. */
function BuiltInFigures(_props: { readonly model: ReturnType<typeof fakeModel>; readonly size: number }) {
	return <div data-composer-figures="" />;
}

/** The built-in footer row, drawing its parts. */
function Row({ figures }: ComposerFooterViewProps) {
	return <div data-composer-footer="">{figures}</div>;
}

let page: PageStandIns | undefined;
afterEach(async () => {
	const closing = page;
	page = undefined;
	if (closing !== undefined) await closing.close(context);
});

async function opened(preferences = [[CostDisplay, DEFAULT_SETTINGS]] as const): Promise<PageStandIns> {
	page = await pageStandIns({ builtIns: ["things", "preferences"], preferences }, context);
	return page;
}

it("shows the conversation cost in yuan, dollars and tokens", async () => {
	const stand = await opened();
	const model = fakeModel();
	stand.render(
		<CostFooter
			BuiltIn={Row}
			figures={<BuiltInFigures model={model} size={128_000} />}
			location={null}
			pickers={null}
		/>,
	);
	const cost = await stand.screen.findByRole("button", { name: "Cost of this conversation: ¥1.14" });
	assert.ok(cost.textContent?.includes("¥1.14"));
	// A ledger commit updates the figure.
	model.set({
		models: { m: { totalTokens: 2000, cost: { input: 0.1, output: 0.1, cacheRead: 0, cacheWrite: 0, total: 0.2 } } },
		tools: {},
	});
	await stand.screen.findByRole("button", { name: "Cost of this conversation: ¥1.34" });
	// The preference changes the figure at once.
	stand.behavior.setPreference(CostDisplay, { ...DEFAULT_SETTINGS, currency: "USD" });
	await stand.screen.findByRole("button", { name: "Cost of this conversation: $0.20" });
	stand.behavior.setPreference(CostDisplay, { ...DEFAULT_SETTINGS, mode: "tokens" });
	await stand.screen.findByRole("button", { name: /Cost of this conversation: .* tok$/ });
	// The popover opens in detail, with the last answer's cost and the tokens used.
	await stand.user.click(stand.screen.getByRole("button", { name: /Cost of this conversation/ }));
	await stand.screen.findByText("Cost, this conversation");
	await stand.screen.findByText("Last answer");
	assert.deepEqual(stand.errors, []);
});

it("prices a model in its own primary currency without the exchange rate", async () => {
	const stand = await opened();
	const model = fakeModel();
	// DeepSeek Flash on the Chinese official channel: 0.5M input, 0.1M output, 2M cache reads, in yuan:
	// 0.5 × 2 + 0.1 × 8 + 2 × 0.04 = ¥1.88, whatever the dollar rate says.
	model.set({
		models: {
			"deepseek/deepseek-flash": {
				input: 500_000,
				output: 100_000,
				cacheRead: 2_000_000,
				cacheWrite: 0,
				totalTokens: 2_600_000,
				cost: { input: 0.15, output: 0.12, cacheRead: 0.012, cacheWrite: 0, total: 0.282 },
			},
		},
		tools: {},
	});
	stand.render(
		<CostFooter
			BuiltIn={Row}
			figures={<BuiltInFigures model={model} size={128_000} />}
			location={null}
			pickers={null}
		/>,
	);
	await stand.screen.findByRole("button", { name: "Cost of this conversation: ¥1.88" });
	// In another display currency it converts from yuan through the rate table (1.88 / 6.711 ≈ $0.28).
	stand.behavior.setPreference(CostDisplay, { ...DEFAULT_SETTINGS, currency: "USD" });
	await stand.screen.findByRole("button", { name: "Cost of this conversation: $0.28" });
	// In tokens mode it goes through the dollar equivalent: 1.88 / 6.711 × 1M ≈ 280K tokens.
	stand.behavior.setPreference(CostDisplay, { ...DEFAULT_SETTINGS, mode: "tokens" });
	await stand.screen.findByRole("button", { name: /Cost of this conversation: .* tok$/ });
	assert.deepEqual(stand.errors, []);
});

it("edits shared prices and refreshes rates in the global billing settings", async () => {
	const entries = standInValue<NativePriceEntry[]>(DEFAULT_PRICE_ENTRIES.map((entry) => ({ ...entry })));
	const rates = standInValue<RateMap>({ ...DEFAULT_RATES });
	const updatedAt = standInValue<number | null>(null);
	const pi = ids.workspace("pi");
	const billing = ids.thing("b1", BillingKind);
	page = await pageStandIns(
		{
			tree: {
				workspace: pi,
				kind: ids.kind("pi.things.pi"),
				name: "Root",
				things: [{ thing: billing, kind: BillingKind.name, name: "Billing settings", ticks: ["read", "edit"] }],
			},
			kinds: [BillingKind],
			serve: [
				standIn(BillingKind, ({ self }) => ({
					entries: () => entries.watch(self),
					rates: () => rates.watch(self),
					ratesUpdatedAt: () => updatedAt.watch(self),
					setEntries: async ({ entries: next }: { entries: NativePriceEntry[] }) => {
						entries.set(next);
						return null;
					},
					setRates: async ({ rates: next }: { rates: RateMap }) => {
						rates.set(next);
						updatedAt.set(null);
						return null;
					},
					refreshRates: async () => {
						updatedAt.set(1_800_000_000_000);
						return null;
					},
				})),
			],
			builtIns: ["things", "preferences"],
			facets: [{ name: "pi-roam-cost", facet: costWeb }],
		},
		context,
	);
	const stand = page;
	stand.render(<ThingPart part="Settings" thing={billing} workspace={pi} />);
	await stand.screen.findByText("Exchange rates");
	// The rates are a table with one row per currency.
	assert.equal(document.querySelector('[data-cost-rate-row="CNY"]')?.textContent, "Chinese yuan (¥)6.711");
	assert.equal(document.querySelector('[data-cost-rate-row="JPY"]')?.textContent, "Japanese yen (¥)161.815");
	// Models are grouped by provider, with the model name alone in each row.
	await stand.screen.findByText("deepseek");
	await stand.screen.findByText("deepseek-flash");
	assert.ok(stand.screen.queryByText("deepseek/deepseek-flash") === null);
	// Editing a model's primary-currency price and its peak/off-peak switch in the sheet.
	await stand.user.click(await stand.screen.findByRole("button", { name: /^deepseek-flash/ }));
	const match = document.querySelector<HTMLInputElement>("[data-cost-price-match]");
	assert.ok(match !== null);
	assert.equal(match.value, "deepseek/deepseek-flash");
	const input = document.querySelector<HTMLInputElement>("[data-cost-price-input]");
	assert.ok(input !== null);
	assert.equal(input.value, "2");
	await stand.screen.findByText("Peak/off-peak pricing");
	await stand.user.clear(input);
	await stand.user.type(input, "2.5");
	const save = document.querySelector<HTMLButtonElement>("[data-cost-price-save]");
	assert.ok(save !== null);
	await stand.user.click(save);
	await waitFor(() => assert.equal(document.querySelector("[data-cost-price-input]"), null));
	await waitFor(() => {
		const row = document.querySelector('[data-cost-price="deepseek/deepseek-flash"]')?.textContent ?? "";
		assert.ok(row.includes("CNY/M tokens"));
		assert.ok(row.includes("Input 2.5"));
		assert.ok(row.includes("Output 8"));
	});
	// Refreshing the shared rates from the server (the stand-in updates the time).
	await stand.user.click(await stand.screen.findByRole("button", { name: "Update exchange rates" }));
	await waitFor(() => assert.ok(stand.screen.queryByText(/Exchange rates updated/) !== null));
	assert.deepEqual(stand.errors, []);
});

it("previews the setting in the settings section", async () => {
	const stand = await opened();
	stand.render(<CostSettingsSection />);
	await stand.screen.findByText("Preview: $0.17 shows as ¥1.14");
	await stand.screen.findByText("1 USD = 6.711 CNY");
	await stand.screen.findByText("Model prices and exchange rates are shared in Global settings → Billing settings.");
	stand.behavior.setPreference(CostDisplay, { ...DEFAULT_SETTINGS, mode: "tokens" });
	await stand.screen.findByText(/Preview: \$0\.17 shows as .* tok$/);
	await stand.screen.findByText("Tokens per US dollar");
	stand.behavior.setPreference(CostDisplay, { ...DEFAULT_SETTINGS, currency: "EUR" });
	await stand.screen.findByText("Preview: $0.17 shows as €0.16");
	assert.deepEqual(stand.errors, []);
});
