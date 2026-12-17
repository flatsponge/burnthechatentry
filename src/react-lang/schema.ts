// Native subset of the default OpenUI component vocabulary, not a React renderer.
// Signatures follow @openuidev/react-ui 0.20.6. See docs/OPENUI-RECIPES.md.
import { action, createLibrary, defineAction, defineComponent } from "@openuidev/lang-core";
import { reactive } from "@openuidev/lang-core/runtime";
import { z } from "zod";
import type { Adapter, BabylonLibrary } from "../library.js";

export const openuiCompatibilityId = "babylon-openui-default-subset";
const str = z.string();
const num = z.number();
const bool = z.boolean();
const children = z.array(z.unknown()).describe("Ordered OpenUI child component references");
const flex = {
  direction: z.enum(["row", "column"]).optional(),
  gap: z.enum(["none", "xs", "s", "m", "l", "xl", "2xl"]).optional(),
  align: z.enum(["start", "center", "end", "stretch", "baseline"]).optional(),
  justify: z.enum(["start", "center", "end", "between", "around", "evenly"]).optional(),
  wrap: bool.optional()
};
const rules = z.object({
  required: bool.optional(), email: bool.optional(), url: bool.optional(), numeric: bool.optional(),
  min: num.optional(), max: num.optional(), minLength: num.optional(), maxLength: num.optional(),
  pattern: str.optional()
}).optional();

function def(name: string, component: Adapter, description: string, shape: z.ZodRawShape) {
  return defineComponent({ name, component, description, props: z.object(shape) });
}
const stack = def("Stack", "stack", "Flexible ordered layout. Start with root = Stack(...).", { children, ...flex });
const card = def("Card", "card", "Surface grouping related content.", { children, variant: z.enum(["card", "sunk", "clear"]).optional(), ...flex });
const header = def("CardHeader", "header", "Title and optional subtitle.", { title: str.optional(), subtitle: str.optional() });
const content = def("TextContent", "text", "Text; never HTML.", {
  text: str, size: z.enum(["small", "default", "large", "small-heavy", "large-heavy"]).optional()
});
const button = def("Button", "button", "Clickable action.", {
  label: str, action: action().optional(),
  variant: z.enum(["primary", "secondary", "tertiary"]).optional(),
  type: z.enum(["normal", "destructive"]).optional(),
  size: z.enum(["extra-small", "small", "medium", "large"]).optional()
});
const buttons = def("Buttons", "buttons", "Group of actions; row unless specified.", { buttons: z.array(button.ref), direction: flex.direction });
const input = def("Input", "input", "Input with optional validation and reactive binding.", {
  name: str, placeholder: str.optional(), type: z.enum(["text", "email", "password", "number", "url"]).optional(),
  rules, value: reactive(str.optional())
});
const selectItem = def("SelectItem", "option", "Selection value and its label.", { value: str, label: str });
const select = def("Select", "select", "Choose one SelectItem. Bind value to a reactive variable.", {
  name: str, items: z.array(selectItem.ref), placeholder: str.optional(), rules, value: reactive(str.optional()),
  size: z.enum(["small", "medium", "large"]).optional()
});
const control = def("FormControl", "field", "Field label, input and hint.", {
  label: str, input: z.union([input.ref, select.ref]), hint: str.optional()
});
const form = def("Form", "form", "Named validation scope. Fields display before actions.", {
  name: str,
  // The searchable CRUD documentation passes a bare Button for its create form.
  buttons: z.union([buttons.ref, button.ref]), fields: z.array(control.ref).default([])
});
const col = def("Col", "column", "One column. Values or renderable elements, e.g. @Each(rows, \"r\", Button(...)).", {
  label: str, data: z.unknown(), type: z.enum(["string", "number", "action"]).optional()
});
const table = def("Table", "table", "Column-oriented table.", { columns: z.array(col.ref) });
const seriesSchema = z.object({ category: str, values: z.array(num.nullable()) });
const series = defineComponent({ name: "Series", component: "series" as Adapter, description: "Named samples; null is a gap.", props: seriesSchema });
const chart = { labels: z.array(str), series: z.array(seriesSchema) };
const bar = def("BarChart", "bars", "Compare grouped or stacked numerical series.", {
  ...chart, variant: z.enum(["grouped", "stacked"]).optional(),
  xLabel: str.optional(), yLabel: str.optional(), height: num.optional(), stackGroups: z.record(str, str).optional()
});
const line = def("LineChart", "lines", "Display trends; native linear, natural or step interpolation.", {
  ...chart, variant: z.enum(["linear", "natural", "step"]).optional(),
  xLabel: str.optional(), yLabel: str.optional(), height: num.optional()
});
const tabItem = def("TabItem", "tab", "Stable tab value, button text and panel content.", { value: str, trigger: str, content: children });
const tabs = def("Tabs", "tabs", "Select one named panel.", { items: z.array(tabItem.ref) });
const icon = def("Icon", "icon", "Named local icon. The supported names are documented.", { name: str, category: str.optional() });
const tag = def("Tag", "badge", "Small label for a status or category.", {
  text: str, icon: z.optional(icon.ref), size: z.enum(["sm", "md", "lg"]).optional(),
  variant: z.enum(["neutral", "info", "success", "warning", "danger"]).optional()
});
const modal = def("Modal", "modal", "Modal surface; bind open to a reactive boolean.", {
  title: str, open: reactive(bool.optional()), children,
  size: z.enum(["sm", "md", "lg"]).optional()
});

/** An explicit, smaller dialect. Never guesses positional argument intent from source text. */
export const openuiBabylonLibrary: BabylonLibrary = createLibrary<Adapter, ReturnType<typeof defineAction>>({
  root: "Stack",
  id: openuiCompatibilityId,
  components: [stack, card, header, content, form, control, input, selectItem, select, button, buttons,
    table, col, bar, line, series, tabs, tabItem, icon, tag, modal]
});
