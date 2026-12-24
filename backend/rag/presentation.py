"""User-facing completion text, independent of retained grounding diagnostics."""


_COVERAGE_TEXT = {
    "en": ("I could confirm this much. I don’t have enough evidence for the rest.", "I couldn’t find enough evidence to answer this accurately."),
    "ja": ("ここまでは確認できました。残りについては根拠が十分ではありません。", "正確に答えるための根拠が十分に見つかりませんでした。"),
    "fr": ("J’ai pu confirmer ces éléments. Les sources ne suffisent pas pour le reste.", "Je n’ai pas trouvé assez d’éléments pour répondre avec précision."),
    "de": ("Diese Angaben konnte ich bestätigen. Für den Rest fehlen ausreichende Belege.", "Für eine genaue Antwort habe ich nicht genügend Belege gefunden."),
    "es": ("He podido confirmar estos datos. Para el resto faltan pruebas suficientes.", "No encontré suficiente evidencia para responder con precisión."),
}


import re
from decimal import Decimal

_BIG_UNITS = re.compile(r"(\d+(?:\.\d+)?)\s*(billion|million)\s*(kilometers|kilometres|km)", re.I)


def korean_units(text):
    """근거 원문의 영어 큰 수 단위를 한국어 표기로 바꾼다(25.9 billion kilometers -> 259억 km)."""
    def swap(match):
        scale = 10 ** 9 if match.group(2).lower() == "billion" else 10 ** 6
        total = Decimal(match.group(1)) * scale
        eok, man = divmod(total, 10 ** 8)
        if eok and man % 10 ** 4 == 0 and man:
            return f"{int(eok)}억 {int(man / 10 ** 4)}만 km"
        if eok:
            return f"{format((total / 10 ** 8).normalize(), 'f')}억 km"
        return f"{format((total / 10 ** 4).normalize(), 'f')}만 km"
    return _BIG_UNITS.sub(swap, text)


def present_result(result, collection, language="ko"):
    result = dict(result)
    if language == "ko":
        result["statements"] = [{**row, "text": korean_units(row["text"])} for row in result.get("statements", [])]
    result["diagnostics"] = {"missing_information": result.get("missing_information", []),
                             "warnings": result.get("warnings", [])}
    result["warnings"] = []
    if result.get("needs_clarification"):
        result["display_answer"] = result["answer"]
        return result
    lines = [row["text"] for row in result.get("statements", [])]
    # 섹션 없는 짧은 답은 문장마다 줄을 바꾸지 않고 한 문단으로 잇는다.
    if lines and not any(row.get("section") for row in result.get("statements", [])):
        lines = [" ".join(lines)]
    # 근거 판정이 부분이어도 빠진 정보가 따로 적히지 않았으면 완결된 답으로 본다(불필요한 꼬리 문구 방지).
    # 근거로 답한 문장이 하나라도 있으면 그대로 보여 준다("여기까지는 확인했어요" 같은 꼬리 문구는 붙이지 않는다).
    if result["coverage"] == "sufficient" or lines:
        result["display_answer"] = "\n\n".join(lines) or result["answer"]
        return result
    attempts = collection.get("attempts", [])
    documents = [doc for attempt in attempts for doc in attempt.get("documents", [])]
    failed = any(attempt.get("errors") or attempt.get("status") in {"failed", "busy"} for attempt in attempts)
    if language in _COVERAGE_TEXT:
        ending = _COVERAGE_TEXT[language][0 if lines else 1]
    elif documents:
        ending = "관련 문서도 살펴봤지만, 질문에 정확히 답할 만큼의 내용은 확인하지 못했어요."
    elif failed:
        ending = "추가 정보를 가져오는 중 문제가 생겼어요. 지금은 정확한 답을 알려드리기 어려워요."
    elif attempts:
        ending = "추가로 찾아봤지만, 질문에 맞는 정보를 확인하지 못했어요."
    else:
        ending = "지금은 이 질문에 정확히 답할 만큼 정보를 확인하지 못했어요."
    result["display_answer"] = "\n\n".join([*lines, ending])
    return result
