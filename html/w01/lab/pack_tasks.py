"""将每题的单文件网页匿名配对，生成一个独立批次。"""

import argparse
import itertools
import json
from pathlib import Path
import random
import secrets
import shutil


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf8")


def pack(source, output, count):
    if count < 2:
        raise ValueError("每组任务至少需要两位评审")
    questions = json.loads((source / "questions.json").read_text())
    batch = secrets.token_hex(8)
    rng = random.SystemRandom()
    assignment = [[] for _ in range(count)]
    key = {}
    for q in questions:
        folder = source / "samples" / q["id"]
        variants = {}
        for first in sorted(folder.glob("*_v1.html")):
            name = first.name[:-8]
            second = folder / (name + "_v2.html")
            if not second.exists():
                raise ValueError(f"缺少改稿 {second}")
            paths = {}
            for rnd, path in [("v1", first), ("v2", second)]:
                dest = Path("pages") / (secrets.token_hex(10) + ".html")
                (output / dest).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(path, output / dest)
                paths[rnd] = dest.as_posix()
            variants[name] = paths
        if len(variants) < 2:
            raise ValueError(f"{q['id']} 至少需要两组双轮网页")
        pairs = list(itertools.combinations(variants, 2))
        if q.get("comparisons"):
            allowed = {frozenset(pair) for pair in q["comparisons"]}
            pairs = [pair for pair in pairs if frozenset(pair) in allowed]
            if len(pairs) != len(allowed):
                raise ValueError(f"{q['id']} 指定了缺失的实验组")
        rng.shuffle(pairs)
        for pair in pairs:
            a, b = rng.sample(pair, 2)
            n = len(key)
            tid = f"T{n+1:03d}"
            task = dict(id=tid, question=q["id"], A=variants[a], B=variants[b])
            reviewers = [f"r{(2*n+i)%count+1:02d}" for i in range(2)]
            key[tid] = dict(A=a, B=b, question=q["id"], reviewers=reviewers)
            for i in range(2):
                assignment[(2 * n + i) % count].append(task)
    for i, tasks in enumerate(assignment, 1):
        reviewer = f"r{i:02d}"
        save(
            output / f"task_{reviewer}.json",
            dict(batch=batch, reviewer=reviewer, tasks=tasks),
        )
    for q in questions:
        ref = Path(q["ref"])
        if ref.is_absolute() or ".." in ref.parts:
            raise ValueError("参考图须位于输入目录")
        (output / ref).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source / ref, output / ref)
    save(output / "questions.json", questions)
    save(output / "private" / "mapping_key.json", dict(batch=batch, tasks=key))
    return batch, key


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source", type=Path, default=Path("source"))
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--reviewers", type=int, default=2)
    args = p.parse_args()
    if args.out.exists():
        p.error("请指定新的批次目录")
    pack(args.source, args.out, args.reviewers)
