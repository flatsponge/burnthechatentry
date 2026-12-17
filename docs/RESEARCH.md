# Burn the Chat · Renderer field report

**Revision: One Button now leads.** This report records the original field review, not a current leaderboard. The prior miniature made the generated controls hard to distinguish from its scenery. A new [physical deck](SPEC.md) makes the code-to-control relationship testable by changing a binding, removing it, then loading an unrelated program. The original Switchyard stays available as a second consumer. See [current private draft](SUBMISSION.md).

**Prior decision: build a Babylon.js GUI renderer. Demonstrate it with Switchyard, a working miniature railway.** Let someone change the points before the answer finishes. The train should take the new route, both the desktop controls and the signal box in the scene should agree, and the host should receive one action, not two. Then load an unrelated form through the same renderer.

The railway is the example. The product is a library another Babylon developer can install in an existing scene. It should work without a train, a special prompt or a second HTML implementation.

*Evidence window: 17 December 2026, 03:17–03:18 UTC for rankings and status. This is a design decision and a test plan, not a claim about what has shipped. The [field index](#all-71-renderer-listings) includes every listed Renderer, including unverified rows and the placeholder.*

## What actually wins the track

[OpenUI’s rules](https://www.burnthechat.com/rules/) and [live event information](https://www.burnthechat.com/) give each of the following **1–5 points, equally weighted**. A total of 15 is possible. Votes decide a separate prize. Originality and audience reaction appear in the Wildcard rubric, not the Renderer rubric. Judges can reclassify an entry.

| Criterion | What makes it convincing | What would undermine it |
| --- | --- | --- |
| Spec coverage | Run the upstream programs and interactions against a pinned version. Show the native result of a stock program and publish a component-by-component map. | Reporting the parser’s passing tests as if every widget worked. |
| Streaming quality | Show an input responding early, a second view agreeing and an edit arriving while the original interaction continues. Measure each step. | Waiting for the final token, rebuilding the tree on each tick or presenting a timed animation as live model output. |
| Native, reusable code | Demonstrate independent installation, one small embedding example, native controls, host callbacks and cleanup. | Shipping only the railway, putting web forms on top of a canvas or requiring credentials to evaluate the example. |

The eligibility gate is a genuinely new rendering stack. The [integrations directory](https://www.openui.com/docs/integrations) counts community renderers too. It extends well beyond the short homepage list: for example, it includes Lynx, terminal Pi, Flutter, HarmonyOS and Blazor. A backend language, UI theme or model swap is not a new renderer. An accepted listing does not resolve an eligibility dispute.

### Timing and submission

- The [campaign clock](https://www.burnthechat.com/api/campaign) put submission **and edit** cutoff at **Sunday, 20 December 2026, 23:59 Pacific**. That is Monday, 21 December, **07:59 UTC / 08:59 CET / 16:59 JST**. Voting closes 24 hours later. The organizers list results for 22 December Pacific. Do not plan to submit in the final minute.
- Supply a project name, one-line description, Renderer track, repo or package link, installation instructions, working example and a roughly one-minute YouTube or Loom demo. No deployment is required. A keyless try-it link still removes friction.
- Save the entry and publish a **separate, live** X post tagging [@openuidev](https://x.com/openuidev) or LinkedIn post tagging [OpenUI](https://www.linkedin.com/showcase/openui-com/) with the build link. Check that the organizer verifies it. Changing the repo/package link requires another post and review. Each distinct entry needs its own post; the same code or demo cannot be counted twice.
- Adults can enter solo or as teams. The lead submits and receives any prize. Existing work and coding assistants are allowed when OpenUI does real work. The Renderer prize is a Mac Studio M5 Max, 64 GB / 1 TB. A separate $1,500 Monid award requires opting in and demonstrating real use. It does not increase the Renderer score. At capture the campaign reported 118 eligible makers out of 150 credit slots, not a guaranteed credit for a future entrant.

## The competitive picture

The [leaderboard](https://www.burnthechat.com/leaderboard/) had **222 unique listings**: 120 Application, 71 Renderer, 31 Wildcard. Its public feed marked all 222 accepted; only 199 had the separate verified flag, matching the campaign’s valid-submission count. In Renderer the split was **67 verified, 4 unverified**. The latter were Egaku, one Rune entry, Kintax and a placeholder. Neither flag is a quality score.

**Popularity is highly concentrated.** [Solid 2](https://github.com/MandalorianBatman/openui-solid) had 1,008 votes, [Textual](https://github.com/ivarunchaudhary/openui-textual) 249, [Go](https://github.com/Nirikshak01/openui-go) 240 and [openui-vi](https://github.com/Nirikshak01/openui-vi) 199. Together that is 1,696 of 2,116 Renderer votes (80.2%). The median entry had one vote; 24 had zero. The fourth project describes itself as a Vim-style Python terminal, not an in-editor Vim plugin. Read past the title before ruling a stack in or out.

**Competition is deeper than the first page.** Five entries target Godot, three each target Blender, GPUI and Qt-family surfaces, and two each target Unity, LVGL, Excel, Home Assistant and Rune. Among the 70 real repository READMEs and their listings, 52 mention conformance. There is little novelty in a test badge or a card appearing line by line.

| Compare with | What their public materials already show or claim | Consequence for this entry |
| --- | --- | --- |
| [Qt Quick, #121](https://github.com/0xNoramiya/openui-qt) | 71 spec checks plus 167,815 intermediate streaming comparisons against a pinned reference. | Use irregular chunks and every meaningful interruption point. Publish actual measurements, not just a speed adjective. |
| [LVGL, #166](https://github.com/AswinWebDev/openui-lvgl) | 82 standard mappings, live input retention and first usable control at 280/814 characters in its one-character replay. | Go beyond retaining a value: hold a gesture through a patch and use the other view immediately. |
| [OpenUI XR, #122](https://github.com/Sarcastic-Soul/openui-xr) and [Unity, #162](https://github.com/Naazimsnh02/openui-unity) | In-world 3D controls already exist. XR distinguishes 68 rendered objects and 14 data-only types. Unity uses UI Toolkit and world screens. | A floating 3D card is not the pitch. Show one session driving two differently sized interactive Babylon surfaces. |
| [Godot, #115](https://github.com/yigitcankzl/openui-godot), [Figma, #36](https://github.com/harshkasat/openui-figma), [Craft, #128](https://github.com/yigitcankzl/openui-craft) | Panels and tabletop objects, synchronized design state, and several Minecraft surfaces respectively. | Do not claim the first shared state or the first UI in a world. Prove exactly what stays synchronized and what fires once. |
| [Arcade, #69](https://github.com/Llompi/openui-arcade), [Skritch, #41](https://github.com/Nirikshak01/skritch), [HOLOLAB, Application #19](https://github.com/Nirikshak01/hololab) | Themed Canvas 2D, hand-drawn hit-tested controls and a Three.js CAD workbench. Arcade’s README describes a standard dialect beyond the 31 themed types in its listing. | An original scene helps the demo, but the differentiator must be the underlying Babylon GUI adapter, not artwork. |
| [Spool, #169](https://github.com/lyjlcbhtq/openui-spool) and [Glint, #202](https://github.com/webnomous/openui-lvgl) | Passenger-name editing and a ferry selection surviving timetable changes. | Avoid a booking screen. Move the train itself with a native control while the rest of the interface arrives. |

The figures above are claims from public materials, **not** independently reproduced benchmarks. Component counts such as 82, 86, 88 and 108 use different libraries, supplements and treatment of child data. A check mark needs a denominator and a definition.
## What OpenUI publicly praised

The strongest taste evidence is what the organizer chose to feature, **not a private judging forecast**. The rules do not publish the scores, and I found no named track panel disclosing individual preferences. These are OpenUI account posts, read via publicly indexed copies of the [15 December demo thread](https://www.teapawt.net/openuidev/status/2132890937877475787) and [16 December showcase](https://www.teapawt.net/openuidev/status/2133253323965055273).

| Organizer signal | What to borrow as a principle, not as artwork |
| --- | --- |
| [Kolmi won the separate demo challenge](https://x.com/openuidev/status/2132890937877475787). OpenUI [highlighted its launch quality](https://x.com/openuidev/status/2132890938615771284). | Present a finished interaction, not a tour of development menus. |
| [Inkform](https://x.com/openuidev/status/2132890939110621324) caught attention in the opening seconds with a sketch becoming an object. | Open on the lever moving and the signal changing. No chat history, waiting spinner or introductory slide. |
| [Design your room](https://x.com/openuidev/status/2132890939685269908) earned praise for visual assembly and changing light without narration. | Let the viewer see useful controls arrive progressively. The action should still read on mute. |
| [RackSmith](https://x.com/openuidev/status/2132890940402536498) used its own output as part of the trailer. [Wat](https://x.com/openuidev/status/2132890941065175311) gave a simple utility a recognizable identity. | Use the actual renderer for the action and its proof. Keep one visual motif, such as a model-rail signal, rather than unrelated effects. |

The [showcase credits](https://x.com/openuidev/status/2133253323965055273) included eight identifiable Renderer entries, marked ★ below. These range from a 199-vote terminal to zero-vote LVGL and Luanti projects at the time of this snapshot. The presence of two separate Qt renderers is another reason not to infer a formal shortlist from a montage.

## Which idea survived scrutiny?

**The field argument** favored editable native Blockly blocks after ruling out a new audio rack. **The systems argument** favored a retained PixiJS scene: first an instrument, then a model railway. Each approach had to survive two questions: is this actually a new stack, and can someone run an ordinary OpenUI program without the showpiece?

1. **Native musical instrument, JUCE or Pure Data.** An instrument that can be played before it finishes assembling is memorable. But [RackSmith](https://github.com/Pranav-Karra-3301/racksmith), [Phosphor](https://github.com/Haseo97/openui-phosphor), [YuE](https://github.com/loves96617665/yue-openui-studio), [Patchbay](https://github.com/Alvinagustus/patchbay-console), [Suitcase](https://github.com/lajoonpark/suitcase) and [Underfoot](https://github.com/webnomous/underfoot) already occupy nearby ground across tracks. Native desktop audio also raises the cost of reproducing the demo. Reject the theme, not the platforms’ eligibility.
2. **A Blockly circuit you can take apart while it streams.** Real editable fields could have made a strong new surface. The counterargument held: arbitrary dashboards need much more than editable labels and sockets. Once a user rewires a node, a later chunk has two competing sources of truth. An overlay of user edits could reconcile that, but proving those semantics and the full widget set would compete for the same engineering time. Reject for this entry.
3. **PixiJS switchyard.** A retained scene graph and native event dispatch are more than immediate-mode Canvas. But a broader search found [Ptah OUL](https://github.com/jdfsank/ptah-oul), an OpenUI Lang editor with a PixiJS 8 rendering package. Even if its game dialect differs, that is an avoidable prior-art risk. Absence from the leaderboard alone was insufficient.
4. **Babylon.js GUI switchyard. Both reviews agreed.** [Babylon’s own GUI](https://doc.babylonjs.com/features/featuresDeepDive/gui/gui) has persistent controls, event observables and a texture that can draw directly to a mesh or work full-screen. Unlike Blockly, the target already has native form controls. Unlike PixiJS, a check of the integrations list, all 70 Renderer READMEs, the public field and targeted GitHub searches for [Babylon.js](https://github.com/search?q=%22OpenUI+Lang%22+%22Babylon.js%22+in%3Areadme&type=repositories) and [BabylonJS](https://github.com/search?q=%22OpenUI+Lang%22+%22babylonjs%22+in%3Areadme&type=repositories) did not surface an existing renderer. The one apparent match was a [directory of unrelated projects](https://github.com/dodomouse/ai-station). That lowers the risk; it does not prove worldwide uniqueness or future eligibility.

**The deciding test:** If a developer removes every locomotive, the package should still render a useful interface. If they remove the OpenUI program, there should be no working dispatch controls left. That separates an engine adapter from a game with ornamental AI.

## Build brief and proof plan

This is a proposed acceptance checklist. It is deliberately stricter than the entry requirements.

- **One program, two places.** Use one evaluation/session per message. Mount two keyed Babylon GUI control trees, one full-screen and one on a scene mesh. The same form state and action dispatcher should serve both. Keep the scene’s route logic outside the package; use explicit host bindings rather than project-specific branches in the renderer. Console chrome may be HTML, but rendered answer widgets should be Babylon controls.
- **Let the user interrupt.** Place an early stock control before forward-referenced siblings. Show text arriving in incomplete chunks, but never enable an incomplete action. Allow a route change before the end of the program. Stream an edit that inserts another row or chart. Check focus, caret, scroll, selected value, pointer release and identity of unchanged controls. The locomotive should not reset.
- **Prove breadth honestly.** Follow the [specification](https://www.openui.com/docs/openui-lang/specification), [standard signatures](https://www.openui.com/docs/openui-lang/syntax) and [upstream fixtures](https://github.com/thesysdev/openui/tree/main/spec). Pin versions. Separate parser/runtime results from native rendering, mounted controls from parent-consumed data, and full support from partial support. Validate forms, state and expressions, tables, charts, actions, queries, mutations, error recovery and edits. A loading label is not a chart.
- **Give evaluators a reproduction path.** Start from a clean install. Offer a labeled deterministic stream with no paid key, an input for arbitrary source and a real chunk-stream API. Compare completed output with the one-shot equivalent under one-character, seeded irregular and whole-statement splits. Test UTF-8 boundaries and cancellation. Run real pointer and keyboard interactions in a WebGL-capable browser, not only a headless scene stub. Report the first usable byte or character, edit behavior, side-effect count and test conditions. Confirm teardown detaches observers.
- **Finish the minute.** 0–5 s: throw the switch while the answer is incomplete. 5–20 s: pull back to show both surfaces and the train taking the new route. 20–35 s: add a late control; let the viewer see that an edit or drag survived. 35–48 s: use the other surface and visibly demonstrate one host action. 48–60 s: replace the railway program with an ordinary validated form and give the exact install command. Prefer an uninterrupted real interaction to a montage of simulated transitions.

Before entering, refresh the [integrations directory](https://www.openui.com/docs/integrations), search new leaderboard rows and rerun the install and browser tests against the commit being submitted. This snapshot cannot see private builds, unlisted entries or later changes.

## All 71 Renderer listings

**Method.** Followed every cursor of the public [all-track feed](https://www.burnthechat.com/api/leaderboard) (9 pages) and [Renderer feed](https://www.burnthechat.com/api/leaderboard?track=renderer) (3 pages). Deduplication by public project ID produced the same 71 Renderer IDs in both traversals. Overall ranks and votes below use the Renderer pass, 03:17:25–03:17:37 UTC. The full sweep ended at 03:18:10 UTC. Each listing and all 70 available project READMEs were checked for the target and distinguishing claims. No competitor code was executed; this was not a frame-by-frame review of every video.

The six groups below are editorial, not official subcategories. Rank is **overall**, not within Renderer. Verified is the event feed’s boolean, not a technical audit. ★ means mentioned by the organizer in the showcase credits, not voted a winner. Select the project name for its official listing, including its demo link where supplied, or the adjacent repo for installation and evidence.

### Web frameworks, publishing and browser tools (6)

| Rank | Votes | Verified | Entry | What the entry does |
| ---: | ---: | :---: | --- | --- |
| 2 | 1,008 | Yes | [openui-solid](https://www.burnthechat.com/leaderboard/?project=d6d88cae-30c3-40dc-afe1-b858f154b7cb) · [repo](https://github.com/MandalorianBatman/openui-solid) | Solid 2; standard component registry, interactive fixture suite. |
| 33 | 22 | Yes | [openui-custom-elements-lang](https://www.burnthechat.com/leaderboard/?project=6ee6ef71-7900-49d2-81f2-1efc585dc777) · [repo](https://github.com/mathijsprovoost/openui-custom-elements-lang) | Framework-free custom elements supplied by the host. |
| 62 | 4 | Yes | [OpenUI for Drupal](https://www.burnthechat.com/leaderboard/?project=0c44a5c5-15d8-473c-87db-a24088d48bfa) · [repo](https://github.com/ronaldtebrake/drupal_mcp_apps) | Drupal Single Directory Components and Twig with access controls. |
| 103 | 1 | Yes | [effect-ui-openui](https://www.burnthechat.com/leaderboard/?project=f3889b71-3478-48dd-9a9f-e2fd0179904e) · [repo](https://github.com/knownasilya/effect-ui-openui) | Effect/UI bindings with component definitions and prompt generation. |
| 129 | 1 | Yes | [OpenUI for WordPress](https://www.burnthechat.com/leaderboard/?project=cfee6cb9-04ba-48da-bb1a-5e51621ab992) · [repo](https://github.com/yigitcankzl/openui-wordpress) | WordPress; Gutenberg blocks, WooCommerce and the Interactivity API. |
| 200 | 0 | Yes | [OpenUI Console](https://www.burnthechat.com/leaderboard/?project=5e04e110-9ce6-416a-bb10-d0101e15d117) · [repo](https://github.com/Vikas-Maur/openui-console) | Browser DevTools; custom formatters and keyboard actions. |

### Terminal, editor and notebook (10)

| Rank | Votes | Verified | Entry | What the entry does |
| ---: | ---: | :---: | --- | --- |
| 9 | 249 | Yes | [OpenUi-Texual](https://www.burnthechat.com/leaderboard/?project=0be7fbce-853d-456f-ae5c-4ec2b8b7f245) · [repo](https://github.com/ivarunchaudhary/openui-textual) | Python Textual; terminal tables, charts and interactive forms. |
| 10 | 240 | Yes | [openui-go](https://www.burnthechat.com/leaderboard/?project=255f0c4e-4d94-4d27-b371-6132b0775578) · [repo](https://github.com/Nirikshak01/openui-go) | Go single binary with Bubble Tea, Lip Gloss and terminal images. |
| 12 | 199 | Yes | [openui-vi](https://www.burnthechat.com/leaderboard/?project=2d397378-eaf4-40ab-b307-11afd3ca7942) · [repo](https://github.com/Nirikshak01/openui-vi) ★ | Vim-style Python terminal with split panes, not a Neovim plugin. |
| 54 | 5 | Yes | [OpenUI Jupyter](https://www.burnthechat.com/leaderboard/?project=28ae9594-aab6-4aae-9a8e-2028c47303e7) · [repo](https://github.com/Xuefeng-Zhu/openui-jupyter) | Jupyter widgets, bidirectional Python bindings and pandas queries. |
| 68 | 3 | Yes | [openui-terminal](https://www.burnthechat.com/leaderboard/?project=a8ecb337-97fc-4c65-aaf5-d8d45f9ca437) · [repo](https://github.com/phileas98/openui-terminal) | Terminal agents; dashboards, diffs, forms and media. |
| 76 | 2 | Yes | [textual-openui](https://www.burnthechat.com/leaderboard/?project=24e97256-1675-47ac-8453-25b1fc118530) · [repo](https://github.com/vanta-jack/textual-openui) | Textual; Python streaming widgets, metrics and form fields. |
| 80 | 2 | Yes | [Go Lang](https://www.burnthechat.com/leaderboard/?project=913d844e-8e76-4d51-bf4b-44edcc08435d) · [repo](https://github.com/Markgatcha/go-lang) | Go terminal; assembles a component tree by statement. |
| 96 | 1 | Yes | [openui-tui](https://www.burnthechat.com/leaderboard/?project=47ba73b5-cca3-47b0-a252-1fc9df7a6095) · [repo](https://github.com/NgDG24/openui-tui) | Python terminal; Braille charts, state, tools and edit patches. |
| 107 | 1 | Yes | [OpenUI Obsidian Renderer](https://www.burnthechat.com/leaderboard/?project=e0c1293f-c4bc-406d-92fd-c2f0be4aad40) · [repo](https://github.com/Xuefeng-Zhu/openui-obsidian) | Obsidian notes; editable embedded blocks and sidebar. |
| 108 | 1 | Yes | [rillbuf](https://www.burnthechat.com/leaderboard/?project=bde8709e-53c3-4cc5-927b-422ec2bc0431) · [repo](https://github.com/aoyamari/rillbuf) | Emacs buffers; folding, minibuffer forms and syntax highlighting. |

### Device, desktop and embedded GUI (24)

| Rank | Votes | Verified | Entry | What the entry does |
| ---: | ---: | :---: | --- | --- |
| 17 | 92 | Yes | [harmony-openui](https://www.burnthechat.com/leaderboard/?project=01ccabae-040d-46d9-80a9-7a84f9624a1c) · [repo](https://github.com/hreyulog/harmony-openui) | HarmonyOS ArkUI via AGenUI; actions return to the host. |
| 22 | 74 | Yes | [gpui-openui (Windows-first)](https://www.burnthechat.com/leaderboard/?project=080b1e6f-ee19-47e8-9893-837aad39a04b) · [repo](https://github.com/sameerbandaru/gpui-openui) | GPUI, Windows-first; standard controls via a Cargo dependency. |
| 26 | 57 | Yes | [openui-gpui](https://www.burnthechat.com/leaderboard/?project=086962d8-5ba9-4591-a219-622fcb40c8d8) · [repo](https://github.com/haowjy/openui-gpui) | GPUI in Rust; streamed pages with the default component set. |
| 48 | 8 | Yes | [OpenUI Exact](https://www.burnthechat.com/leaderboard/?project=d5797f35-708b-456b-965a-6fc58a215eb9) · [repo](https://github.com/gabimoncha/openui-exact) ★ | Expo Exact; a shared adapter across its supported targets. |
| 49 | 6 | Yes | [openui-qt](https://www.burnthechat.com/leaderboard/?project=61ce7216-940a-4671-8cd2-ac225f600405) · [repo](https://github.com/itsolaph/openui-qt) ★ | Qt6 via PySide6; retains focus and caret when widgets arrive. |
| 67 | 4 | No | [openui-rune](https://www.burnthechat.com/leaderboard/?project=5b7e3894-d2dc-4368-9091-15e4ba080b7b) · [repo](https://github.com/Aniket-508/openui-rune) | Rune UI in Rust; native view adapter. |
| 83 | 2 | Yes | [openui-gtk](https://www.burnthechat.com/leaderboard/?project=644478fe-98ad-4dcd-82cd-f2c22e63883f) · [repo](https://github.com/yigitcankzl/openui-gtk) | GTK4 in Rust; retained widgets and MCP data sources. |
| 101 | 1 | Yes | [OpenUI-native-rs](https://www.burnthechat.com/leaderboard/?project=55343dea-6923-4dc5-a00e-ba682a1f65c2) · [repo](https://github.com/maxmaster55/openui-weaver) | Rust soft-rendered pixels for Wayland/X11; 62/82 types claimed. |
| 110 | 1 | Yes | [openui-imgui](https://www.burnthechat.com/leaderboard/?project=ff17b22a-7366-4663-948d-b0fc3caf246d) · [repo](https://github.com/mevlanayalcin/openui-imgui) | Dear ImGui + ImPlot; native GPU and WebAssembly builds. |
| 116 | 1 | Yes | [OpenMind harness](https://www.burnthechat.com/leaderboard/?project=40b2a965-b301-4515-b408-6cadd259486c) · [repo](https://github.com/tjcrims0nx/omh-qt-renderer) | OpenMind; Qt Widgets prototype in PySide6. |
| 121 | 1 | Yes | [openui-qt (Qt Quick)](https://www.burnthechat.com/leaderboard/?project=d8878a97-cd5b-4191-ab71-f2134ea592f8) · [repo](https://github.com/0xNoramiya/openui-qt) ★ | Qt Quick; differential tests of intermediate stream results. |
| 126 | 1 | Yes | [OpenUI Apple](https://www.burnthechat.com/leaderboard/?project=5ee61af1-08de-4c7d-a531-f3dc9ae91cf1) · [repo](https://github.com/ahmedfahim21/OpenUIApple) | AppKit; Mac controls, PDF, maps and companion Apple surfaces. |
| 136 | 1 | Yes | [naxui openui](https://www.burnthechat.com/leaderboard/?project=99a968dc-e739-4f22-8cb2-8148123b93a5) · [repo](https://github.com/wzzc-dev/naxui/tree/main/openui) | NaxUI; native layout retaining the last coherent tree. |
| 152 | 0 | Yes | [OpenUI GPUI](https://www.burnthechat.com/leaderboard/?project=997da055-11cc-4766-84f3-c88f3abf0c41) · [repo](https://github.com/ganeshmshetty/openui-gpui) | Rust GPUI; native desktop kit claiming 86 components. |
| 158 | 0 | Yes | [ZigUI Lang](https://www.burnthechat.com/leaderboard/?project=8bc49425-903e-4b57-956c-5be9dcacd394) · [repo](https://github.com/adityavardhansharma/openui-zig) | Zig; desktop via dvui plus a terminal surface. |
| 166 | 0 | Yes | [OpenUI for LVGL](https://www.burnthechat.com/leaderboard/?project=b3f57f04-eee0-4fe3-8915-cb1f0c0ab32c) · [repo](https://github.com/AswinWebDev/openui-lvgl) ★ | LVGL; native embedded controls with a standard-library mapping. |
| 169 | 0 | Yes | [Spool](https://www.burnthechat.com/leaderboard/?project=76d0bd51-3942-4498-a857-de4361f8154e) · [repo](https://github.com/lyjlcbhtq/openui-spool) | Python/Tk; type a passenger name before seat options arrive. |
| 173 | 0 | Yes | [OpenUI for Powershell](https://www.burnthechat.com/leaderboard/?project=1fbb9085-41db-4e5f-bfd2-abceca886c48) · [repo](https://github.com/amit-ksh/openui-powershell) | PowerShell cmdlet; WPF controls from a shell pipeline. |
| 181 | 0 | Yes | [openui-avalonia](https://www.burnthechat.com/leaderboard/?project=7f62e0a4-6cd2-4b35-8185-57d9ddf4b1c2) · [repo](https://github.com/Alvinagustus/openui-avalonia) | Avalonia with Skia; .NET desktop runtime. |
| 191 | 0 | Yes | [openui-loom](https://www.burnthechat.com/leaderboard/?project=4b54af4c-f64b-449e-a252-3c90112662b6) · [repo](https://github.com/s546126/openui-loom) | Telegram Loom; macOS Core Animation and Metal. |
| 196 | 0 | Yes | [openui-rune](https://www.burnthechat.com/leaderboard/?project=db3a6dae-9f13-4907-9b2f-fba726ec842e) · [repo](https://github.com/ajac-zero/openui-rune) | Rune; edit a record sleeve before the stream completes. |
| 201 | 0 | Yes | [OpenUI.WPF](https://www.burnthechat.com/leaderboard/?project=4934999d-5c21-4294-a209-65bddb26caff) · [repo](https://github.com/Nandan-D14/openUI.WPF) | WPF on .NET; retained Windows controls and native chart drawing. |
| 202 | 0 | Yes | [Glint · OpenUI for LVGL](https://www.burnthechat.com/leaderboard/?project=d364ce31-7efb-4ff8-b022-1461d6f53cc7) · [repo](https://github.com/webnomous/openui-lvgl) | LVGL; a ferry selection survives timetable changes. |
| 209 | 0 | Yes | [MoUI OpenUI](https://www.burnthechat.com/leaderboard/?project=f6749bb1-3f3f-40ef-895c-f6ab21018b17) · [repo](https://github.com/wzzc-dev/MoUI/tree/main/moui_openui) | MoUI; host-independent parser and in-process interactions. |

### Engines and spatial interfaces (16)

| Rank | Votes | Verified | Entry | What the entry does |
| ---: | ---: | :---: | --- | --- |
| 28 | 34 | Yes | [openui-godot](https://www.burnthechat.com/leaderboard/?project=c0ed4ae9-8deb-4fbf-849f-a5c7f94194b1) · [repo](https://github.com/Pranav-Karra-3301/openui-godot) | Godot 4; 88 controls claimed, custom charts, editor dock and scenes. |
| 44 | 11 | Yes | [OpenUI for Minecraft Servers](https://www.burnthechat.com/leaderboard/?project=d80cbcf2-aaee-499f-beb1-f151a0f652da) · [repo](https://github.com/fHpro0/openui-minecraft) | Minecraft Paper; interact with in-world walls using the crosshair. |
| 57 | 4 | Yes | [openui-love2d](https://www.burnthechat.com/leaderboard/?project=6de162b6-55a6-49d5-99cf-02f370999658) · [repo](https://github.com/Alvinagustus/openui-love2d) ★ | LÖVE 2D; game HUD and auto-layout library in Lua. |
| 69 | 3 | Yes | [OpenUI Arcade](https://www.burnthechat.com/leaderboard/?project=dea67f0e-32e8-44e3-8097-4918c7088b1f) · [repo](https://github.com/Llompi/openui-arcade) ★ | Canvas 2D pixel art; 31 themed types plus a standard dialect. |
| 89 | 2 | Yes | [Netra](https://www.burnthechat.com/leaderboard/?project=b7a92ecd-6d21-494d-aec7-de8558d78aad) · [repo](https://github.com/Amon20044/netra-generative-ui) | Netra; integrated forms, data visualizations and 3D showrooms. |
| 111 | 1 | Yes | [openui-godot](https://www.burnthechat.com/leaderboard/?project=43a7e3f6-d6a9-4ead-bcbb-854e413625ff) · [repo](https://github.com/Chinteyley/openui-godot) | Godot 4; pure GDScript parser and 28 controls claimed. |
| 115 | 1 | Yes | [OpenUI for Godot](https://www.burnthechat.com/leaderboard/?project=0c683a91-f7c9-4591-875b-8e55fdb54ace) · [repo](https://github.com/yigitcankzl/openui-godot) | Godot; one program as panels or interactive tabletop pieces. |
| 122 | 1 | Yes | [OpenUI XR](https://www.burnthechat.com/leaderboard/?project=ce41a106-db21-46ff-b34c-b3b272a61d74) · [repo](https://github.com/Sarcastic-Soul/openui-xr) | Three.js/WebXR; 3D components in a scene rather than DOM overlays. |
| 128 | 1 | Yes | [OpenUI Craft](https://www.burnthechat.com/leaderboard/?project=561d83b4-5a91-4b4b-a340-07c587b94760) · [repo](https://github.com/yigitcankzl/openui-craft) | Minecraft; multiple in-world surfaces, redstone and menus. |
| 131 | 1 | Yes | [openui-pico-spatial](https://www.burnthechat.com/leaderboard/?project=e4d211e0-542a-4350-ac6b-8c937f150954) · [repo](https://github.com/s546126/openui-pico-spatial) | PICO spatial SDK; window, toolbar and volumetric scene. |
| 132 | 1 | Yes | [openui-realitykit](https://www.burnthechat.com/leaderboard/?project=3be347bf-4ffa-4b9e-b791-5429dc1556ff) · [repo](https://github.com/s546126/openui-realitykit) | RealityKit; mesh charts, entities and view attachments. |
| 151 | 0 | Yes | [OpenUI Godot Renderer](https://www.burnthechat.com/leaderboard/?project=98e52375-ea38-49b4-a93b-f1e84826a055) · [repo](https://github.com/Xuefeng-Zhu/openui-godot) | Godot; native forms, date pickers and paginated controls. |
| 162 | 0 | Yes | [OpenUI for Unity](https://www.burnthechat.com/leaderboard/?project=07984cc2-160d-4148-9a9a-ece51a8817c4) · [repo](https://github.com/Naazimsnh02/openui-unity) | Unity UI Toolkit; editing, actions and in-world screens. |
| 171 | 0 | Yes | [OpenUI For Godot](https://www.burnthechat.com/leaderboard/?project=bf6af4c0-d698-4933-b043-aacb6ac8df88) · [repo](https://github.com/amit-ksh/openui-godot) | Godot; editor dock with a reusable pure GDScript runtime. |
| 183 | 0 | Yes | [openui_renderer_unity](https://www.burnthechat.com/leaderboard/?project=3ab957b5-bc6d-4378-82e6-a3ec77739a99) · [repo](https://github.com/hieple7985/openui_renderer_unity) | Unity; uGUI renderer with its own parser. |
| 187 | 0 | Yes | [openui-luanti](https://www.burnthechat.com/leaderboard/?project=bad2fca9-f858-4a79-a271-726d757d84f0) · [repo](https://github.com/depapp/openui-luanti) ★ | Luanti; physical game mechanisms become form controls and charts. |

### Creative tools and live workspaces (14)

| Rank | Votes | Verified | Entry | What the entry does |
| ---: | ---: | :---: | --- | --- |
| 35 | 21 | Yes | [OpenUI Video Renderer](https://www.burnthechat.com/leaderboard/?project=5e366f6b-756c-4850-8eac-af3dbc98cf1d) · [repo](https://github.com/saravanan10393/openui-renderer-rs) | Rust with fframes; turns a program into video scenes. |
| 36 | 20 | Yes | [OpenUI for Figma](https://www.burnthechat.com/leaderboard/?project=8d6b0727-6e4b-4d83-b0f6-362199b5bcae) · [repo](https://github.com/harshkasat/openui-figma) | Figma/FigJam widget; working controls become editable design layers. |
| 41 | 13 | Yes | [Skritch](https://www.burnthechat.com/leaderboard/?project=596a5c9c-6c8a-4691-b95d-6ea596179395) · [repo](https://github.com/Nirikshak01/skritch) | Canvas 2D + Rough.js; hand-drawn controls with custom hit-testing. |
| 50 | 6 | No | [Egaku](https://www.burnthechat.com/leaderboard/?project=5f0f4849-ff4f-48bc-a65d-2264821820ea) · [repo](https://github.com/Nirikshak01/egaku) | Vector dialect and editor; two-way editing of poster layers. |
| 51 | 5 | Yes | [OpenUI Blender Renderer](https://www.burnthechat.com/leaderboard/?project=c940bc53-5271-46a6-910d-9ebe45610aec) · [repo](https://github.com/himanshu748/openui-blender) | Blender panels for scene controls and a Tripo asset workflow. |
| 118 | 1 | Yes | [OpenUI for Excel](https://www.burnthechat.com/leaderboard/?project=22a01c04-3b6c-483f-8c07-099bbb4d0bf0) · [repo](https://github.com/kelsies195c/openui-excel) | Excel; durable cells, tables, charts, formulas and input validation. |
| 120 | 1 | Yes | [OpenUI for Home Assistant](https://www.burnthechat.com/leaderboard/?project=6968b759-2877-4313-99e0-7d8aa3247d06) · [repo](https://github.com/yigitcankzl/openui-home-assistant) | Home Assistant; live device cards that can become a dashboard. |
| 139 | 1 | No | [Kintax](https://www.burnthechat.com/leaderboard/?project=953e8cfe-595c-41fc-9ccd-dda73d3faf20) · [repo](https://github.com/Nirikshak01/kintax) | Motion graphics, aspect-ratio reflow and a video export server. |
| 172 | 0 | Yes | [OpenUI for Blender](https://www.burnthechat.com/leaderboard/?project=e60f617d-e2c8-438e-bbca-25dd39564e74) · [repo](https://github.com/amit-ksh/openui-blender) | Blender; native sidebar panels via a Python extension. |
| 177 | 0 | Yes | [OpenUI for Excalidraw](https://www.burnthechat.com/leaderboard/?project=2423dd16-f7c0-4893-820f-2d4bacac1533) · [repo](https://github.com/Sarcastic-Soul/openui-excalidraw) | Excalidraw shapes retain working toggles, selects and sliders. |
| 178 | 0 | Yes | [OpenUI for Home Assistant](https://www.burnthechat.com/leaderboard/?project=3ebdec98-4f1e-45fd-8486-b7e9a99389e4) · [repo](https://github.com/Sarcastic-Soul/openui-home-assistant) | Home Assistant; dashboard widgets operate real devices. |
| 179 | 0 | Yes | [OpenUI for Notion](https://www.burnthechat.com/leaderboard/?project=81fea0db-e24e-4f29-901d-2df65654efd6) · [repo](https://github.com/Sarcastic-Soul/openui-notion) | Notion; synchronized native page blocks and editable values. |
| 180 | 0 | Yes | [OpenUI for Excel](https://www.burnthechat.com/leaderboard/?project=8502c9ee-bfe5-4556-b1da-93e5d59675de) · [repo](https://github.com/Sarcastic-Soul/openui-excel) | Excel; live spreadsheet with named fields, formulas and charts. |
| 205 | 0 | Yes | [Blender Lang](https://www.burnthechat.com/leaderboard/?project=89e08e52-741f-4e9a-9cb4-70db3abba77e) · [repo](https://github.com/Marc-Dvci/blender-lang) | Blender; pin controls, retarget objects and discover tools. |

### No usable repository listed (1)

| Rank | Votes | Verified | Entry | What the entry does |
| ---: | ---: | :---: | --- | --- |
| 141 | 0 | No | [test](https://www.burnthechat.com/leaderboard/?project=40f3bfa7-3606-4c11-ad27-07fd00e35139) | Placeholder. The repository field points to the YouTube homepage. |
