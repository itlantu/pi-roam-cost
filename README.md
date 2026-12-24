# Pi Roam Cost

Shows the cost of a conversation in the composer footer in your currency (Chinese yuan by default), at model primary-currency prices with DeepSeek peak/off-peak pricing, or as a token equivalent.

这个插件在对话输入框下方显示本对话的费用。默认按人民币显示，也可以按模型主货币价格直接计费，或换算成 Token 当量。

## English

### Settings

The plugin has a shared billing thing and a personal display preference. The shared thing applies to everyone on the same Pi; the personal preference only changes what you see.

**(1) Global settings → Billing settings**

The plugin seeds one thing of kind `pi-roam-cost.billing` in Global, named Billing settings. An Editor of the thing can change it. It stores two kinds of data:

- Model primary-currency prices: prices per million tokens. When a key in the spend ledger matches a rule, the plugin prices the tokens at these prices in the model's own currency without an exchange rate. A rule is the full key or a prefix ending with `*`, for example `deepseek/deepseek-flash` or `deepseek/deepseek-v4-flash*`.
- Shared exchange rates: units of each currency for 1 US dollar, to three decimal places. You can edit them by hand or refresh them on the server from the internet. Every page on the Pi reads the same rates.

Each price entry has a Peak/off-peak pricing switch. With it on, the entry's prices are peak-hour prices and the plugin checks the start time of each loaded message: peak hours are Beijing time Monday to Friday 09:00–12:00 and 14:00–18:00, on days that are not Chinese statutory holidays. All other times, weekends and Chinese statutory holidays all day are off-peak and cost half the peak price. Tokens in the ledger without a loaded message have no known request time, so they are priced at peak. DeepSeek entries turn the switch on by default.

The holiday table comes from holiday-cn and covers 2024–2027. Dates outside the table follow the weekday rule. Update the table in `src/core/schedule.ts` when a new year's schedule is published.

At startup, the plugin seeds this global thing. Its default prices are DeepSeek's official Chinese channel prices in yuan, and its default rates are the built-in presets. Other models use the catalog's US dollar price times the shared rate.

**(2) Your settings → Currency and costs**

The personal preference is stored under `pi-roam-cost.settings` and follows your account. It has two display modes:

- Money: converts costs to the chosen currency.
- Token equivalent: converts costs to tokens with the "tokens per US dollar" value you set.

The section shows the shared rate for the chosen currency as read-only. Edit rates and model prices in Global settings.

### Layout

```text
|- src/
|  |- plugin.ts              # plugin name maker (plugin("pi-roam-cost"))
|  |- messages.ts            # texts people read (English and Simplified Chinese)
|  |- server.ts              # server facet: global billing thing and rates refresh
|  |- web.tsx                # page facet: footer cost, personal settings, billing Settings face
|  |- model/                 # data shapes, preferences and the global billing thing
|  |  |- rates.ts            # currencies, preset rates, schemas, rounding to three decimals
|  |  |- pricing.ts          # primary-currency price schemas and DeepSeek defaults
|  |  |- billing.ts          # seeded global `pi-roam-cost.billing` thing kind
|  |  |- preferences.ts      # personal display settings (version 2, migrated from version 1)
|  |- core/                  # framework-free logic
|  |  |- cost.ts             # ledger pricing: primary currency, peak/off-peak, dollar fallback
|  |  |- format.ts           # formatting amounts as a currency or tokens
|  |  |- schedule.ts         # DeepSeek peak/off-peak schedule and Chinese holidays
|  |- web/                   # React components and styles
|     |- billing.ts          # hook reading the global billing thing (built-in defaults as fallback)
|     |- footer.tsx          # composer footer cost figure and its popover
|     |- settings.tsx        # personal display settings section
|     |- billing-settings.tsx # global billing Settings face (rates and price tables)
|     |- cost.module.css     # CSS Modules styles
|- test/                     # node:test unit tests and page stand-in tests
|- plugin.json               # Pi Roam manifest
|- package.json
|- tsconfig.json
|- biome.json
|- README.md
|- CHANGELOG.md
```

### Develop

Run these commands in the repository root:

```sh
npm install --ignore-scripts  # install dependencies
npm run format                # format code
npm run check                 # TypeScript, Biome and plugin checks
npm test                      # unit tests
npm run test:page             # page stand-in tests
```

## 中文

### 设置

插件有一项共享计费配置和一项个人显示偏好。共享配置对同一个 Pi 上的所有人生效。个人显示偏好只改变你自己的显示方式。

**（1）全局设置 → 计费设置**

插件在 Global 下创建一个共享 thing，类型为 `pi-roam-cost.billing`，名称为 Billing settings。拥有 Editor 权限的人可以修改它。它保存两类数据：

- 模型主货币价格：按每百万 Token 填写单价。用量账本中的键与规则匹配时，插件按 Token 数和主货币单价直接计费，不经过汇率。规则支持完整键，例如 `deepseek/deepseek-flash`。也支持以 `*` 结尾的前缀，例如 `deepseek/deepseek-v4-flash*`。
- 共享汇率：保存 1 美元折合各货币的金额，精确到 3 位小数。你可以手动修改，也可以在服务端联网更新。同一 Pi 上的所有页面读取同一份汇率。

每条价格都有“峰谷计价”开关。开启后，表中的单价是高峰时段价格，插件按每条已加载消息的请求开始时间判断峰谷。北京时间周一至周五的 9:00～12:00 和 14:00～18:00 为高峰时段。当天是中国法定节假日时，全天按空闲时段计算；周末也按空闲时段计算。其余时间同样按空闲时段计算，费用为高峰价的 50%。账本中有部分 Token 没有对应的已加载消息，这些 Token 无法判断请求时间，按高峰价计算。DeepSeek 条目默认开启这个开关。

节假日表来自 holiday-cn，覆盖 2024 年～2027 年。未收录的日期按普通工作日判断。新一年的放假安排发布后，请更新 `src/core/schedule.ts` 中的表。

插件启动时用 seed 创建这个全局 thing。默认价格使用人民币，取自 DeepSeek 中国官方渠道的高峰价。默认汇率使用内置预设值。其他模型仍按目录美元价乘以共享汇率。

**（2）你的设置 → 货币与费用**

个人偏好保存在 `pi-roam-cost.settings` 中，会跟随账号同步。显示方式有两种：

- 货币：把费用换算成所选货币的金额。
- Token 当量：把费用换算成 Token 数量，换算比例由“每美元折合 Token 数”决定。

页面上只读显示当前货币的共享汇率。汇率和模型价格需要在全局设置中修改。

### 目录结构

```text
|- src/
|  |- plugin.ts              # 插件命名 maker（plugin("pi-roam-cost")）
|  |- messages.ts            # 界面文案（英文与简体中文）
|  |- server.ts              # 服务端 facet：全局计费 thing 与联网汇率刷新
|  |- web.tsx                # 页面 facet：费用图、个人设置分区、计费 thing 的 Settings 面
|  |- model/                 # 数据结构、个人偏好与全局计费 thing
|  |  |- rates.ts            # 货币列表、预设汇率、schema、3 位小数舍入
|  |  |- pricing.ts          # 主货币价格 schema 与 DeepSeek 默认价目
|  |  |- billing.ts          # 启动时 seed 到 Pi 的全局 `pi-roam-cost.billing` thing 类型
|  |  |- preferences.ts      # 个人显示偏好（version 2，含 version 1 迁移）
|  |- core/                  # 与框架无关的纯逻辑
|  |  |- cost.ts             # 账本计费：主货币价格、峰谷计价、美元回退
|  |  |- format.ts           # 金额与 Token 的显示格式化
|  |  |- schedule.ts         # DeepSeek 峰谷时段规则与中国法定节假日表
|  |- web/                   # React 组件与样式
|     |- billing.ts          # 读取全局计费 thing 的 hook，未就绪时回退内置默认值
|     |- footer.tsx          # 输入框下方费用图与详情浮层
|     |- settings.tsx        # 个人显示设置分区
|     |- billing-settings.tsx # 全局计费 thing 的设置面（汇率与价格表编辑）
|     |- cost.module.css     # CSS Modules 样式
|- test/                     # node:test 单元测试与页面 stand-in 测试
|- plugin.json               # Pi Roam 清单
|- package.json
|- tsconfig.json
|- biome.json
|- README.md
|- CHANGELOG.md
```

### 开发

在仓库根目录运行以下命令：

```sh
npm install --ignore-scripts  # 安装依赖
npm run format                # 格式化代码
npm run check                 # 类型检查、Biome 和插件检查
npm test                      # 运行单元测试
npm run test:page             # 运行页面测试
```
