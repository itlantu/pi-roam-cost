// The plugin's page facet: the composer footer's cost figure in the person's currency or tokens, the person's display
// settings section, and the Pi's global billing thing's Settings face (shared rates and primary-currency prices).

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf, MonitoringIcon, SettingsIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { ComposerFooterView } from "@earendil-works/pi-roam/v1/web/transcript";
import { messages } from "./messages.ts";
import { BILLING_READ, BillingKind } from "./model/billing.ts";
import { BillingSettings } from "./web/billing-settings.tsx";
import { CostFooter } from "./web/footer.tsx";
import { CostSettingsSection } from "./web/settings.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(Components, [componentOf(ComposerFooterView, CostFooter, { replaces: true })]);
	thingPage(self, BillingKind, {
		title: messages.message("billingTitle"),
		icon: SettingsIcon,
		views: [],
		configuration: true,
		settings: { component: BillingSettings, read: BILLING_READ },
	});
	preferenceSection(self, {
		name: "cost",
		title: messages.message("sectionTitle"),
		icon: MonitoringIcon,
		component: CostSettingsSection,
	});
});
