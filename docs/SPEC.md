# One Button · what the Babylon renderer supports

The target is [Babylon.js GUI](https://doc.babylonjs.com/features/featuresDeepDive/gui/gui/), not a React design system inside a texture. The [OpenUI Lang 1.1 specification](https://github.com/thesysdev/openui/blob/fa0fc4132318cb869f4bca0d3193188f71f60fd4/spec/language.md) describes a language whose host supplies the component library. This renderer uses the official `@openuidev/lang-core` 1.3.0 runtime. The upstream fixture directory at that tag is named **1.0**. Passing those fixtures is not a claim of exhaustive coverage of all 1.1 prose or all components of any other library.

## Execution path

```text
Raw text ──► OpenUIMessage ──► createRendererRuntime (one store, one tool provider)
                                    │
                             evaluated frame
                       ┌────────────┴────────────┐
                     layout                    layout
                       │                         │
                 ControlTree A             ControlTree B
                 fullscreen ADT            mesh ADT + ray picking
                       └── field/action events ──┘
                                    │
                          the same OpenUIMessage
```

1. `src/library.ts` defines one library with positional schemas, reactive value slots and adapter IDs. It also generates component signatures and the model prompt. The package has no demo imports.
2. `src/message.ts` mounts one runtime. On a source or state change it renders the current full prefix, commits once per runtime pass, and re-reads if a commit changed the snapshot. Only then does it notify subscribers. Each surface is a subscriber; neither invokes commit, runs tools or owns a second store.
3. `src/layout.ts` computes independent box layouts in logical pixels. `src/controls.ts` reconciles each against its retained native hierarchy. Paths include parent, type, statement ID or inline identity, and occurrence. The reconciler updates geometry in place, skips echoed input text, suppresses feedback during synchronization and disposes vanished controls leaf first. It does not claim stable focus when a component is reparented, removed, changes kind or indistinguishable inline siblings reorder.
4. `src/surface.ts` projects a scrollable viewport onto each AdvancedDynamicTexture (ADT). The fullscreen and mesh ADTs are independently pickable. No HTML field substitutes for a generated native control. The host uses HTML for the example selector, source inspector, playback controls and status. Its WebGL failure view is read-only text, not a second form implementation.
5. `demo/scene/` builds geometry, track, signals, materials, train and station board procedurally. The host reads evaluated state and source progress. The railway is not an OpenUI component. A change to the selected route affects the points; a train already past them finishes its branch first.

## One Button: physical controls and host boundary

`src/deck.ts` exports a third surface. It resolves the same layout boxes as the two GUI surfaces. A pure button layout of at most six keys and two rows becomes a collection of pickable bevelled meshes with dynamic legend textures. Identity includes the parent, statement/inline component and sibling occurrence, not the current label. Key material and mesh are retained across label and action changes of the same size. Reflow can require a replacement mesh. A mixed layout, field, chart or overflow falls back to one full Babylon GUI on a mesh. With no evaluated controls there are no pick targets.

A physical key invokes `message.press(node, form)`, never a game function. A stale key, a changed action between pointer-down/up, a held confirm key and an in-flight key press cannot dispatch again through the deck. Keyboard routing is local to the focusable canvas. The active HUD uses current focusable records, not the previously cached count. The host reads only the evaluated lock action to animate the sweep. It does not interpret `$step`, inspect a key label to play, or choose commands based on a fixture name.

- `demo/crane/single.oui`: Start is a pure local `@Set`. During a paused stream only complete, resolved local plans can run. `@Run(lock)` validates X then depth; a plain `@Run(lift)` tests the selected position against the remaining toys. A miss does not remove a toy.
- `demo/crane/select.oui`: the inventory query returns a row per available toy, in shelf order. `@Each` turns those rows into native keys. Local selection sets the chosen ID. A successful targeted lift refreshes the query and resets selection. Empty inventory disables play.
- `demo/crane/ship.oui`: [organizer sample](https://www.burnthechat.com/), rendered by the same runtime; no tools.
- `demo/crane/machine.ts` exposes one read and two writes, all in memory. An opt-in `authorizeTool` boundary checks the core query and mutation ASTs before commit. No dynamic tool names or query-for-write substitutions. The machine separately validates argument shapes, IDs and action order. Swapping programs is held while a lift is in flight. Restock resets prizes only.

These are simulations, not external transactions. The demo accepts edited OpenUI as raw UTF-8 and presents source plus current state, not synthetic token counts. A highlighted span identifies the focused component's originating statement, not arbitrary dependencies of every nested expression. A no-timer choice offers an alternative to precise timing; it is not a claim of accessibility compliance. The 3D grab is prescribed motion with an explicit contact-radius test, not a rigid-body solver.

## Language coverage and evidence

| Spec | Implementation boundary | Check |
| --- | --- | --- |
| §§1–2 grammar, entry, references | Core handles parsing, statements, fences, duplicate definitions, expression rules and entry choice. Unresolved children do not get placeholder controls. | Upstream grammar/entry/streaming cases; native ordering and insertion test |
| §3 evaluation | Core operators, paths, pluck, built-ins, conditional expressions and iteration. Custom pure `@Percent(part,total)` returns a rounded percentage, or zero for a zero total. | Evaluation cases; revenue program; `@Each` creates three distinct native rows |
| §4 streaming | `set`, `push` and `consume` produce partial frames. UTF-8 decoding spans byte boundaries. User changes outrank later defaults. Only local bindings and plans made entirely of `@Set`/`@Reset` are actionable during plain-text streaming. The runtime can further restrict framed messages. | Streamed vs batch fixture results; one-byte UTF-8 splits; on-wire loopback edit; replacement and abort races; real drag and mid-string edit |
| §5 state and forms | Core state fields plus nearest-form tracking. Events carry the named form or page scope. Submit validates all mounted fields in the named form and shows the first field error. Supports required, email, absolute URL with host, numeric, min/max, min/max length and pattern. | Upstream state and validation corpus; browser invalid/valid form; restored and edited state |
| §§6.1–6.2 queries and mutations | Core handles dependency evaluation, defaults, stale results, retries, argument changes, mutation status and pending-run rejection. A surface is never a tool client. | Delayed dependent query, failed-query retry, no tool calls before completion, two projections with concurrent presses, exact browser log |
| §§6.3–6.4 actions and tools | Ordered plans, `@Set`, `@Reset`, `@Run`, `@ToAssistant`, `@OpenUrl` and custom `@Notify(message)`. URLs are events, not navigation. Case-sensitive map lookup disallows inherited method names. | Upstream interaction cases; custom parameter and event-state timing; missing tool and URL tests |
| §7 edits | Core `mergeStatements` only on complete input; no new message or loss of edited values. | Editing cases; retained native objects after a patch; browser diagnostic recovery |
| §8 diagnostics | `frame.errors`, `onError` and `onUnknownComponent`. Layout/render exceptions feed core’s render-error channel. Invalid siblings can drop without blanking the rest of a valid program. | Upstream errors; malformed, framed and recovered messages; repeated diagnostics; pasted unknown component |
| §9 tree and serialization | Evaluated tree via `frame.root`; parse result via `frame.parse`. `serialize()` uses `jsonToOpenUI` for component trees and state declarations. Keep `source` to retain queries, mutations and original formatting. | Upstream round trips; grouped subtraction, list template and declared default |
| §10 integration | One instance per message, host lifecycle and allowlist. The model and transport are external. There is no embedded agent, real transit service or network dispatch. | Fresh local install, production browser scenarios, standalone package import |

## Component map

The default library exposes **26 names**. Aliases and child data descriptors are included in that count. The names are not 26 different interactive widget classes. Use `babylonLibrary.toSpec().components` for exact positional types.

| OpenUI names | Native output |
| --- | --- |
| `Card`, `Stack`, `Row` | Rectangle containers, vertical flow, wrapping equal-width columns. For lists use `Stack(@Each(items, "item", Text(item.title)))`. |
| `Header`, `CardHeader`, `Text`, `TextContent` | TextBlocks with headings, secondary text, variants and plain-text wrapping |
| `Badge`, `Divider`, `Progress` | Rectangles and TextBlocks for status, rules and bounded readings |
| `Metric`, `Stat` | Label, value and optional supporting TextBlocks |
| `Form`, `FormControl`, `Buttons` | Scope, labeled field, help/error text and button row |
| `Button` | Babylon Button with click and keyboard action handling |
| `Input` | InputText or InputPassword, single line; password only masks display |
| `Slider`, `Checkbox` | Slider with a value/unit readout; Checkbox with an actionable label |
| `RadioGroup`, `RadioItem` | RadioButtons with labelled pick targets. RadioItem supplies option data. |
| `BarChart`, `LineChart`, `Series` | Rectangles or Lines with TextBlock axes; Series supplies a named numeric array |
| `Table`, `Column` | TextBlock cells and horizontal rules; Column supplies a header and ordered values |

## Another library, the same native renderer

The opt-in [official recipe vocabulary](OPENUI-RECIPES.md) matches the
positional schemas of a subset of the stock React UI package. It shares the
Babylon adapters and core runtime, not a JSX, HTML or React tree.
It includes Select, columns and tag/action cells, named stacks/gaps, charts,
tabs and a modal. The default `babylonLibrary` retains its existing schema
and early interactive fields. The stock recipe's fields stay read-only during
streaming, a documented difference on that path.

The core runtime still decides Lang semantics. In repeated independent tests
with Lang core 1.3.0, bare `Count()` could retain an orphan argument; an
unresolved array slot could count; nested `@Each` shadowing could render empty;
a deferred type mismatch reported `type-mismatch` rather than
`runtime-error`; and a Query default could remain blank during streaming
until the settled read. These are limits, not new Babylon conventions.

## Reading the tests

- `npm test` runs **109** cases. **59** use the upstream language comparator (58 program cases plus one validation collection). These establish parser/evaluator behavior and validation, not pixels. **12** additional upstream interaction cases inject the upstream fixture schemas into the real message and two native control trees, use Babylon text setters or click observables and compare specified results without suppressing duplicate tool calls. The remaining cases cover **16** Switchyard, **7** deck/host regressions, **8** stock vocabulary and **7** model stream/validation cases. See `tests/upstream/README.md` and `tests/upstream/LICENSE` in the source distribution.
- `npm run test:prefix` compares retained and freshly projected Babylon records after each character of 58 upstream texts, five pre-merged edits and six local fixtures (9,912 prefixes and 69 settled comparisons). It checks positions, text, values, active state, tab indices and finiteness. It is not a screenshot oracle, a live model or an independent standard. Deliberate negative-fixture Query warnings are counted separately.
- After a production build, `npm run test:browser` uses Playwright Chromium with software WebGL. The suite sets the replay clock at deterministic steps, locates actual native controls, projects mesh coordinates through the active camera, and sends mouse, keyboard and emulated touch events. It also runs with WebGL disabled and rejects non-test requests. The crane test additionally serves one explicitly allowed local HTTP response, pauses within a UTF-8 scalar, exercises an early physical control, then releases the response. It does not measure physical-device performance, GPU throughput, or model latency.
- `?test=1` exposes scene, message, player and events for browser tooling. It does not select a different renderer, data source or shader.

## Boundaries

- Pending duplicate runs and double dispatch caused by multiple surfaces are guarded; two intentional submissions after settlement are two operations. Server-side mutations still need authentication, validation, authorization and idempotency. Sending `@OpenUrl` or model events onward is a host decision.
- Do not expose privileged tools to arbitrary source. This demo is a local inspector, not a security sandbox. Bound input lengths, compute time and regular-expression complexity at an untrusted production boundary. The crane editor caps input at 16,000 UTF-16 code units, the railway at 50,000. Layout limits are 1,600 traversed nodes, depth 60, tables up to 12 × 100 cells, charts up to 6 × 100 points and text-height estimates up to 50 lines. Long or dense content can clip. No remote images, markdown engine, data-grid virtualization or arbitrary HTML.
- Keyboard navigation is routed to the active ADT. The WebGL canvas does not supply a full screen-reader semantic tree. Mesh pointer movement follows Babylon picking; use the HUD for long drags outside the mesh. Touch coverage is Chromium emulation, not a physical iPhone or Android test.
- The package uses the core runtime for features including polling and cycle diagnostics. This project has not independently exercised every timer, arbitrary host-provided tool client, or all graphics drivers. A replay, a real local HTTP stream and an external model session are distinct; the optional local provider uses no account or credential. See [live details](LIVE-MODEL.md).
