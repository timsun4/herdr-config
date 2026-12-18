import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { theme, run, props, window, shared, setShared, updates, layout, openOverlay } from "herdr";

// Personalize: the recipe's own preferences, kept in shared("tim.prefs") so any mod can read them as
// `shared("tim.prefs")?.<key> ?? <default>`. Add a row here and read its key where it's used.
const PREFS = [
  { key: "taskAgentCount", label: "Task agent count", hint: "The number of agents in a task's spaces, on its header", type: "toggle", def: true },
  { key: "jiraPills", label: "Jira status pills", hint: "On task headers and the top bar's Jira button", type: "toggle", def: true },
  { key: "newSpaceFolder", label: "New space folder", hint: "Where a new space's terminal starts. Empty: herdr's default (the last terminal's folder)", type: "text", def: "", placeholder: "C:\\Git" },
  { key: "jiraMinutes", label: "Jira refresh (minutes)", hint: "How often card statuses are fetched while herdr is in front", type: "number", def: 3, min: 1, max: 60 },
];
const prefs = () => shared("tim.prefs") ?? {};
const setPref = (key, value) => setShared("tim.prefs", { ...prefs(), [key]: value });

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// To the rail (on macOS wide enough for the traffic lights), or back to the width it had.
function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  // Mods edited before the rail went by width still read the flag.
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 268) : window()?.platform === "macos" ? 76 : 44 });
}

export default class WorkspaceChrome extends View {
  init(cx) {
    if (!props()?.personalize) return;
    this.inputs = {};
    for (const p of PREFS.filter((p) => p.type !== "toggle")) {
      const input = InputState.new({ value: String(prefs()[p.key] ?? p.def), placeholder: p.placeholder ?? "" });
      input.on("change", () => {
        if (p.type === "text") return setPref(p.key, input.value().trim());
        const n = Math.round(Number(input.value()));
        if (input.value().trim() !== "" && Number.isFinite(n)) setPref(p.key, Math.min(p.max, Math.max(p.min, n)));
      });
      this.inputs[p.key] = input;
    }
  }
  personalize(t) {
    const toggle = (p, on) => div().id(`pref-${p.key}`).w(30).h(18).flex_none().rounded(9).p(2).cursor_pointer()
      .bg(on ? t.accent : t.input).flex().items_center().when(on, (el) => el.justify_end())
      .on_click(() => setPref(p.key, !on))
      .child(div().size(14).rounded(7).bg("#ffffff"));
    const row = (p) => h_flex().w_full().py(9).gap(12).items_center().border_b(1).border_color(t.border)
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().text_size(12.8).text_color(t.foreground).child(p.label))
        .child(div().text_size(11).text_color(t.dim).child(p.hint)))
      .child(p.type === "toggle" ? toggle(p, prefs()[p.key] ?? p.def)
        : Input.new(this.inputs[p.key]).w(p.type === "text" ? 220 : 64).h(28).px(8).rounded(7).border_1().border_color(t.input).bg(t.background).text_size(12.5).text_color(t.foreground));
    return v_flex().size_full().p(18).pr(8).bg(t.popover).text_color(t.foreground)
      .child(h_flex().items_center().pb(6).pr(10).child(div().flex_1().text_size(15).font_semibold().child("Personalize")).child(div().text_size(11).text_color(t.dim).child("Esc")))
      .child(v_flex().id("prefs").flex_1().min_h(0).pr(10).overflow_y_scrollbar().children(PREFS.map(row)));
  }
  button(id, label, action) {
    const t = theme();
    return div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(label);
  }
  render() {
    const t = theme();
    const collapsed = narrow();
    if (props()?.personalize) return this.personalize(t);
    if (props()?.footer) {
      const row = (id, icon, label, dim, action) => h_flex().id(id).h(28).px(8).gap(9).items_center().rounded(8)
        .when(collapsed, el => el.relative().w(32).px(0).justify_center().tooltip(label))
        .text_color(dim ? t.dim : t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
        .on_click(action).child(svg(`mods/tim-chrome/${icon}.svg`).size(14))
        .when(!collapsed, el => el.child(label));
      const ready = div().size(6).rounded_full().bg(t.accent);
      return v_flex().size_full().bg(t.chrome).border_t(1).border_color(t.border).px(8).pt(4).pb(8).text_size(13)
        .when(collapsed, el => el.px(0).items_center())
        .child(row("settings", "settings", "Settings", false, () => run("app.settings"))
          .when(Boolean(updates().app.ready), el => el.child(collapsed ? ready.absolute().top(5).right(6) : ready)))
        .child(row("personalize", "square-pen", "Personalize", false, () => openOverlay({ mod: "tim-chrome", kind: "dialog", width: 560, height: 480, props: { personalize: true } })))
        .child(row("machine", "plus", "Add machine", true, () => run("mod.open", { name: "machine-add" })));
    }
    return h_flex().size_full().bg(t.chrome).pl(collapsed ? 6 : 14).pr(10).gap(4).items_center().text_size(13.5)
      .when(window()?.platform === "macos" && !window()?.fullscreen && !collapsed, el => el.pl(76))
      .when(!collapsed, el => el.child(h_flex().flex_1().gap(8).items_center().child(image("frame/welcome/herdr.png").size(20).rounded(5)).child(div().font_semibold().text_color(t.foreground).child("Herdr"))))
      .when(!collapsed, el => el.child(this.button("search", svg("mods/tim-chrome/search.svg").size(15), () => run("mod.open", { name: "picker" }))))
      // On the macOS rail the traffic lights fill the row; the agents list's » unfolds it.
      .when(!(collapsed && window()?.platform === "macos"), el => el.child(this.button("sidebar-toggle", svg("mods/tim-chrome/sidebar.svg").size(15), toggleSidebar)));
  }
}
