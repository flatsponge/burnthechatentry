import { isElementNode, type ElementNode } from "@openuidev/lang-core";
import type { OpenUIMessage } from "./message.js";

export interface Theme {
  canvas: string; panel: string; field: string; border: string; ink: string; muted: string;
  accent: string; accentInk: string; positive: string; danger: string;
  font: string; mono: string;
}

export const signalTheme: Theme = {
  canvas: "#142E32", panel: "#1C393D", field: "#203F42", border: "#405B5B",
  ink: "#FFFDF2", muted: "#B4C6C2", accent: "#FF784E", accentInk: "#192C2B",
  positive: "#9EDABB", danger: "#FF9A81", font: "sans-serif", mono: "monospace"
};

export interface Bounds { x: number; y: number; width: number; height: number }
export type Kind = "box" | "text" | "button" | "input" | "password" | "slider" | "radio" | "checkbox" | "line";
export interface Box extends Bounds {
  id: string; kind: Kind; children: Box[];
  node?: ElementNode; form?: string;
  text?: string; size?: number; weight?: number; mono?: boolean;
  align?: "left" | "right" | "center"; wrap?: boolean;
  fill?: string; color?: string; stroke?: string; radius?: number;
  value?: unknown; min?: number; max?: number; step?: number;
  checked?: boolean; group?: string; active?: boolean; invoke?: () => void;
  to?: [number, number];
}

function box(id: string, x: number, y: number, width: number, height: number, data: Partial<Box> = {}): Box {
  return { id, x, y, width: Math.max(1, width), height, children: [], kind: "box", ...data };
}

export const display = (v: unknown) => ["number", "string", "boolean"].includes(typeof v) ? String(v) : "";
const finite = (n: unknown, fallback = 0) => typeof n === "number" && Number.isFinite(n) ? n : fallback;
const bounded = (n: unknown, lo: number, hi: number, fallback = lo) => Math.min(hi, Math.max(lo, finite(n, fallback)));
const list = (value: unknown) => Array.isArray(value) ? value : [];
const present = (v: unknown) => v != null && (isElementNode(v) || typeof v !== "object");

function text(id: string, value: unknown, x: number, y: number, w: number, h: number, size: number,
              color: string, extra: Partial<Box> = {}): Box {
  return box(id, x, y, w, h, { kind: "text", size, color, text: display(value), ...extra });
}

/** Width is in ADT logical pixels. Never infer a component key from its current array offset alone. */
export function layout(message: OpenUIMessage, width: number, theme: Theme = signalTheme): Box {
  const t = theme;
  let count = 0;
  function build(value: unknown, w: number, id: string, form?: string, depth = 0): Box {
    if (++count > 1600 || depth > 60) throw new Error("Panel exceeds its node or depth budget");
    if (!isElementNode(value)) return text(id, value, 0, 0, w, 22, 15, t.ink);
    const node = value;
    const p = node.props;
    const kind = message.library.components[node.typeName]?.component;
    const b = box(id, 0, 0, w, 0, { node, form });
    const add = (...children: Box[]) => b.children.push(...children);
    const label = (value: unknown, y = 0) => text("label", display(value).toUpperCase(), 0, y, w, 17, 11, t.muted, { mono: true, weight: 500 });
    const field = () => message.field(node, form).value;
    const change = (next: unknown) => message.change(node, next, form);

    function flow(values: unknown[], start: number, gap: number, cols: number, inset = 0) {
      const seen = new Map<string, number>();
      const colWidth = (w - inset * 2 - (cols - 1) * gap) / cols;
      let y = start, height = 0, i = 0;
      for (const child of values.flat().filter(present)) {
        const base = isElementNode(child)
          ? child.typeName + ":" + (child.statementId ?? (display(child.props.name) || child.componentId || "inline"))
          : "literal";
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        const piece = build(child, colWidth, base + ":" + n, form, depth + 1);
        if (!piece.height) continue;
        if (i && i % cols === 0) { y += height + gap; height = 0; }
        piece.x = inset + i % cols * (colWidth + gap);
        piece.y = y;
        height = Math.max(height, piece.height);
        add(piece);
        i++;
      }
      return y + height;
    }

    switch (kind) {
      case "card":
      case "row":
      case "form":
      case "stack": {
        const inset = kind === "card" ? (depth ? 14 : (w < 345 ? 17 : 23)) : 0;
        if (kind === "card") Object.assign(b, { fill: depth ? t.panel : t.canvas, radius: depth ? 10 : 0 });
        if (kind === "form") form = display(p.name);
        const items = [...list(p.children), p.buttons].flat().filter(present);
        const row = kind === "row" || p.direction === "row";
        const cols = row ? Math.max(1, Math.min(items.length, Math.floor(w / 110))) : 1;
        const gap = bounded(p.gap, 0, 64, row ? 9 : (kind === "card" ? 16 : 12));
        let y = inset;
        if (p.title) { add(text("heading", p.title, inset, y, w - inset * 2, 30, 22, t.ink, { weight: 750 })); y += 38; }
        b.height = flow(items, y, gap, cols, inset) + inset;
        break;
      }
      case "header":
        add(text("title", p.title, 0, 0, w, 34, 25, t.ink, { weight: 780 }));
        b.height = 34;
        if (p.subtitle) {
          add(text("subtitle", p.subtitle, 0, 36, w, 19, 13, t.muted));
          b.height = 55;
        }
        break;
      case "text": {
        const variant = p.variant;
        if (variant === "label") { add(label(p.text)); b.height = 17; break; }
        const size = variant === "title" || variant === "heading" ? 20 : variant === "muted" ? 13 : 15;
        const color = variant === "muted" ? t.muted : variant === "error" ? t.danger : variant === "success" ? t.positive : t.ink;
        const lines = display(p.text).split("\n").reduce((n, s) => n + Math.max(1, Math.ceil(s.length * size * 0.55 / w)), 0);
        b.height = Math.min(50, lines) * (size + 6);
        add(text("copy", p.text, 0, 0, w, b.height, size, color, { weight: size === 20 ? 740 : 500, wrap: true }));
        break;
      }
      case "badge": {
        b.height = 27;
        b.width = Math.min(w, display(p.text).length * 8 + 26);
        b.radius = 6; b.fill = t.field;
        const color = p.tone === "success" || p.color === "green" ? t.positive : p.tone === "warning" || p.color === "red" ? t.danger : t.ink;
        add(text("badge", p.text, 0, 0, b.width, 27, 12, color, { mono: true, align: "center" }));
        break;
      }
      case "metric":
        b.height = p.detail ? 73 : 52;
        add(label(p.label), text("reading", p.value, 0, 18, w, 34, 24, t.ink, { weight: 760 }));
        if (p.detail) add(text("detail", p.detail, 0, 53, w, 20, 13, t.muted));
        break;
      case "divider": b.height = 1; b.fill = t.border; break;
      case "progress": {
        const y = p.label ? 23 : 0;
        b.height = y + 7;
        if (p.label) add(label(p.label));
        add(box("track", 0, y, w, 7, { fill: t.field, radius: 3 }));
        const ratio = bounded(finite(p.value) / Math.max(1, finite(p.max, 100)), 0, 1);
        if (ratio > 0) add(box("fill", 0, y, ratio * w, 7, { fill: t.positive, radius: 3 }));
        break;
      }
      case "field": {
        if (!present(p.control)) break;
        add(label(p.label));
        b.height = flow([p.control], 7 + 17, 0, 1);
        if (p.help) { add(text("help", p.help, 0, b.height + 3, w, 18, 12, t.muted)); b.height += 21; }
        break;
      }
      case "button": {
        const secondary = p.variant === "secondary" || p.variant === "ghost";
        b.kind = "button"; b.height = 44; b.text = display(p.label); b.active = message.canPress(node);
        b.fill = secondary ? t.field : p.variant === "danger" ? t.danger : t.accent;
        b.color = secondary ? t.ink : t.accentInk;
        b.stroke = secondary ? t.border : undefined;
        b.invoke = () => { void message.press(node, form).catch(error => message.reportRenderError(node, error, node.typeName)); };
        break;
      }
      case "input": {
        b.height = 41; b.fill = t.field; b.radius = 7; b.stroke = message.fieldError(node, form) ? t.danger : t.border;
        add(box("$input", 3, 2, w - 6, 36, {
          kind: p.type === "password" ? "password" : "input", node, form,
          text: display(p.placeholder), value: display(field())
        }));
        break;
      }
      case "slider": {
        const min = finite(p.min), max = Math.max(min + 0.0001, finite(p.max, min + 1));
        const val = bounded(field(), min, max);
        b.height = 29;
        const suffix = display(p.unit);
        const readout = String(Number(val.toFixed(3))) + (suffix ? " " + suffix : "");
        const rw = Math.min(w * .42, readout.length * 8.8 + 8);
        add(box("$slider", 0, 0, w - rw - 8, 29, {
          kind: "slider", node, form, min, max, value: val, step: Math.max(0, finite(p.step))
        }), text("reading", readout, w - rw, 0, rw, 29, 14, t.ink, { mono: true, align: "right", weight: 500 }));
        break;
      }
      case "radio": {
        const options = list(p.items).filter(isElementNode);
        const cols = Math.max(1, Math.min(options.length, Math.floor(w / 120)));
        const cw = (w - (cols - 1) * 8) / cols;
        const selected = field();
        options.forEach((item, i) => {
          const option = item.props.value;
          const checked = selected === option && option != null;
          const color = checked ? t.accent : t.muted;
          const tile = box("choice:" + i, i % cols * (cw + 8), Math.floor(i / cols) * 50, cw, 42, {
            node, form, radius: 7, fill: checked ? t.panel : t.field,
            stroke: checked ? t.accent : t.border, invoke: () => { if (!checked) change(option); }
          });
          tile.children.push(
            box("$radio", 12, 12, 16, 16, { kind: "radio", form, node, color, checked, value: option, group: id }),
            text("label", item.props.label ?? item.props.text, 36, 0, cw - 43, 40, 14, checked ? t.ink : t.muted, { weight: 680 })
          );
          add(tile);
        });
        b.height = options.length ? Math.ceil(options.length / cols) * 50 - 6 : 0;
        break;
      }
      case "checkbox": {
        const checked = Boolean(field());
        b.height = 34;
        b.invoke = () => change(!checked);
        add(box("$checkbox", 1, 7, 19, 19, { kind: "checkbox", checked, node, form }),
            text("label", p.label, 30, 0, w - 30, 34, 14, t.ink));
        break;
      }
      case "bars":
      case "lines": chart(b, node, kind === "lines", t); break;
      case "table": {
        const cols = list(p.columns).filter(isElementNode).slice(0, 12);
        const cw = w / Math.max(cols.length, 1);
        const rows = Math.min(100, Math.max(0, ...cols.map(c => list(c.props.values ?? c.props.data).length)));
        for (let i = 0; i <= rows; i++) {
          const row = box("row" + i, 0, i * 29, w, 29, { fill: !i ? t.field : i % 2 ? t.panel : undefined });
          cols.forEach(({ props }, col) => {
            const val = i ? list(props.values ?? props.data)[i - 1] : (props.label ?? props.header);
            row.children.push(text("col" + col, val, col * cw + 6, 0, cw - 12, 29, 13, i ? t.ink : t.muted, { weight: i ? 500 : 750 }));
          });
          add(row);
        }
        b.height = 29 * (rows + 1);
        break;
      }
      case "option":
      case "series":
      case "column": b.height = 22; add(text("name", p.label ?? p.name, 0, 0, w, 22, 14, t.ink)); break;
      default: throw new Error("Missing native adapter for " + node.typeName);
    }
    const error = message.fieldError(node, form);
    if (error) { add(text("$error", error, 0, b.height + 2, w, 17, 12, t.danger)); b.height += 19; }
    return b;
  }
  return message.frame.root ? build(message.frame.root, width, "$root") : box("$empty", 0, 0, width, 0);
}

function chart(b: Box, node: ElementNode, line: boolean, t: Theme) {
  const { labels, series, variant } = node.props;
  const names = list(labels).slice(0, 100);
  const sets = list(series).filter(isElementNode).slice(0, 6);
  if (!names.length || !sets.length) return;
  const values = sets.flatMap(s => list(s.props.data).slice(0, names.length).map(n => finite(n)));
  if (!values.length) return;
  const palette = [t.positive, t.accent, "#A5C6F3", "#F2D59B", "#D7A4D4", "#C1D3CA"];
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  const compact = variant === "compact";
  const h = compact ? 44 : 90, head = compact ? 0 : 26;
  const y = (v: number) => head + (hi - v) / (hi - lo || 1) * h;
  const cw = b.width / names.length, bw = .68 * cw / sets.length;
  b.height = head + h + 20;
  b.children.push(box("axis", 0, y(0), b.width, 1, { fill: t.border }));
  sets.forEach(({ props }, k) => {
    const color = palette[k];
    if (head) {
      const legend = b.width / sets.length;
      b.children.push(text("legend" + k, props.name, legend * k, 0, legend, 18, 12, color, { weight: 680 }));
    }
    const data = list(props.data).slice(0, names.length);
    data.forEach((value, i) => {
      const fy = y(finite(value)), key = "data:" + k + ":" + i;
      if (line) {
        const x = cw * (i + .5);
        if (i) b.children.push(box(key, x - cw, y(finite(data[i - 1])), cw, h,
          { kind: "line", color, to: [x, fy] }));
        b.children.push(box(key + ":dot", x - 2.5, fy - 2.5, 5, 5, { fill: color, radius: 2.5 }));
      } else if (value) b.children.push(box(key, cw * i + .16 * cw + k * bw, Math.min(fy, y(0)), bw - 2,
        Math.max(1, Math.abs(fy - y(0))), { fill: color, radius: Math.min(bw / 4, 3) }));
    });
  });
  const every = Math.max(1, Math.ceil(28 / cw));
  names.forEach((name, i) => {
    if (!(i % every)) b.children.push(text("tick" + i, name, i * cw, head + h + 3, cw * every, 17, 10, t.muted, { align: "center", mono: true }));
  });
}
