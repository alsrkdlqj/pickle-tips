# 민가이버의 피클 실전 팁 노트

피클(AI 비서)을 실제로 써 보며 남긴 활용 팁을 **하루 한 편씩** 쌓는 공개 블로그입니다.
Jekyll 없이 순수 HTML + CSS로만 만들어, 빌드 오류 걱정 없이 바로 뜹니다.

- 블로그: https://alsrkdlqj.github.io/pickle-tips/
- GitHub Pages: `main` 브랜치 / 루트(`/`)

## 구조

```
index.html                 글 목록(첫 화면)
style.css                  공통 서식(라이트·다크 자동 대응, 모바일 대응)
posts/{날짜}-{슬러그}.html   글 한 편
assets/img/                글에 쓰는 이미지
published.json             발행 기록 + 다음에 올릴 팁 대기열(queue)
tools/add_post.py          새 글 한 편을 안전하게 추가하는 도우미
.nojekyll                  Jekyll 처리 생략 (정적 파일 그대로 서빙)
```

## 글 한 편 추가하는 방법

1. 본문 HTML 조각을 파일로 만든다 (예: `/tmp/body.html`).
   `<p>`, `<h2>`, `<ul>`, `<figure>` 같은 조각만 쓰면 됩니다.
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

이 스크립트가 하는 일:

- `posts/{오늘}-{슬러그}.html` 생성 (이전 글 링크 자동)
- `index.html`의 `<!-- POSTS:START -->` ~ `<!-- POSTS:END -->` 맨 위에 카드 삽입
- `published.json`의 `queue`에서 해당 팁을 빼고 `published` 맨 앞에 기록
- 같은 날짜에 이미 발행된 글이 있으면 아무것도 하지 않고 건너뜀

그다음 커밋·푸시하면 1~2분 뒤 Pages에 반영됩니다.

```bash
git add -A && git commit -m "글: <제목>" && git push
```

## 글을 쓸 때 지키는 것

> `published.json`도 블로그와 함께 **공개**됩니다. 개인적인 메모는 넣지 마세요.

- 이 저장소는 **공개**입니다. 실명·전화번호·이메일·주소·계좌/카드·가계부/자산·회사 내부 정보는 넣지 않습니다.
- 가족·지인은 "가족", "지인", "어르신"처럼 일반화하고, 필요하면 `OO`로 익명화합니다.
- 이미지는 넣기 전에 눈으로 확인합니다. 얼굴·이름·연락처·차량번호·좌석번호가 보이면 쓰지 않거나 가립니다.
- 제품 내부 구현(서버·DB·API 이름 등)은 일반 사용자 관점의 말로 바꿔 씁니다.
- 실제로 해 보지 않은 사례를 만들어 쓰지 않습니다.
