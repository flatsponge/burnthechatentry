import { action, createLibrary, defineComponent, defineAction, defineFunction, type Library } from "@openuidev/lang-core";
import { reactive } from "@openuidev/lang-core/runtime";
import { z } from "zod";

/** Component adapters are declarative. Extensions can reuse an adapter with a different signature. */
export type Adapter =
  | "card" | "stack" | "row" | "header" | "text" | "badge" | "metric" | "divider"
  | "progress" | "button" | "form" | "field" | "input" | "slider" | "checkbox"
  | "radio" | "option" | "bars" | "lines" | "series" | "table" | "column"
  | "buttons" | "select" | "tabs" | "tab" | "icon" | "modal";
export type BabylonLibrary = Library<Adapter>;

const str = z.string();
const num = z.number();
const scalar = z.union([str, num, z.boolean()]);
const children = z.array(z.unknown()).describe("Ordered component references, inline components, or text");
const rules = z.union([
  z.object({
    required: z.boolean().optional(), email: z.boolean().optional(), url: z.boolean().optional(),
    numeric: z.boolean().optional(), min: num.optional(), max: num.optional(),
    minLength: num.optional(), maxLength: num.optional(), pattern: str.optional()
  }), z.array(str)
]).optional();

function component(name: string, adapter: Adapter, description: string, shape: z.ZodRawShape) {
  return defineComponent({ name, props: z.object(shape), component: adapter, description });
}

const header = { title: str, subtitle: str.optional() };
const metric = { label: str, value: scalar, detail: str.optional() };
const text = { text: scalar, variant: z.enum(["body", "muted", "label", "title", "success", "error"]).optional() };
const option = component("RadioItem", "option", "One option with a stable value.", { label: str, value: scalar });
const series = component("Series", "series", "A named series for a bar or line chart.", { name: str, data: z.array(num) });
const column = component("Column", "column", "A table column, top to bottom.", { label: str, values: z.array(scalar) });
const chart = { labels: z.array(scalar), series: z.array(series.ref), variant: str.optional() };
const button = component("Button", "button", "Triggers an action, or sends its label to the host.", {
  label: str, action: action().optional(), variant: z.enum(["primary", "secondary", "ghost", "danger"]).optional(),
  disabled: z.boolean().optional()
});
const buttons = component("Buttons", "row", "A row of action buttons.", { children: z.array(button.ref) });

/**
 * A Babylon-oriented component library, not a clone of the React design system.
 * Positional order is part of the contract. The same object generates the model prompt,
 * validates source, and dispatches native adapters. No domain-specific component names.
 */
export const babylonLibrary = createLibrary<Adapter, ReturnType<typeof defineAction>>({
  root: "Card",
  id: "switchyard-babylon",
  components: [
    component("Card", "card", "A padded panel; preferred root.", { children }),
    component("Stack", "stack", "Vertical flow.", { children, gap: num.optional() }),
    component("Row", "row", "Equal-width cells, wrapping on narrow screens.", { children, gap: num.optional() }),
    component("Header", "header", "A heading with optional supporting text.", header),
    component("CardHeader", "header", "A panel heading.", header),
    component("TextContent", "text", "Plain text; never markup.", text),
    component("Text", "text", "Plain text.", text),
    component("Badge", "badge", "Short status.", { text: scalar, tone: z.enum(["neutral", "success", "warning"]).optional() }),
    component("Divider", "divider", "Horizontal rule.", {}),
    component("Metric", "metric", "A labeled number or reading.", metric),
    component("Stat", "metric", "A labeled number or reading.", metric),
    component("Progress", "progress", "Progress from zero to maximum (default 100).", { value: num, max: num.optional(), label: str.optional() }),
    button, buttons,
    component("Form", "form", "Named validation scope. Fields display before buttons.", { name: str, buttons: buttons.ref, children }),
    component("FormControl", "field", "A label over a field.", { label: str, control: z.unknown(), help: str.optional() }),
    component("Input", "input", "Single-line text field. Bind the final prop to $state.", {
      name: str, placeholder: str.optional(), type: str.optional(), rules, value: reactive(z.string().optional())
    }),
    component("Slider", "slider", "Numeric field, from min through max.", {
      name: str, min: num, max: num, step: num.optional(), value: reactive(z.number().optional()), unit: str.optional()
    }),
    component("Checkbox", "checkbox", "Boolean field.", {
      name: str, label: str, rules, value: reactive(z.boolean().optional())
    }),
    option,
    component("RadioGroup", "radio", "Select one of several RadioItems.", {
      name: str, items: z.array(option.ref), rules, value: reactive(scalar.optional())
    }),
    series,
    component("BarChart", "bars", "Grouped bars for category labels.", chart),
    component("LineChart", "lines", "Line series sharing a vertical scale.", chart),
    column,
    component("Table", "table", "Tabular values by column.", { columns: z.array(column.ref) })
  ],
  functions: [defineFunction({
    name: "Percent", description: "Part as a rounded percentage of total.",
    params: z.object({ part: num, total: num }), returns: num,
    fn: ({ part, total }) => total ? Math.round(100 * part / total) : 0
  })],
  actions: [defineAction({
    name: "Notify", description: "Send a named message to the host, never a network request.",
    params: z.object({ message: str })
  })]
});
