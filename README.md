# Pi Roam Cost

## English

Shows the cost of a conversation in the composer footer in the currency you choose (Chinese yuan by default), at a
model's own primary-currency prices, or as a token equivalent.

### Settings

- **Global settings → Billing settings** (the Pi's shared billing thing, one per Pi, edited by an Editor):
  - the models' **primary-currency prices** per million tokens. A model whose ledger key matches (e.g.
    `deepseek/deepseek-flash`, or a prefix such as `deepseek/deepseek-v4-flash*`) is priced directly from its tokens
    in its own currency without an exchange rate. DeepSeek's Chinese official prices in yuan (peak hours) are included
    by default; other models use the catalog's US dollar price times the shared rate;
  - the shared **exchange rates** (1 USD in each currency, three decimal places), editable or fetched from the
    internet on the server and served to every page.
- **Your settings → Currency and costs** (personal, follows the person):
  - show costs as money in a chosen currency or as tokens;
  - the tokens one US dollar stands for (tokens mode).

### Layout

```text
src/
  plugin.ts        the plugin's name maker (plugin("pi-roam-cost"))
  messages.ts      the texts people read (English and Simplified Chinese)
  server.ts        server facet: the global billing thing's server and the rates refresh
  web.tsx          page facet: replaces the composer footer's cost, adds the personal settings section
                   and the billing thing's Settings face
  model/           data shapes, preferences and the global billing thing
    rates.ts       currencies, preset rates, schemas, rounding to three decimals
    pricing.ts     primary-currency price schemas and the DeepSeek defaults
    billing.ts     the seeded global `pi-roam-cost.billing` thing kind
    preferences.ts the person's display settings (version 2, with a migration from version 1)
  core/            framework-free logic
    cost.ts        pricing a ledger: primary-currency prices, dollar fallback, newest answer
    format.ts      formatting amounts as a currency or tokens
  web/             React components and styles
    billing.ts     the hook that reads the global billing thing, with the built-in defaults
    footer.tsx     the composer footer's cost figure and its popover
    settings.tsx   the person's display settings section
    billing-settings.tsx the global billing thing's Settings face (rates and price table editors)
    cost.module.css
test/              node:test unit tests and page stand-in tests
```

### Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

## 中文

在输入框下方显示对话费用：可按你选择的货币显示（默认人民币）、按模型的主货币价目表直接计价，或换算为 Token 当量。

### 设置

- **全局设置 → 计费设置（Billing settings）**（全 Pi 共享的计费 thing，每个 Pi 一个，由 Editor 编辑）：
  - 各模型的**主货币价格**（每百万 token）。凡用量账本键匹配的模型（如 `deepseek/deepseek-flash`，或以 `*`
    结尾的前缀 `deepseek/deepseek-v4-flash*`）直接按自身 token 数与主货币单价计价，不经过汇率；默认内置 DeepSeek
    中国官方渠道的人民币价目（高峰时段），其余模型仍按模型目录美元价 × 共享汇率；
  - 共享的**汇率**（1 美元折合各货币金额，精确到小数点后 3 位），可手动编辑，也可由服务端联网更新，所有页面共享。
- **你的设置 → 货币与费用**（个人偏好，跟随账号）：
  - 费用显示为所选货币的金额，或显示为 Token 当量；
  - 每美元折合多少 Token（Token 当量模式使用）。

### 目录结构

```text
src/
  plugin.ts        插件命名 maker（plugin("pi-roam-cost")）
  messages.ts      界面文案（英文与简体中文）
  server.ts        服务端 facet：全局计费 thing 的服务端实现与联网汇率刷新
  web.tsx          页面 facet：替换输入框下方的费用图、注册个人设置分区和计费 thing 的 Settings 面
  model/           数据结构、个人偏好与全局计费 thing
    rates.ts       货币列表、预设汇率、schema、3 位小数舍入
    pricing.ts     主货币价格 schema 与 DeepSeek 默认价目
    billing.ts     启动时 seed 到 Pi 的全局 `pi-roam-cost.billing` thing 类型
    preferences.ts 个人显示偏好（version 2，含从 version 1 的迁移）
  core/            与框架无关的纯逻辑
    cost.ts        账本计费：主货币价格、美元回退、上次回答费用
    format.ts      金额 / Token 的显示格式化
  web/             React 组件与样式
    billing.ts     读取全局计费 thing 的 hook（未就绪时回退内置默认值）
    footer.tsx     输入框下方费用图与详情浮层
    settings.tsx   个人显示设置分区
    billing-settings.tsx 全局计费 thing 的设置面（汇率与价格表编辑）
    cost.module.css
test/              node:test 单元测试与页面 stand-in 测试
```

### 开发

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```
