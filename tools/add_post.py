#!/usr/bin/env python3
"""민가이버의 피클 실전 팁 노트 — 새 글 한 편 추가 도우미.

하는 일
  1) posts/{date}-{slug}.html 글 파일을 만든다.
  2) index.html 의 <!-- POSTS:START --> / <!-- POSTS:END --> 사이 맨 위에 카드를 넣는다.
  3) published.json 의 queue 에서 해당 tipId 를 빼고 published 맨 앞에 기록한다.

사용 예
  python3 tools/add_post.py \\
    --tip-id m_1796918286970 \\
    --slug just-say-it-first \\
    --title '"이런 것도 될까?" 싶어도 일단 말만 던져 보세요' \\
    --subtitle '안 될 것 같아 포기하기 전에 피클에게 먼저 물어보기' \\
    --category 시작하기 \\
    --summary '혼자 미리 접지 말고, 말 한 번 던져 보는 것에서 시작합니다.' \\
    --body /tmp/body.html

  --date 를 주지 않으면 Asia/Seoul 기준 오늘 날짜를 쓴다.
  --dry-run 을 주면 파일을 쓰지 않고 결과만 보여 준다.
  --allow-same-date 를 주면 같은 날짜에 이미 글이 있어도 새 글을 추가한다(특별편 등).

  선택 사항 (없어도 그대로 동작한다)
    --keywords '측면 버튼 빅스비 음성'   목록 검색에만 쓰이는 보조 키워드
    --tags '갤럭시,음성'                목록의 태그 필터 칩 (쉼표 구분)

  만드는 글 페이지에는 목차(TOC)·다크모드·읽기 진행률을 담당하는
  assets/js/site.js 가 함께 들어간다.
  글 페이지의 post-head 와 목록 카드의 li 에도 조회수용 data-view-slug 와
  조회수 자리(span.view-count, 기본 hidden)를 함께 넣는다.
"""

import argparse
import datetime
import html
import json
import sys
import zoneinfo
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"
DATA = ROOT / "published.json"
TZ = zoneinfo.ZoneInfo("Asia/Seoul")
START = "<!-- POSTS:START -->"
END = "<!-- POSTS:END -->"

PAGE = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#fbf9f4">
<script>
  // 저장된 테마를 화면이 그려지기 전에 적용해 깜빡임을 줄입니다.
  (function () {{
    try {{
      var saved = localStorage.getItem('pickle-tips-theme');
      var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      var theme = (saved === 'light' || saved === 'dark') ? saved : (dark ? 'dark' : 'light');
      document.documentElement.setAttribute('data-theme', theme);
    }} catch (err) {{}}
  }})();
</script>
<style>
  /* 스타일시트를 읽기 전 흰 화면이 번쩍이지 않도록 배경색만 먼저 칠합니다. */
  html {{ background: #fbf9f4; }}
  html[data-theme="dark"] {{ background: #101310; }}
</style>
<title>{title} · 민가이버의 피클 실전 팁 노트</title>
<meta name="description" content="{summary}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{summary}">
<meta property="og:type" content="article">
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>🥒</text></svg>">
<link rel="stylesheet" href="../style.css">
</head>
<body>

<header class="site-header site-header--compact">
  <div class="wrap">
    <div class="header-row">
      <p class="brand"><a href="../index.html">Pickle Tips</a> <span class="dot">·</span> {no}편</p>
      <button class="theme-toggle" type="button" data-theme-toggle aria-label="테마 바꾸기">
        <span class="theme-toggle__icon" aria-hidden="true">🖥</span>
        <span class="theme-toggle__label">시스템</span>
      </button>
    </div>
    <p class="site-desc"><a href="../index.html">🥒 민가이버의 피클 실전 팁 노트</a></p>
  </div>
</header>

<main class="wrap">
  <article class="post">

    <header class="post-head" data-view-slug="{slug}">
      <div class="card-meta">
        <span class="chip">{category}</span>
        <time datetime="{date}">{date_kr}</time>
        <span class="view-count" data-view-count hidden>조회 <span class="view-count__n" data-view-count-n>0</span></span>
      </div>
      <h1>{title}</h1>
      <p class="subtitle">{subtitle}</p>
    </header>

    <div class="prose">
{body}
    </div>

    <nav class="post-nav">
      <a class="btn" href="../index.html">← 글 목록으로</a>
{prev_button}
    </nav>

  </article>
</main>

<footer class="site-footer">
  <div class="wrap">
    <p>민가이버의 피클 실전 팁 노트 · {date_kr} 발행</p>
    <p>피클(AI 비서)을 직접 써 보며 남긴 기록입니다. 개인정보는 담지 않습니다.</p>
  </div>
</footer>

<script src="../assets/js/site.js" defer></script>

</body>
</html>
"""

CARD = """    <li data-category="{category}"{extra} data-view-slug="{slug}">
      <a class="card" href="{path}">
        <div class="card-meta">
          <span class="chip">{category}</span>
          <time datetime="{date}">{date_kr}</time>
          <span class="view-count" data-view-count hidden>조회 <span class="view-count__n" data-view-count-n>0</span></span>
        </div>
        <h3>{title}</h3>
        <p>{summary}</p>
        <span class="more">읽기 →</span>
      </a>
    </li>
"""


def korean_date(d: datetime.date) -> str:
    return f"{d.year}년 {d.month}월 {d.day}일"


def indent(body: str) -> str:
    lines = body.strip("\n").splitlines()
    return "\n".join(("      " + ln) if ln.strip() else "" for ln in lines)


def card_extra(keywords: str, tags: str) -> str:
    """카드에 붙일 검색·필터용 data 속성 문자열. 비어 있으면 생략한다."""
    parts = []
    keywords = " ".join(keywords.split())
    if keywords:
        parts.append(f' data-keywords="{html.escape(keywords)}"')
    tag_list = [t.strip() for t in tags.split(",") if t.strip()]
    if tag_list:
        parts.append(f' data-tags="{html.escape(",".join(tag_list), quote=True)}"')
    return "".join(parts)


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--tip-id", required=True)
    p.add_argument("--slug", required=True)
    p.add_argument("--title", required=True)
    p.add_argument("--subtitle", required=True)
    p.add_argument("--category", required=True)
    p.add_argument("--summary", required=True)
    p.add_argument("--body", required=True, help="본문 HTML 조각 파일 경로")
    p.add_argument("--date", default=None, help="YYYY-MM-DD (기본: 오늘, Asia/Seoul)")
    p.add_argument("--allow-same-date", action="store_true", help="같은 날짜에 이미 발행된 글이 있어도 추가한다")
    p.add_argument("--keywords", default="", help="(선택) 목록 검색용 보조 키워드")
    p.add_argument("--tags", default="", help="(선택) 태그 필터 칩, 쉼표로 구분")
    p.add_argument("--dry-run", action="store_true")
    a = p.parse_args()

    data = json.loads(DATA.read_text(encoding="utf-8"))
    today = datetime.date.fromisoformat(a.date) if a.date else datetime.datetime.now(TZ).date()

    for item in data["published"]:
        if item["date"] == today.isoformat() and not a.allow_same_date:
            print(f"SKIP: {today} 에 이미 발행된 글이 있습니다 ({item['path']})", file=sys.stderr)
            return 2
        if item["tipId"] == a.tip_id:
            print(f"SKIP: tipId {a.tip_id} 는 이미 발행됨 ({item['path']})", file=sys.stderr)
            return 2

    body = Path(a.body).read_text(encoding="utf-8")
    no = len(data["published"]) + 1
    path = f"posts/{today.isoformat()}-{a.slug}.html"
    date_kr = korean_date(today)

    prev = data["published"][0] if data["published"] else None
    prev_button = (
        f'      <a class="btn primary" href="../{prev["path"]}">{html.escape(prev["title"])} →</a>'
        if prev
        else ""
    )

    page = PAGE.format(
        title=html.escape(a.title),
        summary=html.escape(a.summary),
        subtitle=html.escape(a.subtitle),
        category=html.escape(a.category),
        date=today.isoformat(),
        date_kr=date_kr,
        no=no,
        slug=html.escape(a.slug, quote=True),
        body=indent(body),
        prev_button=prev_button,
    )
    card = CARD.format(
        path=path,
        category=html.escape(a.category),
        extra=card_extra(a.keywords, a.tags),
        date=today.isoformat(),
        date_kr=date_kr,
        slug=html.escape(a.slug, quote=True),
        title=html.escape(a.title),
        summary=html.escape(a.summary),
    )

    index = INDEX.read_text(encoding="utf-8")
    if START not in index or END not in index:
        print("ERROR: index.html 에 POSTS 마커가 없습니다.", file=sys.stderr)
        return 3
    head, rest = index.split(START, 1)
    old_inner, tail = rest.split(END, 1)
    old_cards = old_inner.strip("\n")
    new_inner = f"\n{card}{old_cards}".rstrip("\n") + "\n" if old_cards else f"\n{card}"
    new_index = f"{head}{START}{new_inner}{END}{tail}"

    record = {
        "no": no,
        "tipId": a.tip_id,
        "date": today.isoformat(),
        "slug": a.slug,
        "title": a.title,
        "subtitle": a.subtitle,
        "category": a.category,
        "summary": a.summary,
        "tags": [t.strip() for t in a.tags.split(",") if t.strip()],
        "keywords": " ".join(a.keywords.split()),
        "path": path,
        "url": data["site"]["baseUrl"].rstrip("/") + "/" + path,
    }
    data["published"].insert(0, record)
    before = len(data["queue"])
    data["queue"] = [q for q in data["queue"] if q["tipId"] != a.tip_id]
    if len(data["queue"]) == before:
        print(f"NOTE: queue 에 {a.tip_id} 가 없어 published 에만 기록했습니다.", file=sys.stderr)

    if a.dry_run:
        print(f"[dry-run] {path} / {no}편 / queue {len(data['queue'])}편 남음")
        return 0

    (ROOT / path).parent.mkdir(parents=True, exist_ok=True)
    (ROOT / path).write_text(page, encoding="utf-8")
    INDEX.write_text(new_index, encoding="utf-8")
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"OK: {path} 발행 · {no}편 · queue {len(data['queue'])}편 남음")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
