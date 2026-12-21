# 민가이버의 피클 실전 팁 노트

피클(AI 비서)을 실제로 써 보며 남긴 활용 팁을 **하루 한 편씩** 쌓는 공개 블로그입니다.
Jekyll 없이 순수 HTML + CSS + 조금의 JavaScript로만 만들어, 빌드 오류 걱정 없이 바로 뜹니다.

- 블로그: https://alsrkdlqj.github.io/pickle-tips/
- GitHub Pages: `main` 브랜치 / 루트(`/`)

## 구조

```
index.html                 글 목록(첫 화면) — 검색·필터·테마 버튼 포함
style.css                  공통 서식(라이트·다크 테마, 모바일 대응)
assets/js/site.js          화면 동작(테마·검색·목차·진행률) — 모든 글 페이지 공용
posts/{날짜}-{슬러그}.html   글 한 편
assets/img/                글에 쓰는 이미지
published.json             발행 기록 + 다음에 올릴 팁 대기열(queue)
tools/add_post.py          새 글 한 편을 안전하게 추가하는 도우미
.nojekyll                  Jekyll 처리 생략 (정적 파일 그대로 서빙)
```

## 화면 기능 (모두 `assets/js/site.js` 가 처리)

| 기능 | 동작 |
| --- | --- |
| 다크모드 | 시스템 테마를 기본으로 따르고, 머리말의 버튼으로 `시스템 → 라이트 → 다크` 3단계 전환. 고른 값은 `localStorage`(`pickle-tips-theme`)에 남고, `index.html`·글 페이지 `<head>` 의 짧은 스크립트가 화면을 그리기 전에 적용해 깜빡임을 줄입니다. |
| 글 검색 | 제목·요약·카테고리·`data-keywords` 를 실시간으로 훑습니다. 여러 단어는 AND 조건, 결과는 제목/요약에 노란 표시. `/` 키로 검색창 이동, `Esc` 로 지우기. |
| 카테고리·태그 필터 | 카테고리는 실선 칩, 태그는 점선 칩. 각 칩에 **현재 조건에서 걸리는 글 수**가 붙고, 0편인 칩은 흐려집니다. 주소창에 `?q=&cat=&tag=` 로 남아 공유·뒤로가기가 됩니다. |
| NEW 표시 | 발행 7일 이내 글 카드에 `NEW` 배지. |
| 목차(TOC) | 글 페이지에서 `h2`/`h3` 를 자동으로 뽑아 목차를 만듭니다. 넓은 화면은 펼쳐진 채, 좁은 화면은 접힌 채로 시작하고, 읽는 위치가 목차에 표시됩니다. |
| 읽기 진행률·맨 위로 | 글 페이지 위쪽 3px 진행률 바, 오른쪽 아래 `↑` 버튼. |
| 이미지 확대 | 본문 이미지를 누르면 화면 가득 보기(닫기 버튼·`Esc`). |
| 링크 복사 | 글 제목 옆 `링크 복사` — `alert` 없이 버튼 글자로만 알려 줍니다. |
| 조회수 | 목록 카드·글 머리에 `조회 N`. 카페24 조회수 API(`…/apps/pickle-tips/views.php`)가 정상 응답(`ok:true`)할 때만 나타나고, 없거나 실패하면 조용히 숨김 상태로 둡니다. 목록은 `?action=list` 한 번, 글은 6시간 중복 방지(`localStorage`) 후 `POST action:hit`. 새 글에는 `data-view-slug` 가 자동으로 붙습니다. |

`alert` / `confirm` / `prompt` 는 쓰지 않습니다(WebView 대응).

### 새 글에도 자동으로 적용되는 이유

목록의 검색·필터는 **`index.html` 의 카드 DOM 을 그대로 읽어** 만들어집니다.
그래서 `tools/add_post.py` 가 카드를 끼워 넣기만 하면 새 글도 검색·카테고리·태그에 바로 잡힙니다.
(카드의 `data-category`, `data-tags`, `data-keywords` 는 선택 사항이고, 없으면 카드 안의 글자에서 읽습니다.)

## 글 한 편 추가하는 방법

1. 본문 HTML 조각을 파일로 만든다 (예: `/tmp/body.html`).
   `<p>`, `<h2>`, `<h3>`, `<ul>`, `<figure>` 같은 조각만 쓰면 됩니다.
2. `published.json`의 `queue` 맨 앞 항목을 확인한다.
3. 아래를 실행한다.

```bash
python3 tools/add_post.py \
  --tip-id <queue[0].tipId> \
  --slug <queue[0].slug> \
  --title '<queue[0].title>' \
  --subtitle '<queue[0].subtitle>' \
  --category '<queue[0].category>' \
  --summary '<queue[0].summary>' \
  --body /tmp/body.html
```

선택 사항(없어도 그대로 동작합니다):

```bash
  --keywords '측면 버튼 빅스비 음성'   # 목록 검색에만 쓰이는 보조 키워드
  --tags '갤럭시,음성'                # 태그 필터 칩 (쉼표 구분)
```

이 스크립트가 하는 일:

- `posts/{오늘}-{슬러그}.html` 생성 (이전 글 링크 + 테마 스크립트 + `site.js` 자동 포함)
- `index.html`의 `<!-- POSTS:START -->` ~ `<!-- POSTS:END -->` 맨 위에 카드 삽입
  (`data-category`/`data-keywords`/`data-tags` 포함)
- `published.json`의 `queue`에서 해당 팁을 빼고 `published` 맨 앞에 기록(`tags`, `keywords` 포함)
- 같은 날짜에 이미 발행된 글이 있으면 아무것도 하지 않고 건너뜀

그다음 커밋·푸시하면 1~2분 뒤 Pages에 반영됩니다.

```bash
git add -A && git commit -m "글: <제목>" && git push
```

### 손으로 카드를 고칠 때

- 카드 한 장은 `<li>` 하나입니다. `<!-- POSTS:START -->`/`<!-- POSTS:END -->` 마커는 절대 지우지 마세요.
- 카드 안의 `<h3>`(제목), `<p>`(요약), `.chip`(카테고리), `<time datetime="YYYY-MM-DD">` 는 검색·NEW 표시가 읽는 자리입니다.
- 태그를 붙이려면 `<li data-tags="태그1,태그2" data-keywords="검색어 검색어">` 처럼 `li` 에 적습니다.

## 글을 쓸 때 지키는 것

> `published.json`도 블로그와 함께 **공개**됩니다. 개인적인 메모는 넣지 마세요.

- 이 저장소는 **공개**입니다. 실명·전화번호·이메일·주소·계좌/카드·가계부/자산·회사 내부 정보는 넣지 않습니다.
- 가족·지인은 "가족", "지인", "어르신"처럼 일반화하고, 필요하면 `OO`로 익명화합니다.
- 이미지는 넣기 전에 눈으로 확인합니다. 얼굴·이름·연락처·차량번호·좌석번호가 보이면 쓰지 않거나 가립니다.
- 제품 내부 구현(서버·DB·API 이름 등)은 일반 사용자 관점의 말로 바꿔 씁니다.
- 실제로 해 보지 않은 사례를 만들어 쓰지 않습니다.
