"use strict";
const byId = (id) => document.getElementById(id);
const views = { desktop: "桌面 1024px", mobile: "手机 375px" };
const verdict = {
  pending: "待验",
  pass: "通过",
  partial: "部分达成",
  fail: "未通过",
};
const states = Object.keys(verdict);
const params = new URLSearchParams(location.search);
let task = cases.find((c) => c.id === params.get("task")) || cases[0];
let view = params.get("view") === "mobile" ? "mobile" : "desktop";
let runId = "demo";
let imported = [];
const panes = [];
const storeKey = () => "w01.visual.v1." + task.id + "." + runId;
let notes = {};
let db;
function element(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("w01-visual-runs", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("runs", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function allRuns() {
  return new Promise((resolve, reject) => {
    const req = db.transaction("runs").objectStore("runs").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function addRun(run) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("runs", "readwrite");
    tx.objectStore("runs").add(run);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
const currentRun = () =>
  imported.find((r) => r.id === runId && r.task === task.id);
const rounds = () => task.rounds || ["R1 · 首版", "R2 · 改稿版"];
function stateURL(targetView = view, check = "") {
  const url = new URL(location.href);
  url.searchParams.set("task", task.id);
  url.searchParams.set("view", targetView);
  if (runId === "demo") url.searchParams.delete("run");
  else url.searchParams.set("run", runId);
  url.hash = check ? "check-" + check : "";
  return url;
}
function loadNotes() {
  try {
    notes = JSON.parse(localStorage.getItem(storeKey()) || "{}") || {};
  } catch {
    notes = {};
    byId("saved").textContent = "无法读取本机验收记录";
  }
}
function persist(checkId, value) {
  try {
    const latest = JSON.parse(localStorage.getItem(storeKey()) || "{}") || {};
    (latest[view] ||= {})[checkId] = value;
    notes = latest;
  } catch {
    (notes[view] ||= {})[checkId] = value;
  }
  try {
    localStorage.setItem(storeKey(), JSON.stringify(notes));
    byId("saved").textContent = "已保存在本机";
  } catch {
    byId("saved").textContent = "本机保存失败，请导出报告保留本次记录";
  }
  summary();
}
function observations(scenario = task, records = notes) {
  return Object.keys(views).flatMap((v) =>
    scenario.checks
      .filter((c) => !c.view || c.view === v)
      .map((c) => {
        const o = records[v]?.[c.id] || {};
        return {
          view: v,
          check: c,
          status: states.includes(o.status) ? o.status : "pending",
          note: o.note || "",
        };
      }),
  );
}
function fitFrames() {
  for (const { stage, frame } of panes) {
    const width = view === "desktop" ? 1024 : 375;
    const scale = Math.min(1, stage.clientWidth / width);
    if (!scale) continue;
    frame.style.width = width + "px";
    frame.style.height = Math.floor(stage.clientHeight / scale) + "px";
    frame.style.transform = "translateX(-50%) scale(" + scale + ")";
  }
}
function createPanes() {
  for (const side of ["before", "after"]) {
    const box = element("article", undefined, "pane"),
      top = element("div", undefined, "panetop");
    const label = element("strong"),
      expand = element("button", "放大");
    expand.onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await box.requestFullscreen();
      } catch {
        byId("saved").textContent = "当前浏览器不支持全屏预览";
      }
    };
    document.addEventListener("fullscreenchange", () => {
      expand.textContent =
        document.fullscreenElement === box ? "退出全屏" : "放大";
      fitFrames();
    });
    top.append(label, expand);
    const stage = element("div", undefined, "stage"),
      frame = element("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    stage.append(frame);
    box.append(top, stage);
    byId("panes").append(box);
    panes.push({ side, label, stage, frame });
    new ResizeObserver(fitFrames).observe(stage);
  }
}
function previews() {
  const run = currentRun();
  for (const [i, { side, label, frame }] of panes.entries()) {
    label.textContent = rounds()[i];
    frame.title = task.tab + " " + label.textContent;
    if (run) {
      frame.removeAttribute("src");
      frame.srcdoc = run[side];
    } else {
      frame.removeAttribute("srcdoc");
      const variant = task[side];
      frame.src = variant.startsWith("legacy-")
        ? "samples/" + variant + ".html"
        : "samples/guide.html?v=" + variant;
    }
  }
  fitFrames();
}
function renderChecks() {
  const container = byId("checks");
  container.replaceChildren();
  for (const o of observations().filter((o) => o.view === view)) {
    const line = element("div", undefined, "check");
    line.id = "check-" + o.check.id;
    const title = element("div");
    title.append(
      element("strong", o.check.title),
      element("small", o.check.test),
    );
    const select = element("select");
    select.setAttribute("aria-label", o.check.title + " · 判定");
    for (const s of states) select.add(new Option(verdict[s], s));
    select.value = o.status;
    const note = element("textarea");
    note.value = o.note;
    note.placeholder = "记录操作与可见现象";
    note.setAttribute("aria-label", o.check.title + " · 观察");
    function commit() {
      persist(o.check.id, { status: select.value, note: note.value });
    }
    select.onchange = commit;
    note.oninput = commit;
    line.append(title, select, note);
    container.append(line);
  }
}
function jump(o) {
  setView(o.view);
  const line = byId("check-" + o.check.id);
  history.replaceState(null, "", stateURL(view, o.check.id));
  line.scrollIntoView({ block: "center" });
  line.querySelector("select").focus({ preventScroll: true });
}
function renderLedger() {
  const box = byId("ledger");
  box.replaceChildren();
  for (const isDemo of [true, false]) {
    const group = element("section");
    let count = 0;
    group.append(element("h3", isDemo ? "仿真演示" : "本机导入"));
    for (const c of cases) {
      const runs = isDemo
        ? [{ id: "demo", name: "仿真样本" }]
        : imported.filter((r) => r.task === c.id);
      for (const r of runs) {
        let data;
        try {
          data = JSON.parse(
            localStorage.getItem("w01.visual.v1." + c.id + "." + r.id) || "{}",
          );
        } catch {
          continue;
        }
        const all = observations(c, data);
        const touched = all.filter((o) => o.status !== "pending" || o.note);
        if (!touched.length) continue;
        count++;
        const issue =
          touched.find((o) => o.status === "partial" || o.status === "fail") ||
          touched[0];
        const url = new URL(location.href);
        url.searchParams.set("task", c.id);
        url.searchParams.set("view", issue.view);
        if (isDemo) url.searchParams.delete("run");
        else url.searchParams.set("run", r.id);
        url.hash = "check-" + issue.check.id;
        const a = element("a", c.tab + " · " + r.name);
        a.href = url;
        const p = element("p");
        p.append(
          a,
          "　已判定 " +
            all.filter((o) => o.status !== "pending").length +
            "/" +
            all.length +
            "　问题 " +
            touched.filter((o) => o.status === "partial" || o.status === "fail")
              .length,
        );
        group.append(p);
      }
    }
    if (!count) group.append(element("p", "暂无人工记录", "sub"));
    box.append(group);
  }
}
function summary() {
  if (byId("batch").open) renderLedger();
  const obs = observations(),
    counts = { pending: 0, pass: 0, partial: 0, fail: 0 };
  obs.forEach((o) => counts[o.status]++);
  const stats = byId("stats");
  stats.replaceChildren();
  for (const s of ["pass", "partial", "fail", "pending"]) {
    const item = element("div", undefined, "stat");
    item.append(element("b", counts[s]), verdict[s]);
    stats.append(item);
  }
  byId("scope").textContent =
    "当前任务 · " +
    (currentRun()?.name || "仿真演示") +
    " · 两种视口共 " +
    obs.length +
    " 个验收项，已判定 " +
    (obs.length - counts.pending) +
    " 项。";
  const issues = byId("issues");
  issues.replaceChildren();
  for (const o of obs.filter((o) => ["fail", "partial"].includes(o.status))) {
    const a = element(
      "a",
      views[o.view] +
        " · " +
        o.check.title +
        " · " +
        verdict[o.status] +
        (o.note ? "　" + o.note : ""),
      "issue",
    );
    a.href = stateURL(o.view, o.check.id);
    a.onclick = (e) => {
      e.preventDefault();
      jump(o);
    };
    issues.append(a);
  }
}
function setView(v) {
  view = v;
  for (const b of document.querySelectorAll("[data-view]"))
    b.setAttribute("aria-pressed", b.dataset.view === v);
  history.replaceState(null, "", stateURL());
  fitFrames();
  renderChecks();
  summary();
}
function render() {
  byId("saved").textContent = "";
  loadNotes();
  for (const b of byId("tasks").children)
    b.setAttribute("aria-pressed", b.dataset.id === task.id);
  byId("taskTitle").textContent = task.title;
  byId("prompt").textContent = currentRun()?.instruction || task.prompt;
  byId("change").textContent = task.change;
  byId("keep").textContent = task.keep;
  const palette = byId("palette");
  palette.replaceChildren();
  if (task.palette)
    for (const [name, hex] of colours) {
      const s = element("span", undefined, "swatch"),
        i = element("i");
      i.style.background = hex;
      s.append(i, name + " " + hex);
      palette.append(s);
    }
  const list = byId("runs");
  list.replaceChildren(new Option("仿真演示", "demo"));
  imported
    .filter((r) => r.task === task.id)
    .forEach((r) => list.add(new Option(r.name, r.id)));
  list.value = runId;
  const run = currentRun();
  byId("sampleType").textContent = run
    ? "本机导入 · " + run.beforeFile + " → " + run.afterFile
    : "仿真演示 · 人工构造的两版网页，用于练习验收";
  setView(view);
  previews();
}
function exportReport() {
  const run = currentRun();
  const page = document.implementation.createHTMLDocument(
    task.title + " · 验收报告",
  );
  page.documentElement.lang = "zh-CN";
  const style = page.createElement("style");
  style.textContent =
    "body{max-width:950px;margin:35px auto;padding:0 18px;font:16px/1.6 system-ui;color:#173a36}table{border-collapse:collapse;width:100%}td,th{padding:8px;border:1px solid #bbc9bf;text-align:left;white-space:pre-wrap}a{color:#14644f}";
  page.head.append(style);
  page.body.append(
    element("h1", task.title),
    element(
      "p",
      run
        ? "本机导入 · " + run.name + "（回查需在保留样本的原浏览器中打开）"
        : "仿真演示 · 人工构造样本",
    ),
    element("p", rounds().join(" → ")),
    element("p", "改稿指令：" + (run?.instruction || task.prompt)),
    element("p", "本轮修改：" + task.change),
    element("p", "需要保留：" + task.keep),
  );
  if (run)
    page.body.append(
      element("p", "源文件：" + run.beforeFile + " → " + run.afterFile),
    );
  const obs = observations();
  page.body.append(
    element(
      "p",
      states
        .map((s) => verdict[s] + " " + obs.filter((o) => o.status === s).length)
        .join("　"),
    ),
  );
  const table = element("table"),
    head = table.createTHead().insertRow();
  for (const t of ["视口", "验收项", "结果", "观察记录", "回查"])
    head.append(element("th", t));
  const body = table.createTBody();
  for (const o of obs) {
    const tr = body.insertRow();
    for (const t of [views[o.view], o.check.title, verdict[o.status], o.note])
      tr.insertCell().textContent = t;
    const a = element("a", "打开对应记录");
    a.href = stateURL(o.view, o.check.id);
    tr.insertCell().append(a);
  }
  page.body.append(table);
  const url = URL.createObjectURL(
    new Blob(["<!doctype html>" + page.documentElement.outerHTML], {
      type: "text/html;charset=utf-8",
    }),
  );
  const a = element("a");
  a.href = url;
  a.download = "W01-" + task.id + "-" + runId + "-验收报告.html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
async function init() {
  const originalHash = location.hash;
  if (originalHash.startsWith("#sample/")) {
    location.replace("../" + location.search + originalHash);
    return;
  }
  let unavailable = false;
  try {
    db = await openDB();
    imported = await allRuns();
  } catch {
    unavailable = true;
  }
  const requested = params.get("run");
  if (imported.some((r) => r.task === task.id && r.id === requested))
    runId = requested;
  for (const c of cases) {
    const b = element("button", c.tab);
    b.dataset.id = c.id;
    b.onclick = () => {
      task = c;
      runId = "demo";
      render();
    };
    byId("tasks").append(b);
  }
  createPanes();
  render();
  if (requested && runId === "demo")
    byId("saved").textContent = "此浏览器没有该运行样本，当前显示仿真演示。";
  if (unavailable) {
    byId("importBtn").disabled = true;
    byId("sampleType").textContent += " · 当前浏览器无法保存导入样本";
  }
  byId("runs").onchange = (e) => {
    runId = e.target.value;
    render();
  };
  document
    .querySelectorAll("[data-view]")
    .forEach((b) => (b.onclick = () => setView(b.dataset.view)));
  byId("batch").ontoggle = () => {
    if (byId("batch").open) renderLedger();
  };
  byId("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(byId("prompt").textContent);
      byId("copy").textContent = "已复制";
      setTimeout(() => (byId("copy").textContent = "复制改稿指令"), 1200);
    } catch {
      const r = document.createRange();
      r.selectNodeContents(byId("prompt"));
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      byId("saved").textContent = "指令已选中，可手动复制";
    }
  };
  window.addEventListener("storage", (e) => {
    if (e.key === storeKey()) {
      loadNotes();
      renderChecks();
      summary();
    } else if (byId("batch").open) renderLedger();
  });
  byId("reset").onclick = previews;
  byId("download").onclick = exportReport;
  const dialog = byId("import"),
    form = byId("upload");
  byId("importBtn").onclick = () => {
    form.reset();
    byId("uploadError").textContent = "";
    byId("importTask").textContent = task.title;
    form.elements.instruction.value = task.prompt;
    byId("beforeLabel").textContent = rounds()[0];
    byId("afterLabel").textContent = rounds()[1];
    dialog.showModal();
  };
  byId("cancel").onclick = () => dialog.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const submit = form.querySelector("[type=submit]");
    submit.disabled = true;
    try {
      const a = form.elements.before.files[0],
        b = form.elements.after.files[0];
      const [before, after] = await Promise.all([a.text(), b.text()]);
      const name = form.elements.name.value.trim(),
        instruction = form.elements.instruction.value.trim();
      if (!name || !instruction || !before.trim() || !after.trim())
        throw Error("请填写运行名称、指令和两份有效 HTML。");
      const run = {
        id: crypto.randomUUID(),
        task: task.id,
        name,
        instruction,
        before,
        after,
        beforeFile: a.name,
        afterFile: b.name,
      };
      await addRun(run);
      imported.push(run);
      runId = run.id;
      dialog.close();
      render();
    } catch (err) {
      byId("uploadError").textContent = "导入失败：" + err.message;
    } finally {
      submit.disabled = false;
    }
  };
  if (originalHash.startsWith("#check-")) {
    const o = observations().find(
      (o) => o.view === view && "#check-" + o.check.id === originalHash,
    );
    if (o) jump(o);
  }
}
init();
