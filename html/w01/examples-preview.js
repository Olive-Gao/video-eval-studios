// The interview gallery, scoring desk and reports share the same batch and task IDs.
(async () => {
  const root = document.getElementById("live-examples");
  const el = (id) => document.getElementById(id);
  const frame = el("example-view"),
    desk = el("flow-desk"),
    reviewer = el("case-reviewer");
  const report = el("preview-report"),
    lightbox = el("example-lightbox");
  const cards = [...root.querySelectorAll("[data-example]")];
  const steps = [...el("flow-steps").querySelectorAll("[data-step]")];
  const names = Object.fromEntries(
    cards.map((c) => [c.dataset.example, c.querySelector("b").textContent]),
  );
  const hints = {
    T001: "在 390px 视口比较两侧宽度，再切回首版查看溢出是否消失。",
    T002: "在两侧点「年付」，对照金额和运行报错。",
    T003: "切换五月和六月，检查图表与明细。打开分歧仲裁可对照两位评审的依据。",
  };
  const query = new URLSearchParams(location.search);
  const packDir = "lab/interview/tasks/";
  const ids = ["r01", "r02", "r03", "r04"];
  let packs;
  try {
    packs = await Promise.all(
      ids.map(async (id) => {
        const res = await fetch(packDir + "task_" + id + ".json");
        if (!res.ok) throw Error("HTTP " + res.status);
        return res.json();
      }),
    );
  } catch (e) {
    el("example-hint").textContent = "任务包加载失败，请刷新重试。" + e.message;
    return;
  }
  const batch = packs[0].batch;
  const owners = (t) =>
    packs.filter((p) => p.tasks.some((x) => x.id === t)).map((p) => p.reviewer);
  const receipt = (t, r) =>
    JSON.parse(
      localStorage.getItem("html-vote:" + batch + ":" + t + ":" + r) || "null",
    );
  let task = Object.hasOwn(names, query.get("example"))
    ? query.get("example")
    : "T001";
  let person = owners(task).includes(query.get("reviewer"))
    ? query.get("reviewer")
    : owners(task)[0];
  let step = steps.some((b) => b.dataset.step === query.get("step"))
    ? query.get("step")
    : "preview";
  let observer;
  function selectTask(t, r) {
    task = t;
    person = owners(t).includes(r) ? r : owners(t)[0];
  }
  function action(text, fn) {
    const b = document.createElement("button");
    b.textContent = text;
    b.onclick = fn;
    return b;
  }
  function showDesk() {
    const assigned = step === "assign";
    desk.replaceChildren();
    const h = document.createElement("h3");
    h.textContent = assigned ? "领取匿名评审任务" : "本机交卷记录";
    const tip = document.createElement("p");
    tip.textContent = assigned
      ? "选一行开始。每组分给两位评审，草稿按评审身份分别保存。"
      : "提交会覆盖同一评审的上一票。另一位独立提交后，这组才参与一致率和分歧判断。";
    desk.append(h, tip);
    const table = document.createElement("table");
    const header = table.createTHead().insertRow();
    for (const title of ["评审", "匿名配对", "交卷状态", "操作"]) {
      const th = document.createElement("th");
      th.textContent = title;
      header.append(th);
    }
    for (const p of packs)
      for (const t of p.tasks) {
        const row = table.insertRow(),
          vote = receipt(t.id, p.reviewer);
        for (const value of [
          p.reviewer,
          t.id + " · " + names[t.id],
          vote ? "已提交 · " + vote.winner : "待提交",
        ])
          row.insertCell().textContent = value;
        const controls = row.insertCell();
        controls.append(
          action(assigned ? "领取并对照" : vote ? "复看打分" : "去打分", () => {
            selectTask(t.id, p.reviewer);
            go(assigned ? "preview" : "score");
          }),
        );
        if (assigned) {
          const link = document.createElement("a");
          link.href = packDir + "task_" + p.reviewer + ".json";
          link.download = "task_" + p.reviewer + ".json";
          link.textContent = "任务包";
          link.style.marginLeft = "8px";
          controls.append(link);
        }
      }
    desk.append(table);
    if (!assigned) {
      const bar = document.createElement("div");
      bar.className = "desk-tools";
      bar.append(action("查看本机汇总报告", () => go("summary")));
      desk.append(bar);
    }
  }
  function go(next, opts = {}) {
    step = next;
    document.body.dataset.step = step;
    const isDesk = step === "assign" || step === "receipts";
    const isReport = step === "summary" || step === "arbitrate";
    const isReview = step === "preview" || step === "score";
    for (const b of steps)
      b.setAttribute("aria-pressed", String(b.dataset.step === step));
    for (const c of cards)
      c.setAttribute("aria-pressed", String(c.dataset.example === task));
    const page = new URL(location.href);
    for (const [key, val] of Object.entries({
      step,
      example: task,
      reviewer: person,
    }))
      page.searchParams.set(key, val);
    history.replaceState(null, "", page);
    root.querySelector(".example-choices").hidden = step !== "preview";
    el("score-case-label").hidden = step !== "score";
    el("score-case").value = task;
    root.querySelector(".example-actions").hidden = !isReview;
    reviewer.replaceChildren(...owners(task).map((id) => new Option(id, id)));
    reviewer.value = person;
    desk.hidden = !isDesk;
    frame.hidden = isDesk;
    report.textContent = "查看分歧仲裁";
    el("example-hint").textContent =
      step === "score"
        ? task +
          " · " +
          names[task] +
          "　分别为作品 A、B 打分，填写胜方与依据后提交。"
        : hints[task];
    if (isDesk) {
      frame.removeAttribute("src");
      showDesk();
      return;
    }
    const url = new URL(
      isReport ? packDir + "report.html" : "lab/workbench.html",
      location.href,
    );
    url.searchParams.set("ui", "atelier2");
    url.searchParams.set("embed", "1");
    url.searchParams.set("flow", "1");
    if (isReport) {
      const hasVotes = packs.some((p) =>
        p.tasks.some((t) => receipt(t.id, p.reviewer)),
      );
      url.searchParams.set(
        "source",
        step === "arbitrate" && !hasVotes ? "sample" : "local",
      );
      if (step === "arbitrate") url.hash = "conflicts";
    } else {
      const props = {
        base: "interview/tasks",
        reviewer: person,
        task,
        round: opts.round || "v2",
        viewport: opts.viewport || "mobile",
        panel: step,
      };
      for (const [key, val] of Object.entries(props))
        url.searchParams.set(key, val);
    }
    frame.title = isReport
      ? "汇总报告与分歧仲裁"
      : names[task] + (step === "score" ? " · 人工打分台" : " · 交互预览");
    frame.src = url.href;
  }
  frame.addEventListener("load", () => {
    const doc = frame.contentDocument;
    if (!doc?.body || frame.hidden) return;
    const resize = () => {
      frame.style.height =
        Math.ceil(doc.body.getBoundingClientRect().height + 4) + "px";
    };
    observer?.disconnect();
    observer = new ResizeObserver(resize);
    observer.observe(doc.body);
    resize();
    doc.addEventListener("click", (event) => {
      const link = event.target.closest("a[href]");
      if (!link) return;
      const u = new URL(link.href),
        t = u.searchParams.get("task");
      if (
        u.origin !== location.origin ||
        !u.pathname.endsWith("/lab/workbench.html") ||
        !Object.hasOwn(names, t)
      )
        return;
      event.preventDefault();
      selectTask(t, u.searchParams.get("reviewer"));
      go("preview", {
        round: u.searchParams.get("round"),
        viewport: u.searchParams.get("viewport"),
      });
    });
  });
  addEventListener("message", (e) => {
    if (
      e.source === frame.contentWindow &&
      e.origin === location.origin &&
      e.data?.type === "w01-submitted" &&
      e.data.task === task &&
      e.data.reviewer === person
    ) {
      go("receipts");
      root.scrollIntoView({ block: "start" });
    }
  });
  el("hero-score").onclick = () => {
    go("score");
    root.scrollIntoView({ block: "start" });
  };
  el("score-case").onchange = () => {
    selectTask(el("score-case").value, person);
    go("score");
  };
  for (const btn of steps) btn.onclick = () => go(btn.dataset.step);
  for (const c of cards)
    c.onclick = () => {
      selectTask(c.dataset.example, person);
      go(step === "score" ? "score" : "preview");
    };
  reviewer.onchange = () => {
    person = reviewer.value;
    go(step);
  };
  report.onclick = () => go("arbitrate");
  el("preview-reference").onclick = () => {
    const img = cards
      .find((c) => c.dataset.example === task)
      .querySelector("img");
    const large = lightbox.querySelector("img");
    large.src = img.src;
    large.alt = img.alt;
    lightbox.showModal();
  };
  lightbox.querySelector("button").onclick = () => lightbox.close();
  addEventListener("storage", (e) => {
    if (!desk.hidden && e.key?.startsWith("html-vote:" + batch + ":"))
      showDesk();
  });
  go(step);
})();
