"""创建可复现操作的演示样本。运行时选择新的输出目录。"""

import argparse
import json
from pathlib import Path
from pack_tasks import pack, save
from generate_report import report

CATALOG = [
    (
        "q01",
        "河流博物志",
        "科普展厅",
        "长江上游|长江中游|长江下游",
        "雪山与峡谷|江湖与湿地|江口与潮汐",
        "#335e52",
    ),
    (
        "q02",
        "器物春季展",
        "品牌落地页",
        "陶器|木器|织物",
        "粗陶花器|榉木餐盘|棉麻织片",
        "#984c34",
    ),
    (
        "q03",
        "城市观察",
        "数据看板",
        "南京|苏州|杭州",
        "观测点 18 个|观测点 12 个|观测点 15 个",
        "#345476",
    ),
]
GROUPS = [
    "MiniMax Agent · 基础提示",
    "MiniMax Agent · 风格约束",
    "MiniMax Agent · 约束＋参考图",
    "天工超级智能体 · 基础提示",
    "Kimi · 基础提示",
]


def seed(root, output):
    questions = []
    for idx, (qid, title, scene, choices, details, ink) in enumerate(CATALOG):
        opts = choices.split("|")
        values = details.split("|")
        ref = f"refs/{qid}.svg"
        q = dict(
            id=qid,
            title=title,
            scene=scene,
            ref=ref,
            brief=f"为「{title}」制作包含{choices.replace('|','、')}的可交互单页。",
            change=["改为暖纸色底和有衬线的大标题", "以左文右图组织桌面首屏"],
            keep=["保留三项分类及对应内容", "移动端保持单列并可操作"],
            done=[
                "桌面标题与插图形成清晰主次",
                "390px 无横向溢出",
                "切换三项分类均显示对应内容",
            ],
        )
        q["comparisons"] = [
            [GROUPS[a], GROUPS[b]]
            for a, b in [(0, 1), (1, 2), (0, 2), (0, 3), (0, 4), (3, 4)]
        ]
        questions.append(q)
        shape = [
            "M0 109 Q60 20 110 77 T240 28 V140 H0Z",
            "M65 24 H142 Q185 93 144 126 H57 Q23 96 65 24Z",
            "M20 105 H56 V79 H99 V58 H145 V27 H194 V120 H20Z",
        ][idx]
        art = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 140"><rect width="240" height="140" fill="#dce3d1"/><path d="{shape}" fill="{ink}"/></svg>'
        refpath = root / ref
        refpath.parent.mkdir(parents=True, exist_ok=True)
        refpath.write_text(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 280"><rect width="600" height="280" fill="#f5f1e4"/><text x="34" y="83" font-size="16" fill="'
            + ink
            + '">'
            + scene
            + '</text><text x="32" y="140" font-family="serif" font-size="37">'
            + title
            + '</text><path d="M34 181H220 M34 191H180" stroke="#938f82"/><svg x="300" y="42" width="265" height="190" viewBox="0 0 240 140">'
            + art.split(">", 1)[1]
            + "</svg>"
        )
        for g, name in enumerate(GROUPS):
            for r in (1, 2):
                styled = g in (1, 2) or r == 2
                split = g == 2 or (g == 1 and r == 2)
                hero = "grid-template-columns:1fr 1fr" if split else ""
                overflow = (
                    "main{min-width:560px}" if idx == 0 and g == 0 and r == 2 else ""
                )
                script = (
                    "throw new TypeError('未找到分类面板')"
                    if idx == 1 and g == 1 and r == 2
                    else "out.textContent=data[i]"
                )
                page = f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title><style>
                *{{box-sizing:border-box}}body{{margin:0;color:{ink if styled else '#383264'};background:{'#f5f1e4' if styled else '#f2effc'};font:16px system-ui}}main{{max-width:980px;margin:auto;padding:6%}}header{{display:grid;{hero};gap:22px;align-items:center;border-bottom:1px solid;padding:30px 0}}h1{{font: bold clamp(30px,5vw,64px) {'serif' if styled else 'sans-serif'};margin:12px 0}}svg{{width:100%;max-height:250px}}section{{padding:32px 0;border-bottom:1px solid #aaa}}button{{padding:10px;border:1px solid;color:inherit;background:transparent;cursor:pointer}}p{{line-height:1.8}}@media(max-width:600px){{header{{grid-template-columns:1fr}}}}{overflow}</style>
                <main><header><div><small>{scene}</small><h1>{title}</h1><p>{' · '.join(opts)}</p></div>{art}</header>
                <section><h2>分类导览</h2>{''.join(f'<button data-i="{i}">{v}</button>' for i,v in enumerate(opts))}<p id="out">{values[0]}</p></section>{''.join(f'<section><small>{v}</small><h2>{d}</h2><p>本期{scene} · {title}</p></section>' for v,d in zip(opts,values))}</main>
                <script>const data={json.dumps(values,ensure_ascii=False)};document.querySelectorAll('button').forEach(b=>b.onclick=()=>{{const i=+b.dataset.i;{script}}})</script></html>"""
                dest = root / "samples" / qid / f"{name}_v{r}.html"
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_text(page)
    save(root / "questions.json", questions)
    batch, key = pack(root, output, 2)
    for i in (1, 2):
        reviewer = f"r{i:02d}"
        rows = {}
        for j, (tid, task) in enumerate(key.items()):
            sides = {}
            for k in ("A", "B"):
                group = GROUPS.index(task[k])
                overflow = task["question"] == "q01" and group == 0
                error = task["question"] == "q02" and group == 1
                sides[k] = dict(
                    usable=group != 4,
                    flags=["缺乏视觉焦点", "均分三列卡片"] if group == 4 else [],
                    severity="P1" if overflow or error else "无",
                    issues=(
                        ["窄屏溢出"] if overflow else ["改稿交互回退"] if error else []
                    ),
                    auto={
                        "v2_mobile": {
                            "checked": True,
                            "overflow": 170 if overflow else 0,
                            "errors": ["分类按钮触发 TypeError"] if error else [],
                        }
                    },
                    fit="符合" if group in (1, 2) else "部分符合",
                    stable="回归" if error or overflow else "通过",
                )
            winner = (
                "平"
                if sides["A"]["fit"] == sides["B"]["fit"]
                else "A" if sides["A"]["fit"] == "符合" else "B"
            )
            if j == 0 and i == 2:
                winner = "B" if winner == "A" else "A"
            rows[tid] = dict(
                **sides,
                winner=winner,
                notes="模拟标注，用于演示统计与复核；各项数据为预置示例。",
            )
        save(
            output / "results" / f"result_{reviewer}.json",
            dict(batch=batch, reviewer=reviewer, rows=rows),
        )
    report(output, output / "results", output / "report.html", "仿真演示")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--out", type=Path, default=Path("demo"))
    a = p.parse_args()
    if a.out.exists():
        p.error("请指定新目录")
    seed(a.out / "source", a.out)
    print("python3 -m http.server 8000  →  /workbench.html")
