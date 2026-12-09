"""校验整批评分，将独立评审、分歧与仲裁入口汇总到 HTML。"""

import argparse
import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
FLAGS = ["紫蓝渐变", "均分三列卡片", "缺乏视觉焦点", "图标风格割裂"]
ISSUES = [
    "窄屏溢出",
    "改稿交互回退",
    "内容错位",
    "缺少入口",
    "参考图过度照搬",
    "资源失效",
]
LEVELS = ["无", "P2", "P1", "P0"]


def read(p):
    return json.loads(p.read_text(encoding="utf8"))


def report(batch, results, out, label):
    key = read(batch / "private/mapping_key.json")
    entries = {tid: [] for tid in key["tasks"]}
    seen = set()
    for file in sorted(results.glob("result_*.json")):
        data = read(file)
        rid = data["reviewer"]
        expected = {k for k, v in key["tasks"].items() if rid in v["reviewers"]}
        if (
            not expected
            or data["batch"] != key["batch"]
            or rid in seen
            or set(data["rows"]) != expected
        ):
            raise ValueError(f"批次、评审身份、重复记录或任务清单不符：{file.name}")
        seen.add(rid)
        for tid, row in data["rows"].items():
            if row["winner"] not in ["A", "B", "平"] or (
                not isinstance(row["notes"], str) or not row["notes"].strip()
            ):
                raise ValueError(f"{tid} 胜负或备注无效")
            for side in ["A", "B"]:
                s = row[side]
                if (
                    type(s["usable"]) != bool
                    or s["severity"] not in LEVELS
                    or s["fit"] not in ["符合", "部分符合", "偏离"]
                    or s["stable"] not in ["通过", "回归"]
                    or not isinstance(s["auto"], dict)
                    or not isinstance(s["flags"], list)
                    or not set(s["flags"]) <= set(FLAGS)
                    or not isinstance(s["issues"], list)
                    or not set(s["issues"]) <= set(ISSUES)
                ):
                    raise ValueError(f"{tid}/{side} 标注无效")
                for name, obs in s["auto"].items():
                    if (
                        name
                        not in {"v1_desktop", "v1_mobile", "v2_desktop", "v2_mobile"}
                        or not isinstance(obs, dict)
                        or type(obs.get("checked")) is not bool
                        or type(obs.get("overflow")) not in (int, float)
                        or obs["overflow"] < 0
                        or not isinstance(obs.get("errors"), list)
                        or not all(isinstance(e, str) for e in obs["errors"])
                    ):
                        raise ValueError(f"{tid}/{side} 自动检测记录无效")
            entries[tid].append(dict(reviewer=rid, **row))
    rows = []
    for tid, t in key["tasks"].items():
        if {r["reviewer"] for r in entries[tid]} != set(t["reviewers"]):
            raise ValueError(f"{tid} 缺评，请补齐再出报")
        first, second = entries[tid]
        conflict = first["winner"] != second["winner"] or any(
            (first[k]["severity"] == "P0") != (second[k]["severity"] == "P0")
            for k in ("A", "B")
        )
        rows.append(dict(id=tid, **t, votes=entries[tid], is_conflict=conflict))
    data = dict(
        id=key["batch"],
        label=label,
        rows=rows,
        bench=os.path.relpath(HERE / "workbench.html", out.parent),
        base=os.path.relpath(batch, HERE),
    )
    template = (HERE / "report_template.html").read_text()
    out.write_text(
        template.replace(
            '"__EMBEDDED_REPORT__"', json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
        )
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--batch", type=Path, required=True)
    p.add_argument("--results", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--label", required=True)
    a = p.parse_args()
    report(a.batch, a.results, a.out, a.label)
