// Preview the same anonymous task packages used in the full review workbench.
(() => {
  const root = document.getElementById("live-examples");
  const frame = document.getElementById("example-view");
  const report = document.getElementById("preview-report");
  const lightbox = document.getElementById("example-lightbox");
  const buttons = [...root.querySelectorAll("[data-example]")];
  const examples = {
    T001: {
      reviewer: "r01",
      hint: "在 390px 视口比较两侧宽度，再切回首版查看溢出是否消失。",
    },
    T002: {
      reviewer: "r03",
      hint: "在两侧作品中点「年付」，对照金额和运行报错。",
    },
    T003: {
      reviewer: "r01",
      hint: "切换五月和六月，检查指标、图表和窄屏文字。点「查看分歧仲裁」可比较两份评审意见。",
    },
  };
  let active = "T001";
  let observer;
  function show(task, adjudicate = false, round = "v2", viewport = "mobile") {
    active = task;
    for (const btn of buttons)
      btn.setAttribute("aria-pressed", String(btn.dataset.example === task));
    report.setAttribute("aria-pressed", String(adjudicate));
    report.textContent = adjudicate ? "返回网页预览" : "查看分歧仲裁";
    document.getElementById("example-hint").textContent = adjudicate
      ? "本批次有一组分歧。点「复核改稿」可在这里重新操作两侧网页。"
      : examples[task].hint;
    const url = new URL(
      adjudicate ? "lab/interview/tasks/report.html" : "lab/workbench.html",
      location.href,
    );
    url.searchParams.set("embed", "1");
    if (adjudicate) url.hash = "conflicts";
    else
      for (const [k, v] of Object.entries({
        base: "interview/tasks",
        reviewer: examples[task].reviewer,
        task,
        round,
        viewport,
      }))
        url.searchParams.set(k, v);
    observer?.disconnect();
    frame.title = adjudicate
      ? "模拟评审报告与分歧仲裁"
      : buttons.find((b) => b.dataset.example === task).innerText +
        " · 交互网页";
    frame.src = url.href;
  }
  frame.addEventListener("load", () => {
    const doc = frame.contentDocument;
    if (!doc?.body) return;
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
      const u = new URL(link.href);
      const task = u.searchParams.get("task");
      if (
        u.origin !== location.origin ||
        !u.pathname.endsWith("/lab/workbench.html") ||
        !Object.hasOwn(examples, task)
      )
        return;
      event.preventDefault();
      show(
        task,
        false,
        u.searchParams.get("round") || "v2",
        u.searchParams.get("viewport") || "mobile",
      );
    });
  });
  for (const btn of buttons) btn.onclick = () => show(btn.dataset.example);
  report.onclick = () =>
    report.getAttribute("aria-pressed") === "true"
      ? show(active)
      : show("T003", true);
  document.getElementById("preview-reference").onclick = () => {
    const original = buttons
      .find((b) => b.dataset.example === active)
      .querySelector("img");
    const enlarged = lightbox.querySelector("img");
    enlarged.src = original.src;
    enlarged.alt = original.alt;
    lightbox.showModal();
  };
  lightbox.querySelector("button").onclick = () => lightbox.close();
  show(active);
})();
