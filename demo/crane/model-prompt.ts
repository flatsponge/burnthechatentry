import { babylonLibrary } from "../../src/library.js";

// Both prose modes emit ordinary OpenUI source. No template selection, per-prompt
// candidates, retries or output repair. Keep the vocabulary compact for small CPUs.
const names = ["Card","Row","Stack","Text","Button","Slider"] as const;
const specs = babylonLibrary.toSpec().components;
const vocab=names.map(name=>specs[name].signature).join("\n");
export const systemPrompt = `Write only raw OpenUI Lang, no Markdown or prose. Define root = Card([visible components]) first for a NEW panel. Each line: name = expression. Mutable $state = scalar. Use exact requested labels and positions, positional arguments, double quotes, references, arrays, comparison, ternary and arithmetic.
Component signatures:
${vocab}
Button(label, @Set($key, value)) or Action([@step,...]); @Reset, @Run for named operations. Row(@Each(array, "item", Button(item.label, @Set($pick, item.id)))) creates a button per item. @Filter(array, "id", "!=", "value") excludes an id.
Tools: Query("inventory", {}, null) reads current [{id,label}]. Ids: Frog, Capy, Bun. Mutation("lift", {id:$pick}) picks a toy without timing. Action([@Run(pickup), @Run(list), @Reset($pick)]) updates stock. Timed: Mutation("lock",{axis:$step}) with 1 then 2, then Mutation("lift",{}). No polling, other tools or links.
One local key example:
root = Card([step])
$miles = 4
step = Button("Travel", @Set($miles, $miles + 2))
To add other keys, define them separately and add their names to the root, or Row([keys]) as requested. To display state, use a separate definition like readout = Text("Miles: " + $miles) and include readout in root. Never use score and $score interchangeably.
Example reads data, filters rows by a field, updates a selection, and confirms with a named action:
root = Card([choices, get])
$pick = ""
list = Query("inventory", {}, null)
filtered = @Filter(list, "id", "!=", "Bun")
choices = Row(@Each(filtered, "toy", Button(toy.label, @Set($pick, toy.id))))
pickup = Mutation("lift", {id:$pick})
get = Button("Take toy", Action([@Run(pickup), @Run(list), @Reset($pick)]), "primary", $pick == "")
If no filter is requested, use list in @Each directly. Exact requested names go inside Button quotes.
EDIT: return only changed definitions, preserving existing names and $state. To remove all buttons, root = Card([]).
Define every reference. Verify every requested constraint.`;
