"""나무위키 덤프 마크다운(namu-astro.sqlite의 md)을 RAG용 문단으로 정리한다.

덤프 본문은 나무위키 HTML을 마크다운으로 옮긴 것이라 본문 사이에 다음이 섞여 있다.
- 머리말(front matter), 분류 목록, 편집 보호·권한 안내, 다른 뜻 안내
- 둘러보기 틀(펼치기·접기 표), 목차(<details>), 이미지, 광고 블록, 각주
이것들을 빼고 `## 1\\. 개요` 같은 제목 단위로 문단을 남긴다. 정보 표(인포박스)는 칸을 " | "로 이어 한 문단으로 둔다.
"""
import html
import re

HEADING = re.compile(r"^(#{1,6})\s+(?:[\d.]+\\?\.\s*)?(.+?)\s*$")
LINK = re.compile(r"!?\[((?:[^\[\]]|\[[^\]]*\])*)\]\((?:[^()\s]|\([^()]*\))*(?:\s+\"[^\"]*\")?\)")
FOOTNOTE_REF = re.compile(r"\[\^[^\]]+\]")
TAG = re.compile(r"<[^>]+>")
AD_MARKER = re.compile(r"^[A-Za-z0-9+/=]{6,12}$")
NOTICE = re.compile(
    r"편집 권한이 부족합니다|편집 보호된 문서입니다|ACL 탭|다른 뜻에 대한 내용은|문서를 참고하십시오|"
    r"문서를 참고하세요|에서 넘어옴|상위 문서:|하위 문서:|이 문서는 .{0,40}(?:토론|합의)|최근 수정 시각"
)
# 둘러보기 틀·목차·광고 표시
NAV_WORDS = ("펼치기", "접기", "둘러보기")
SKIP_SECTIONS = {"각주", "관련 문서", "외부 링크", "같이 보기", "둘러보기", "참고 문헌", "참고문헌", "출처"}


def _inline(text):
    text = LINK.sub(lambda m: "" if m.group(0).startswith("!") else m.group(1), text)
    text = FOOTNOTE_REF.sub("", text)
    text = TAG.sub(" ", text)
    text = html.unescape(text).replace("\\", "").replace("**", "")
    text = text.replace("​", "").replace("\xa0", " ")
    return re.sub(r"[ \t]+", " ", text).strip()


def _only_anchor_links(line):
    """광고·목차처럼 문서 안 앵커(#s-…) 링크만 있는 줄."""
    rest = re.sub(r"!?\[(?:[^\[\]]|\[[^\]]*\])*\]\(#[^)]*\)", "", line)
    return line.strip() and not rest.strip(" ·|-")


def _table_text(line):
    if any(word in line for word in NAV_WORDS) or line.count("<a ") > 12 or "<img" in line and line.count("<td") <= 2:
        return ""
    rows = []
    for row in re.findall(r"<tr>(.*?)</tr>", line, flags=re.S):
        cells = [_inline(cell) for cell in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, flags=re.S)]
        cells = [cell for cell in cells if cell]
        if cells:
            rows.append(" | ".join(cells))
    text = "\n".join(rows)
    return text if len(text) >= 20 else ""


def clean_markdown(md):
    """마크다운 → [{"section", "text", "kind"}] 문단 목록."""
    body = md
    if body.startswith("---"):
        end = body.find("\n---", 3)
        body = body[end + 4:] if end >= 0 else body
    # 맨 끝 각주 정의는 '---' 아래에 모인다
    tail = body.rfind("\n---\n")
    if tail >= 0 and "[^" in body[tail:]:
        body = body[:tail]
    lines = body.split("\n")
    paragraphs, section_stack, in_ad, skip, started = [], [], False, False, False
    section = "개요"
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        if AD_MARKER.match(line):
            in_ad = not in_ad
            continue
        if in_ad:
            continue
        heading = HEADING.match(line)
        if heading:
            level, title = len(heading.group(1)), _inline(heading.group(2))
            if level == 1:  # 문서 제목
                continue
            started = True
            depth = max(0, level - 2)
            section_stack = section_stack[:depth] + [title]
            skip = any(part in SKIP_SECTIONS for part in section_stack)
            section = " > ".join(section_stack)
            continue
        if skip:
            continue
        if line == "분류" or (line.startswith("-   [") and "%EB%B6%84%EB%A5%98_" in line):
            continue
        if line.startswith("<details") or line.startswith("<summary"):
            continue
        if line.startswith("<table") or line.startswith("<div"):
            text = _table_text(line)
            if text:
                paragraphs.append({"section": section, "text": text, "kind": "table"})
            continue
        if line.startswith("[^"):
            continue
        if _only_anchor_links(line) or NOTICE.search(line):
            continue
        text = _inline(line)
        text = re.sub(r"^[-*]\s+", "· ", text)
        if len(text) < 2 or not re.search(r"[가-힣A-Za-z0-9]", text):
            continue
        if not started and len(text) < 15:
            continue
        # 같은 절의 목록·짧은 줄은 앞 문단에 잇는다
        if (paragraphs and paragraphs[-1]["section"] == section and paragraphs[-1]["kind"] == "text"
                and (text.startswith("· ") or len(paragraphs[-1]["text"]) < 200)):
            paragraphs[-1]["text"] += "\n" + text
        else:
            paragraphs.append({"section": section, "text": text, "kind": "text"})
    return paragraphs
