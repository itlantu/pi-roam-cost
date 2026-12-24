## [0.2.1]

### Fixed

- Billing settings: the exchange-rate table and model price groups now span the full settings width.
- Model price details wrap as complete items, with the peak/off-peak tag kept beside them.

## [0.2.0]

### Added

- DeepSeek peak/off-peak pricing: each loaded request is priced at its own start time in Beijing time (off-peak
  weekdays outside 09:00–12:00 and 14:00–18:00, weekends and Chinese statutory holidays are half price); tokens the
  ledger counts without a loaded message fall back to peak prices.
- `src/core/schedule.ts`: DeepSeek's peak schedule with the Chinese statutory holidays for 2024–2027.

### Changed

- README is bilingual (English and Chinese) with a `|-` directory tree.

## [0.1.0]

### Added

- The composer footer's cost figure in the chosen currency (CNY, USD, EUR, JPY, GBP, HKD, TWD) or in tokens.
- A global billing settings thing (`pi-roam-cost.billing`), seeded in Global: model primary-currency prices (DeepSeek's
  official Chinese channel in yuan, peak hours, by default) and shared exchange rates.
- Online exchange rates fetched on the server from the internet, rounded to three decimal places, shared by everyone.
- A personal display preference (version 2) under Your settings → Currency and costs: currency or tokens, and the
  tokens one US dollar stands for.
