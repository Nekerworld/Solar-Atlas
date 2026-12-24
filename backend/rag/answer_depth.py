"""질문이 천체 전반을 묻는 '개요' 질문인지 가린다.

개요 질문("포보스는 어떤 천체야?", "목성 소개해 줘")은 근거를 넓게 고르고 소제목과 사실 표로 답한다.
'왜/어떻게/얼마나/비교' 같은 좁은 질문은 지금처럼 필요한 범위만 답한다.
"""
import re

_OVERVIEW = re.compile(
    r"(어떤\s*(천체|행성|위성|별|곳|존재)|무슨\s*(천체|행성|위성|별)|뭐(야|예요|에요|지|니)|무엇(인가|이야|이에요|입니까)"
    r"|소개|알려\s*줘|알려\s*주|설명해\s*줘|설명해\s*주|대해\s*(알려|설명|말해)|정리해|특징|개요"
    r"|tell me about|what is|what's|overview)", re.I)
_FOCUSED = re.compile(r"(왜|어떻게|얼마|몇\s|언제|어디|비교|차이|보다\s|중\s*(가장|제일)|가장|제일|why|how|when|where|compare)", re.I)


def answer_depth(question):
    text = str(question or "")
    # 첨부 맥락(〔제목〕 …)은 판단에서 뺀다.
    text = text.rsplit("\n\n", 1)[-1] if text.startswith("〔") else text
    if _OVERVIEW.search(text) and not _FOCUSED.search(text):
        return "overview"
    return "focused"
