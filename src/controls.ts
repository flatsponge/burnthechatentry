import { Control } from "@babylonjs/gui/2D/controls/control.js";
import { Container } from "@babylonjs/gui/2D/controls/container.js";
import { Rectangle } from "@babylonjs/gui/2D/controls/rectangle.js";
import { TextBlock } from "@babylonjs/gui/2D/controls/textBlock.js";
import { Button } from "@babylonjs/gui/2D/controls/button.js";
import { RadioButton } from "@babylonjs/gui/2D/controls/radioButton.js";
import { Checkbox } from "@babylonjs/gui/2D/controls/checkbox.js";
import { Slider } from "@babylonjs/gui/2D/controls/sliders/slider.js";
import { InputText } from "@babylonjs/gui/2D/controls/inputText.js";
import { InputPassword } from "@babylonjs/gui/2D/controls/inputPassword.js";
import { Line } from "@babylonjs/gui/2D/controls/line.js";
import type { OpenUIMessage } from "./message.js";
import type { Box, Bounds, Theme } from "./layout.js";

export interface NativeRecord {
  readonly path: string;
  readonly control: Control;
  readonly box: Box;
  /** Absolute bounds in the content's logical coordinates, before scroll. */
  readonly bounds: Bounds;
}
type RecordEntry = { -readonly [K in keyof NativeRecord]: NativeRecord[K] };
const px = (v: number) => v + "px";

export function place(c: Control, b: Bounds) {
  c.horizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
  c.verticalAlignment = Control.VERTICAL_ALIGNMENT_TOP;
  c.left = px(b.x); c.top = px(b.y);
  c.width = px(b.width); c.height = px(b.height);
}

/**
 * A keyed native-control reconciler, one per ADT. Geometry updates never detach a node;
 * onTextChanged/onValueChanged are installed once and read the latest evaluated props.
 */
export class ControlTree {
  private live = new Map<string, RecordEntry>();
  private writing = false;
  private keyboard = true;
  private returnSelectFocus?: string;
  onFocus?: (record: NativeRecord) => void;
  set keyboardEnabled(value: boolean) {
    if (this.keyboard === value) return;
    this.keyboard = value;
    let i = 0;
    for (const entry of this.live.values()) this.tab(entry, ++i);
  }
  private tab(entry: RecordEntry, index: number) {
    if (!["slider", "radio", "input", "password", "checkbox", "button"].includes(entry.box.kind)) return;
    const c = entry.control;
    c.tabIndex = this.keyboard && entry.box.active !== false ? index : -1;
  }

  constructor(readonly parent: Container, readonly message: OpenUIMessage, readonly theme: Theme) {}

  get records(): readonly NativeRecord[] { return [...this.live.values()]; }

  render(root: Box) {
    this.writing = true;
    const next = new Map<string, RecordEntry>();
    try {
      const visit = (b: Box, parent: Container, prefix: string, x: number, y: number) => {
        const path = prefix + "/" + encodeURIComponent(b.id) + ":" + b.kind;
        const entry = this.live.get(path) || this.create(b, path, parent);
        entry.box = b;
        entry.bounds = { x: x + b.x, y: y + b.y, width: b.width, height: b.height };
        next.set(path, entry);
        this.sync(entry);
        this.tab(entry, next.size);
        for (const child of b.children) visit(child, entry.control as Container, path, x + b.x, y + b.y);
      };
      if (root.height > 0) visit(root, this.parent, "", 0, 0);

      // Preserve keyboard ownership when a selection closes, without stealing focus
      // from another projection, a field being edited, or the source editor.
      const host = this.parent.host;
      const previousFocus = [...this.live.values()].find(record => record.control === host?.focusedControl);
      const lostFocus = Boolean(previousFocus && !next.has(previousFocus.path));
      const select = this.returnSelectFocus ?? (lostFocus ? previousFocus?.box.selectScope : undefined);
      if (lostFocus && host) host.focusedControl = null;
      // Remove leaves first. Disposing a container recursively before its descendants can
      // otherwise release the same focus/capture target more than once.
      for (const [key, old] of [...this.live].reverse()) if (!next.has(key)) old.control.dispose();
      this.live = next;
      this.returnSelectFocus = undefined;
      const trigger = select && [...next.values()].find(record => record.box.selectScope === select && record.box.selectRole === "trigger");
      if (trigger && this.keyboard && (lostFocus || !host?.focusedControl || host.focusedControl === previousFocus?.control)) {
        host?.moveFocusToControl(trigger.control);
      } else if (lostFocus && this.keyboard) {
        const scopeChanged = previousFocus!.path.startsWith("/%24modal-surface:") !==
          [...next.keys()].some(path => path.startsWith("/%24modal-surface:"));
        if (scopeChanged) {
          const first = [...next.values()].find(record => record.control.tabIndex >= 0);
          if (first) host?.moveFocusToControl(first.control);
        }
      }
    } finally { this.writing = false; }
  }

  private create(box: Box, path: string, parent: Container) {
    const name = box.node?.statementId ?? path;
    let c: Control;
    const change = (next: unknown) => {
      if (this.writing) return;
      const b = entry.box;
      if (b.node) this.message.change(b.node, next, b.form);
    };
    const press = () => {
      const b = entry.box;
      if (!b.active) return;
      if (b.selectRole === "option") this.returnSelectFocus = b.selectScope;
      b.invoke?.();
    };
    switch (box.kind) {
      case "text": c = new TextBlock(name); c.isHitTestVisible = false; break;
      case "box": {
        c = new Rectangle(name);
        c.onPointerDownObservable.add((_, event) => {
          if (event.target === c) entry.box.invoke?.();
        });
        break;
      }
      case "line": c = new Line(name); break;
      case "button":
        c = Button.CreateSimpleButton(name, "");
        c.onPointerClickObservable.add(press);
        break;
      case "input":
      case "password":
        c = box.kind === "input" ? new InputText(name) : new InputPassword(name);
        (c as InputText).onTextChangedObservable.add(input => change(input.text));
        break;
      case "slider":
        c = new Slider(name);
        (c as Slider).onValueChangedObservable.add(change);
        break;
      case "radio":
        c = new RadioButton(name);
        (c as RadioButton).onIsCheckedChangedObservable.add(checked => { if (checked) change(entry.box.value); });
        break;
      case "checkbox":
        c = new Checkbox(name);
        (c as Checkbox).onIsCheckedChangedObservable.add(change);
        break;
    }
    const entry: RecordEntry = { box, control: c, path, bounds: box };
    c.onFocusObservable.add(() => {
      c.shadowColor = this.theme.positive; c.shadowBlur = 6;
      this.onFocus?.(entry);
    });
    c.onBlurObservable.add(() => { c.shadowBlur = 0; });
    c.onKeyboardEventProcessedObservable.add(e => {
      const b = entry.box;

      if (!this.keyboard || b.active === false) return;
      if (e.key === "Escape" && b.escape) {
        this.returnSelectFocus = b.selectScope;
        b.escape(); e.preventDefault(); return;
      }
      if (c instanceof InputText) return;
      if (b.selectScope && ["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) {
        const options = [...this.live.values()].filter(record => record.box.selectScope === b.selectScope && record.box.selectRole === "option");
        if (!options.length && b.selectRole === "trigger") press();
        else if (options.length) {
          const i = options.findIndex(search => search === entry);
          const n = options.length;
          const index = e.key === "Home" ? 0 : e.key === "End" ? n - 1
            : i < 0 ? (e.key === "ArrowUp" ? n - 1 : 0) : (i + n + (e.key === "ArrowUp" ? -1 : 1)) % n;
          c.host?.moveFocusToControl(options[index].control);
        }
        e.preventDefault(); return;
      }
      const confirm = e.key === "Enter" || e.key === " ";
      if (confirm && e.repeat) { e.preventDefault(); return; }
      if (c instanceof Button && confirm) press();
      else if (c instanceof RadioButton && confirm) c.isChecked = true;
      else if (c instanceof Checkbox && confirm) c.isChecked = !c.isChecked;
      else if (c instanceof Slider && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) {
        const step = c.step || (c.maximum - c.minimum) / 100;
        const sign = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 1;
        c.value = e.key === "Home" ? c.minimum : e.key === "End" ? c.maximum : c.value + sign * step;
      } else return;
      e.preventDefault();
    });
    parent.addControl(c);
    return entry;
  }

  private sync({ box: b, control: c, path }: RecordEntry) {
    const t = this.theme;
    if (c instanceof Line) {
      c.x1 = px(b.x); c.y1 = px(b.y);
      c.x2 = px(b.to![0]); c.y2 = px(b.to![1]);
      c.lineWidth = 2; c.color = b.color!;
      return;
    }
    place(c, b);
    if (c instanceof Button) {
      c.cornerRadius = 7;
      c.color = b.stroke ?? b.color!;
      c.thickness = b.stroke ? 1 : 0;
      c.background = b.fill!;
      c.hoverCursor = b.active ? "pointer" : "not-allowed";
      c.isReadOnly = !b.active;
      c.alpha = b.active ? 1 : .54;
      const label = c.textBlock!;
      label.text = b.text!;
      label.color = b.color!;
      label.fontSize = b.fontSize ?? 15; label.fontWeight = "770"; label.fontFamily = t.font;
      label.textWrapping = 2;
    } else if (c instanceof Rectangle) {
      c.background = b.fill ?? ""; c.thickness = b.stroke ? 1 : 0;
      c.color = b.stroke ?? t.border; c.cornerRadius = b.radius ?? 0;
      c.isPointerBlocker = !!b.invoke;
      c.hoverCursor = b.invoke ? "pointer" : "";
    } else if (c instanceof TextBlock) {
      c.text = b.text!;
      c.color = b.color!; c.fontSize = b.size!;
      c.fontWeight = String(b.weight ?? 500);
      c.fontFamily = b.mono ? t.mono : t.font;
      c.textWrapping = b.wrap ? 3 : 2;
      c.textHorizontalAlignment = b.align === "right" ? Control.HORIZONTAL_ALIGNMENT_RIGHT
        : b.align === "center" ? Control.HORIZONTAL_ALIGNMENT_CENTER : Control.HORIZONTAL_ALIGNMENT_LEFT;
    } else if (c instanceof InputText) {
      c.autoStretchWidth = false; c.margin = "9px"; c.thickness = 0;
      c.fontSize = 15; c.fontFamily = t.font; c.color = t.ink; c.background = t.field;
      c.focusedColor = t.ink; c.focusedBackground = t.field;
      c.placeholderText = b.text!; c.placeholderColor = t.muted;
      c.hoverCursor = b.active === false ? "not-allowed" : "text";
      c.isReadOnly = b.active === false;
      // Reassigning text can reset the caret and selection. Never write an echo.
      if (c.text !== b.value) c.text = String(b.value);
    } else if (c instanceof Slider) {
      c.minimum = b.min!; c.maximum = b.max!; c.step = b.step!;
      c.color = t.accent; c.background = t.border; c.thumbColor = t.ink; c.borderColor = t.ink;
      c.isThumbCircle = true; c.thumbWidth = "17px"; c.barOffset = "12px";
      c.hoverCursor = "ew-resize";
      if (c.value !== b.value) c.value = Number(b.value);
    } else if (c instanceof RadioButton) {
      c.group = path.split("/").slice(0, -2).join("/");
      c.color = b.color!; c.background = t.field; c.checkSizeRatio = .65;
      c.thickness = 1.5; c.hoverCursor = "pointer";
      c.isChecked = !!b.checked;
    } else if (c instanceof Checkbox) {
      c.color = b.checked ? t.accent : t.muted; c.background = t.field;
      c.thickness = 1.5; c.hoverCursor = "pointer";
      c.isChecked = !!b.checked;
    }
  }

  dispose() {
    for (const entry of [...this.live.values()].reverse()) entry.control.dispose();
    this.live.clear();
  }
}
