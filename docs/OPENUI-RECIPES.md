# Default OpenUI recipe compatibility

Try `/recipes.html` from the dev server or production build. Each preset is the
original OpenUI source, copied verbatim from the [OpenUI syntax] and [patterns]
documentation. Test fixture data and actions run locally. The Flat panel / On a
mesh switch reuses the same runtime and native controls; it does not reparse or
reset state. For examples in the main game, continue to use `babylonLibrary`.

```ts
import { OpenUIMessage, openuiBabylonLibrary, attachFullscreen } from "switchyard-openui-babylon";

const message = new OpenUIMessage({ library: openuiBabylonLibrary, tools: localTools });
const panel = attachFullscreen(scene, message);
message.set('root = Stack([TextContent("Portable UI", "large-heavy")])');
// On teardown: panel.dispose(); message.dispose();
```

This opt-in library implements a subset of the positional vocabulary published by
[`@openuidev/react-ui` 0.20.6][npm]. It calls the same official
`@openuidev/lang-core` parser, runtime and prompt generator as the arcade. It does
not install React, run React components, execute HTML, or rewrite an input string.
The subset uses `Stack` as its default root; use `message.library.prompt()` for
model instructions that only advertise this vocabulary.

| Area | Native behavior |
| --- | --- |
| Layout | Stack, Card, CardHeader, TextContent, Button, Buttons. Supports positional directions and named gaps and styles; fixed-width native flow rather than React/CSS flex and baseline alignment. |
| Forms | Form, FormControl, Input, Select, SelectItem. Form-scoped fields, primary-action validation, controlled binding, expandable pickable menu, keyboard arrows and Enter. Only text/password field visuals and documented validation are provided, not browser input types, IME or screen-reader semantics. |
| Data | Table, Col, Tag, Icon. Scalar, tag and action cells draw as native controls; row actions retain their reactive closures. Scrolls (no React pagination), caps at 12 columns × 100 rows plus native layout budget. Icon glyph subset only. |
| Charts | Series, LineChart, BarChart. Native lines, bounded smooth curves, step lines, null gaps, positive/negative groups and stacks, labels and legend. Clamped to six series and 100 points. |
| Views | Tabs, TabItem, Modal. Shared query state through tabs; modal replaces the panel with a single active form and native Close button. No React portals, backdrop click, dialog semantics or fidelity claim. |

Known differences: for the verbatim official CRUD example, Form accepts a single
Button as well as a Buttons group (the reference package schema is narrower
than its documentation). Inputs and menus in this opt-in library are read-only
while streaming. The existing Babylon-specific controls still support
early interaction during streaming. Use the existing tool-authorization hook
and an allowlist for generated code. Unknown components emit diagnostics rather
than masquerading as a supported name.

## Reproducible verification

```sh
npm ci
npm test
npm run build
node tests/recipes-browser.mjs
```

Use a Playwright Chromium install or set `CHROMIUM_EXECUTABLE` to an existing
Chromium. Native tests check unchanged source, filtering and sorting, dated
queries and chart geometry, row actions, modal validation/cancel/save, scoped
conversation events, signs and missing values in chart data, and visibly missing
components. The browser test uses real pointer and keyboard events on both
Babylon surfaces, plus phone-sized touch emulation. Test-only introspection
checks state and projects positions. It does not fire event handlers directly.
Nothing leaves the local browser.

[OpenUI syntax]: https://www.openui.com/docs/openui-lang/syntax
[patterns]: https://www.openui.com/docs/openui-lang/patterns
[npm]: https://www.npmjs.com/package/@openuidev/react-ui/v/0.20.6
