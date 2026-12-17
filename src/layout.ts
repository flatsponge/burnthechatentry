import { isElementNode, type ElementNode } from "@openuidev/lang-core";
import type { OpenUIMessage } from "./message.js";
import { openuiCompatibilityId } from "./react-lang/schema.js";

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
  fontSize?: number;
  selectScope?: string; selectRole?: "trigger" | "option"; escape?: () => void;
  to?: [number, number];
}

function box(id: string, x: number, y: number, width: number, height: number, data: Partial<Box> = {}): Box {
  return { id, x, y, width: Math.max(1, width), height, children: [], kind: "box", ...data };
}

export const display = (v: unknown) => ["number", "string", "boolean"].includes(typeof v) ? String(v) : "";
const finite = (n: unknown, fallback = 0) => typeof n === "number" && Number.isFinite(n) ? n : fallback;
const bounded = (n: unknown, lo: number, hi: number, fallback = lo) => Math.min(hi, Math.max(lo, finite(n, fallback)));
const list = (value: unknown) => Array.isArray(value) ? value : [];
const gaps = { none: 0, xs: 5, s: 8, m: 12, l: 17, xl: 23, "2xl": 31 } as const;
const iconMarks = new Map(Object.entries({
  check: "✓", "circle-check": "✓", x: "×", "circle-x": "×", info: "ⓘ",
  "alert-circle": "!", "alert-triangle": "⚠", star: "★"
}));
const present = (v: unknown) => v != null && (isElementNode(v) || typeof v !== "object");

function text(id: string, value: unknown, x: number, y: number, w: number, h: number, size: number,
              color: string, extra: Partial<Box> = {}): Box {
  return box(id, x, y, w, h, { kind: "text", size, color, text: display(value), ...extra });
}

/** Width is in ADT logical pixels. Never infer a component key from its current array offset alone. */
export function layout(message: OpenUIMessage, width: number, theme: Theme = signalTheme): Box {
  const t = theme;
  let count = 0;
  let modal: { node: ElementNode; form?: string } | undefined;
  const standard = message.library.id === openuiCompatibilityId;
  function build(value: unknown, w: number, id: string, form?: string, depth = 0, path = "$root"): Box {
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
        const piece = build(child, colWidth, base + ":" + n, form, depth + 1, path + "/" + base + ":" + n);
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

    const buttonBox = (key: string, value: unknown, x: number, y: number, ww: number, hh: number,
                       invoke: () => void, selected = false) => box(key, x, y, ww, hh, {
      kind: "button", node, form, text: display(value), active: !message.frame.streaming,
      fill: selected ? t.accent : t.field, color: selected ? t.accentInk : t.ink,
      stroke: selected ? undefined : t.border,
      invoke: () => { if (!message.frame.streaming) invoke(); }
    });

    switch (kind) {
      case "card":
      case "row":
      case "form":
      case "stack": {
        const inset = kind === "card" ? (depth ? 14 : (w < 345 ? 17 : 23)) : 0;

        if (kind === "card" && p.variant !== "clear") Object.assign(b, {
          fill: p.variant === "sunk" ? t.field : depth ? t.panel : t.canvas,
          stroke: p.variant === "sunk" ? t.border : undefined, radius: depth ? 10 : 0
        });
        if (kind === "form") form = display(p.name);
        const items = [...list(p.children ?? p.fields), p.buttons].flat().filter(present);
        const row = kind === "row" || p.direction === "row";
        const gap = typeof p.gap === "string" && Object.hasOwn(gaps, p.gap)
          ? gaps[p.gap as keyof typeof gaps] : bounded(p.gap, 0, 64, row ? 9 : (kind === "card" ? 16 : 12));
        const countAcross = standard && !p.wrap ? items.length : Math.floor(w / (standard ? 128 : 110));
        const cols = row ? Math.max(1, Math.min(items.length, countAcross)) : 1;
        let y = inset;
        if (p.title) { add(text("heading", p.title, inset, y, w - inset * 2, 30, 22, t.ink, { weight: 750 })); y += 38; }
        b.height = flow(items, y, gap, cols, inset) + inset;
        if (standard && row) {
          const rows = new Map<number, Box[]>();
          for (const piece of b.children) {
            if (piece.y < y) continue;
            const siblings = rows.get(piece.y) ?? [];
            siblings.push(piece); rows.set(piece.y, siblings);
          }
          for (const siblings of rows.values()) {
            const rowEnd = Math.max(...siblings.map(child => child.x + child.width));
            const avail = Math.max(0, w - inset - rowEnd);
            const maxHeight = Math.max(...siblings.map(child => child.height));
            siblings.forEach((piece, i) => {
              if (p.align === "end" || p.align === "center") piece.y += (maxHeight - piece.height) / (p.align === "center" ? 2 : 1);
              else if (p.align === "stretch" && piece.kind === "box" && piece.fill) piece.height = maxHeight;
              if (p.justify === "end" || p.justify === "center") piece.x += avail / (p.justify === "center" ? 2 : 1);
              else if (p.justify === "between" && !p.wrap && siblings.length > 1) piece.x += avail * i / (siblings.length - 1);
              else if (p.justify === "around" || p.justify === "evenly") piece.x += avail * (i + (p.justify === "around" ? .5 : 1)) / (siblings.length + (p.justify === "around" ? 0 : 1));
            });
          }
        }
        break;
      }
      case "buttons": {
        const items = list(p.buttons).filter(isElementNode);
        const cols = p.direction === "column" ? 1 : Math.max(1, Math.min(items.length, Math.floor(w / 92)));
        b.height = flow(items, 0, 8, cols);
        break;
      }
      case "header":
        if (!p.title && !p.subtitle) break;
        if (p.title) add(text("title", p.title, 0, 0, w, 34, 25, t.ink, { weight: 780 }));
        b.height = p.title ? 34 : 0;
        if (p.subtitle) {
          add(text("subtitle", p.subtitle, 0, b.height + (p.title ? 2 : 0), w, 19, 13, t.muted));
          b.height += p.title ? 21 : 19;
        }
        break;
      case "text": {
        const variant = p.variant;
        if (variant === "label") { add(label(p.text)); b.height = 17; break; }
        const size = variant === "title" || variant === "heading" || p.size === "large" || p.size === "large-heavy" ? 20
          : variant === "muted" || p.size === "small" || p.size === "small-heavy" ? 13 : 15;
        const color = variant === "muted" ? t.muted : variant === "error" ? t.danger : variant === "success" ? t.positive : t.ink;
        const lines = display(p.text).split("\n").reduce((n, s) => n + Math.max(1, Math.ceil(s.length * size * 0.55 / w)), 0);
        b.height = Math.min(50, lines) * (size + 6);
        add(text("copy", p.text, 0, 0, w, b.height, size, color, { weight: p.size === "large-heavy" || p.size === "small-heavy" || (!standard && size === 20) ? 740 : 500, wrap: true }));
        break;
      }
      case "badge": {

        const mark = isElementNode(p.icon)
          ? iconMarks.get(display(p.icon.props.name)) ?? (display(p.icon.props.category) ? "◇" : "") : "";
        const value = (mark ? mark + " " : "") + display(p.text);
        b.height = p.size === "sm" ? 24 : p.size === "lg" ? 31 : 27;
        b.width = Math.min(w, value.length * 8 + 26);
        b.radius = 6; b.fill = t.field;
        const color = p.tone === "success" || p.color === "green" || p.variant === "success" ? t.positive
          : p.tone === "warning" || p.color === "red" || p.variant === "danger" ? t.danger
          : p.variant === "warning" ? t.accent : p.variant === "info" ? t.positive : t.ink;
        add(text("badge", value, 0, 0, b.width, b.height, p.size === "sm" ? 11 : p.size === "lg" ? 13 : 12, color, { mono: true, align: "center" }));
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

        const control = p.control ?? p.input;
        if (!present(control)) break;
        const required = standard && isElementNode(control) && (control.props.rules as { required?: boolean } | null)?.required;
        add(label(display(p.label) + (required ? " *" : "")));
        b.height = flow([control], 7 + 17, 0, 1);
        const hint = p.help ?? p.hint;
        if (hint && !(isElementNode(control) && message.fieldError(control, form))) {
          add(text("help", hint, 0, b.height + 3, w, 18, 12, t.muted)); b.height += 21;
        }
        break;
      }
      case "button": {

        const secondary = p.variant === "secondary" || p.variant === "ghost" || p.variant === "tertiary";
        const destructive = p.variant === "danger" || p.type === "destructive";
        b.kind = "button";
        b.height = !standard ? 44 : p.size === "extra-small" ? 30 : p.size === "small" ? 36 : p.size === "large" ? 51 : 44;
        b.fontSize = standard && (p.size === "extra-small" || p.size === "small") ? 12 : undefined;
        b.text = display(p.label); b.active = message.canPress(node);
        b.fill = destructive ? t.danger : p.variant === "tertiary" ? "transparent" : secondary ? t.field : t.accent;
        b.color = destructive || !secondary ? t.accentInk : t.ink;
        b.stroke = secondary ? t.border : undefined;
        b.invoke = () => { void message.press(node, form).catch(error => message.reportRenderError(node, error, node.typeName)); };
        break;
      }
      case "input": {
        b.height = 41; b.fill = t.field; b.radius = 7; b.stroke = message.fieldError(node, form) ? t.danger : t.border;
        add(box("$input", 3, 2, w - 6, 36, {
          kind: p.type === "password" ? "password" : "input", node, form,
          text: display(p.placeholder), value: display(field()), active: !standard || !message.frame.streaming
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
      case "select": {
        // Keep the user's choice in the shared runtime. Only opening a menu is UI-local,
        // and it disappears when the response is replaced.
        const items = list(p.items).filter(isElementNode).filter(item => typeof item.props.value === "string" && item.props.value !== "");
        const scope = "select:" + JSON.stringify([form, p.name, path]);
        const selected = field();
        const open = message.uiState(scope) === true && !message.frame.streaming;
        const height = p.size === "large" ? 48 : p.size === "small" ? 36 : 42;
        const current = items.find(item => selected === item.props.value)?.props.label;
        const close = () => message.setUiState(scope, undefined);
        const trigger = buttonBox("trigger", (display(current) || display(p.placeholder) || "Select…") + (open ? "  ▴" : "  ▾"), 0, 0, w, height,
          () => message.setUiState(scope, open ? undefined : true));
        trigger.selectScope = scope; trigger.selectRole = "trigger"; trigger.escape = close;
        add(trigger);
        b.height = height;
        if (open) {
          const seen = new Set<string>();
          for (const item of items.slice(0, 96)) {
            const value = display(item.props.value);
            if (seen.has(value)) continue;
            seen.add(value);
            b.height += 4;
            const opt = buttonBox("option:" + value, item.props.label || value, 2, b.height, Math.max(1, w - 4), 35, () => {
              change(value);
              close();
            }, selected === value);
            opt.selectScope = scope; opt.selectRole = "option"; opt.escape = close;
            add(opt); b.height += opt.height;
          }
        }
        break;
      }
      case "tabs": {
        const items = list(p.items).filter(isElementNode).filter(item => typeof item.props.value === "string").slice(0, 48);
        if (!items.length) break;
        const scope = "tabs:" + path;
        const selected = items.find(item => item.props.value === message.uiState(scope)) ?? items[0];
        const perRow = Math.max(1, Math.min(items.length, Math.floor(w / 112)));
        const ww = (w - (perRow - 1) * 7) / perRow;
        items.forEach((item, i) => {
          const x = i % perRow * (ww + 7);
          const y = Math.floor(i / perRow) * 42;
          add(buttonBox("tab:" + i + ":" + display(item.props.value), item.props.trigger, x, y, ww, 36,
            () => message.setUiState(scope, item.props.value), item === selected));
        });
        // The panel has a stable key independent of its position in the Deck or HUD.
        const value = display(selected.props.value);
        b.height = flow(list(selected.props.content), Math.ceil(items.length / perRow) * 42 + 7, 12, 1);
        for (const piece of b.children) {
          if (piece.y >= Math.ceil(items.length / perRow) * 42 + 7) piece.id = value + ":" + piece.id;
        }
        break;
      }
      case "modal": {
        if (message.field(node, form).value === true) modal ??= { node, form };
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
      case "lines": (standard ? standardChart : chart)(b, node, kind === "lines", t); break;

      case "table": {
        const cols = list(p.columns).filter(isElementNode).slice(0, 12);
        if (standard && !cols.length) break;
        const cw = w / Math.max(cols.length, 1);
        const rows = Math.min(100, Math.max(0, ...cols.map(c => list(c.props.values ?? c.props.data).length)));
        let top = 0;
        for (let i = 0; i <= rows; i++) {
          const row = box("row" + i, 0, top, w, 29, { fill: !i ? t.field : i % 2 ? t.panel : undefined });
          cols.forEach(({ props }, col) => {
            const val = i ? list(props.values ?? props.data)[i - 1] : (props.label ?? props.header);
            const id = "col" + col;
            const width = Math.max(1, cw - 12);
            const align = props.type === "number" ? "right" : props.type === "action" ? "center" : "left";
            const piece = standard && isElementNode(val) ? build(val, width, id, form, depth + 1, path + "/" + i + ":" + id)
              : text(id, val, 0, 0, width, 29, 13, i ? t.ink : t.muted, { align, weight: i ? 500 : 750 });
            row.height = Math.max(row.height, piece.height + (isElementNode(val) ? 8 : 0));
            piece.x = col * cw + 6;
            row.children.push(piece);
          });
          for (const child of row.children) child.y = (row.height - child.height) / 2;
          add(row); top += row.height;
        }
        b.height = top;
        break;
      }
      case "icon": {
        const mark = iconMarks.get(display(p.name)) ?? "◇";
        b.height = 22;
        add(text("icon", mark, 0, 0, w, 22, 16, t.ink));
        break;
      }
      case "tab":
        break;
      case "option":
      case "series":
      case "column":
        if (!standard) { b.height = 22; add(text("name", p.label ?? p.name, 0, 0, w, 22, 14, t.ink)); }
        break;
      default: throw new Error("Missing native adapter for " + node.typeName);
    }
    const error = message.fieldError(node, form);
    if (error) { add(text("$error", error, 0, b.height + 2, w, 17, 12, t.danger)); b.height += 19; }
    return b;
  }
  const contents = message.frame.root ? build(message.frame.root, width, "$root") : box("$empty", 0, 0, width, 0);
  // A modal gates the other controls on *both* surfaces, not just drawing an overlay
  // which would let Tab or a second projection still reach the background.
  if (!modal) return contents;
  const { node, form } = modal;
  const p = node.props;
  const tray = box("$modal-surface", 0, 0, width, 0, { fill: t.canvas, node });
  const w = Math.min(width - 24, p.size === "sm" ? 360 : p.size === "lg" ? 680 : 510);
  const x = (width - w) / 2;
  const card = box("$modal", x, 12, w, 0, { fill: t.panel, stroke: t.border, radius: 11 });
  tray.children.push(card);
  const dismiss = () => message.change(node, false, form);
  card.children.push(text("title", p.title, 15, 13, w - 67, 38, 19, t.ink, { weight: 750 }));
  card.children.push(box("$dismiss", w - 51, 11, 37, 39, {
    node, form, kind: "button", text: "Close", fontSize: 11,
    fill: t.field, stroke: t.border, color: t.ink, active: !message.frame.streaming, invoke: dismiss
  }));
  let top = 63;
  list(p.children).forEach((value, i) => {
    const child = build(value, w - 30, "body:" + i, form, 1, "$modal/" + i);
    if (!child.height) return;
    child.x = 15; child.y = top;
    card.children.push(child); top += child.height + 12;
  });
  const giveEscape = (b: Box) => { if (!b.escape) b.escape = dismiss; b.children.forEach(giveEscape); };
  giveEscape(card);
  card.height = top + 8;
  tray.height = card.height + 28;
  return tray;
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

/** Standard chart series allow missing values. Use separate positive/negative
 * bases for each group so a signed stack isn't silently drawn as grouped bars.
 */
function standardChart(b: Box, node: ElementNode, line: boolean, t: Theme) {
  const { labels, series, variant, stackGroups, xLabel, yLabel } = node.props;
  const names = list(labels).slice(0, 100);
  const datasets = list(series).slice(0, 6).map(item => {
    const props = isElementNode(item) ? item.props : item && typeof item === "object" ? item as Record<string, unknown> : {};
    return {
      name: display(props.category),
      values: list(props.values).slice(0, names.length).map(n => typeof n === "number" && Number.isFinite(n) ? n : null)
    };
  });
  if (!names.length || !datasets.length || !datasets.some(s => s.values.some(v => v !== null))) return;
  const palette = [t.positive, t.accent, "#98C0FC", "#EF9FBC", "#CEB3FE", "#E1E0A9"];
  const groups = new Map<string, number>();
  const seriesGroups = datasets.map(({ name }, i) => {
    const group = stackGroups && typeof stackGroups === "object" && Object.hasOwn(stackGroups, name)
      ? display((stackGroups as Record<string, unknown>)[name]) : "";
    const key = variant === "stacked" ? "all" : group ? "group:" + group : "series:" + i;
    if (!groups.has(key)) groups.set(key, groups.size);
    return groups.get(key)!;
  });
  const bases = names.map(() => Array.from({ length: groups.size }, () => ({ low: 0, high: 0 })));
  const segments = datasets.map(({ values }, i) => {
    return values.map((value, j) => {
      if (value === null) return null;
      const base = bases[j][seriesGroups[i]];
      const side = value < 0 ? "low" : "high";
      const start = line ? 0 : base[side];
      if (!line) base[side] += value;
      return [start, start + value] as const;
    });
  });
  const values = segments.flatMap(row => row.flatMap(n => n ?? []));
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  const head = 25 + (yLabel ? 19 : 0), h = bounded(node.props.height, 60, 300, 127);
  const axisW = b.width > 145 ? 29 : 0;
  const cw = (b.width - axisW) / names.length;
  const bw = .72 * cw / groups.size;
  const y = (v: number) => head + (hi - v) / (hi - lo || 1) * h;
  const segment = (id: string, x1: number, y1: number, x2: number, y2: number, color: string) => {
    b.children.push(box(id, x1, y1, Math.abs(x2 - x1), Math.abs(y2 - y1), { kind: "line", to: [x2, y2], color }));
  };
  if (yLabel) b.children.push(text("$yLabel", yLabel, 0, 24, b.width, 16, 11, t.muted));
  for (const [i, v] of [...new Set([hi, 0, lo])].entries()) {
    b.children.push(box("axis" + i, axisW, y(v), b.width - axisW, 1, { fill: t.border }));
    if (axisW) b.children.push(text("scale" + i, Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(v),
      0, y(v) - 6, axisW - 5, 13, 9.5, t.muted, { align: "right", mono: true }));
  }
  datasets.forEach(({ name, values }, i) => {
    const color = palette[i], legendWidth = b.width / datasets.length;
    b.children.push(text("legend" + i, name, i * legendWidth, 0, legendWidth - 3, 19, 12, color, { weight: 700 }));
    values.forEach((v, j) => {
      if (v === null) return;
      const x = axisW + cw * (j + .5);
      const yp = y(v);
      if (line) {
        const previous = values[j - 1];
        if (previous != null) {
          const prevX = x - cw, prevY = y(previous);
          if (variant === "step") {
            segment("step-x:" + i + ":" + j, prevX, prevY, x, prevY, color);
            segment("step-y:" + i + ":" + j, x, prevY, x, yp, color);
          } else if (variant === "natural") {
            // Bounded Catmull-Rom interpolation; slopes only see neighboring non-null values.
            const p0 = y(values[j - 2] ?? previous);
            const p3 = y(values[j + 1] ?? v);
            let xa = prevX, ya = prevY;
            for (let k = 1; k <= 6; k++) {
              const u = k / 6, u2 = u * u, u3 = u2 * u;
              const fy = Math.min(head + h, Math.max(head, .5 * ((2 * prevY) + (-p0 + yp) * u
                + (2 * p0 - 5 * prevY + 4 * yp - p3) * u2 + (-p0 + 3 * prevY - 3 * yp + p3) * u3)));
              const fx = prevX + cw * u;
              segment("curve:" + i + ":" + j + ":" + k, xa, ya, fx, fy, color);
              xa = fx; ya = fy;
            }
          } else segment("line:" + i + ":" + j, prevX, prevY, x, yp, color);
        }
        b.children.push(box("dot:" + i + ":" + j, x - 2, yp - 2, 4, 4, { fill: color, radius: 2 }));
      } else {
        const [from, to] = segments[i][j]!;
        if (from === to) return;
        b.children.push(box("bar:" + i + ":" + j, axisW + cw * (j + .14) + bw * seriesGroups[i],
          Math.min(y(from), y(to)), Math.max(1, bw - Math.min(2, bw / 3)), Math.max(1, Math.abs(y(from) - y(to))),
          { fill: color, radius: Math.min(bw / 4, 3) }));
      }
    });
  });
  const every = Math.max(1, Math.ceil(33 / cw));
  names.forEach((name, i) => {
    if (i % every) return;
    const ww = cw * Math.min(every, names.length - i);
    b.children.push(text("tick" + i, name, axisW + i * cw, head + h + 5, ww, 14, 10, t.muted, { align: "center", mono: true }));
  });
  if (xLabel) b.children.push(text("$xLabel", xLabel, axisW, head + h + 24, b.width - axisW, 17, 11, t.muted, { align: "center" }));
  b.height = head + h + (xLabel ? 44 : 23);
}
