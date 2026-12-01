"""Вытаскивает сохранённые примеры ответов (Examples) из экспорта коллекции Postman
в обычные JSON-файлы. В сеть не ходит: читает только локальный файл коллекции.

Запуск из корня репозитория:
    python tools/extract_examples.py docs/postman/ApexPulse.postman_collection.json

Результат по умолчанию: backend/fixtures/sources/<источник>/<запрос>.json
плюс backend/fixtures/sources/INDEX.md со списком файлов.
"""
import argparse
import json
import re
import sys
from pathlib import Path

TRANSLIT = dict(zip(
    "абвгдеёжзийклмнопрстуфхцчшщъыьэюя",
    ["a", "b", "v", "g", "d", "e", "e", "zh", "z", "i", "y", "k", "l", "m", "n", "o", "p",
     "r", "s", "t", "u", "f", "kh", "ts", "ch", "sh", "shch", "", "y", "", "e", "yu", "ya"],
))

# Папки коллекции → короткие имена каталогов
SOURCES = [
    ("jolpica", "jolpica"),
    ("thesportsdb", "thesportsdb"),
    ("openf1", "openf1"),
    ("live timing", "livetiming"),
]


def slug(text: str) -> str:
    text = "".join(TRANSLIT.get(ch, ch) for ch in text.lower())
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text[:80] or "example"


def source_dir(folder_name: str) -> str:
    low = folder_name.lower()
    for key, name in SOURCES:
        if key in low:
            return name
    return slug(folder_name)


def iter_requests(items, folder=""):
    for item in items:
        if "item" in item:
            yield from iter_requests(item["item"], item["name"])
        elif "request" in item:
            yield folder, item


def url_of(request) -> str:
    url = request.get("url", "")
    return url.get("raw", "") if isinstance(url, dict) else url


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("collection", type=Path, help="экспорт коллекции Postman (v2.1)")
    ap.add_argument("-o", "--out", type=Path, default=Path("backend/fixtures/sources"))
    args = ap.parse_args()

    collection = json.loads(args.collection.read_text(encoding="utf-8"))
    variables = {v["key"]: v.get("value", "") for v in collection.get("variable", [])}

    def resolve(s: str) -> str:
        for _ in range(3):  # переменные могут ссылаться на другие ({{tsdb}} → {{tsdb_key}})
            s = re.sub(r"{{(\w+)}}", lambda m: str(variables.get(m.group(1), m.group(0))), s)
        return s

    rows, skipped = [], []
    used = set()
    for folder, item in iter_requests(collection.get("item", [])):
        examples = item.get("response", [])
        if not examples:
            skipped.append(item["name"])
            continue
        for ex in examples:
            sub = source_dir(folder)
            name = slug(ex.get("name") or item["name"])
            path = args.out / sub / f"{name}.json"
            n = 2
            while path in used:  # два примера с одинаковым именем
                path = args.out / sub / f"{name}-{n}.json"
                n += 1
            used.add(path)

            body = ex.get("body") or ""
            try:
                data = json.loads(body.lstrip("﻿")) if body.strip() else None
                text = json.dumps(data, ensure_ascii=False, indent=2)
            except json.JSONDecodeError:
                text = body  # не JSON (например, HTML-страница ошибки) — сохраняем как есть
                path = path.with_suffix(".txt")

            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text + "\n", encoding="utf-8")
            req_url = resolve(url_of(ex.get("originalRequest") or item["request"]))
            rows.append((sub, path, item["name"], ex.get("code", ""), req_url, len(text.encode("utf-8"))))

    if not rows:
        print("В коллекции нет сохранённых примеров. Экспортируй её заново из Postman.", file=sys.stderr)
        return 1

    lines = ["# Сохранённые ответы источников данных", "",
             f"Сгенерировано из `{args.collection.name}` скриптом `tools/extract_examples.py`. Руками не править.", "",
             "| Источник | Файл | Запрос | Код | Размер |", "|---|---|---|---|---|"]
    for sub, path, req, code, url, size in rows:
        rel = path.relative_to(args.out).as_posix()
        lines.append(f"| {sub} | [{rel}]({rel}) | {req} | {code} | {size / 1024:.1f} KB |")
    lines += ["", "## Адреса запросов", ""]
    lines += [f"- `{path.relative_to(args.out).as_posix()}`: {url}" for _, path, _, _, url, _ in rows]
    (args.out / "INDEX.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    total = sum(r[5] for r in rows)
    print(f"Сохранено файлов: {len(rows)} ({total / 1024:.0f} KB) → {args.out}")
    for r in sorted(rows, key=lambda r: -r[5])[:3]:
        print(f"  самый большой: {r[1].as_posix()} ({r[5] / 1024:.0f} KB)")
    if skipped:
        print(f"Без примеров ({len(skipped)}): " + ", ".join(skipped))
    return 0


if __name__ == "__main__":
    sys.exit(main())
