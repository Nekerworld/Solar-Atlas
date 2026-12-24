"""계산 스킬: 수치 계산은 모델이 하지 않고 항상 이 코드가 한다.

모델은 '무엇을 어떻게 계산할지'(식)만 적고, 값은 안전한 식 평가기로 구한다.
식에는 숫자, 사칙연산·거듭제곱, 아래 함수와 상수 이름만 쓸 수 있다(그 밖의 이름·속성·호출은 거절).
계산 결과는 근거 K1, K2…로 답변 단계에 넘어가고, 답변은 그 값만 인용할 수 있다.
"""
import ast
import math
import re

# 상수: 값, 단위, 설명. 출처는 IAU 2015 공칭값·NASA Planetary Fact Sheet.
CONSTANTS = {
    "c_km_s": (299792.458, "km/s", "빛의 속도"),
    "au_km": (149597870.7, "km", "1 천문단위"),
    "ly_km": (9460730472580.8, "km", "1 광년"),
    "pc_km": (30856775814913.67, "km", "1 파섹"),
    "G": (6.6743e-11, "m^3/(kg s^2)", "만유인력 상수"),
    "day_s": (86400.0, "s", "1일"),
    "year_days": (365.25, "일", "1 율리우스년"),
    "earth_g": (9.80665, "m/s^2", "지구 표준 중력가속도"),
    "sun_mass_kg": (1.98847e30, "kg", "태양 질량"),
    "sun_radius_km": (695700.0, "km", "태양 반지름"),
    "earth_mass_kg": (5.9722e24, "kg", "지구 질량"),
    "earth_radius_km": (6371.0, "km", "지구 평균 반지름"),
    "moon_distance_km": (384400.0, "km", "지구–달 평균 거리"),
}
# 행성: 표면 중력(m/s^2), 평균 반지름(km), 질량(kg), 궤도 긴반지름(AU), 공전 주기(일)
PLANETS = {
    "mercury": (3.7, 2439.7, 3.3011e23, 0.387098, 87.969), "venus": (8.87, 6051.8, 4.8675e24, 0.723332, 224.701),
    "earth": (9.80665, 6371.0, 5.9722e24, 1.0, 365.256), "moon": (1.62, 1737.4, 7.342e22, None, 27.3217),
    "mars": (3.71, 3389.5, 6.4171e23, 1.523679, 686.98), "jupiter": (24.79, 69911.0, 1.8982e27, 5.2044, 4332.59),
    "saturn": (10.44, 58232.0, 5.6834e26, 9.5826, 10759.22), "uranus": (8.87, 25362.0, 8.681e25, 19.2184, 30688.5),
    "neptune": (11.15, 24622.0, 1.02413e26, 30.11, 60182.0), "pluto": (0.62, 1188.3, 1.303e22, 39.482, 90560.0),
}
for _name, (_g, _r, _m, _a, _p) in PLANETS.items():
    CONSTANTS[f"{_name}_g"] = (_g, "m/s^2", f"{_name} 표면 중력")
    CONSTANTS[f"{_name}_radius_km"] = (_r, "km", f"{_name} 평균 반지름")
    CONSTANTS[f"{_name}_mass_kg"] = (_m, "kg", f"{_name} 질량")
    if _a is not None:
        CONSTANTS[f"{_name}_a_au"] = (_a, "AU", f"{_name} 궤도 긴반지름")
    CONSTANTS[f"{_name}_period_days"] = (_p, "일", f"{_name} 공전 주기")

FUNCTIONS = {"sqrt": math.sqrt, "cbrt": lambda x: math.copysign(abs(x) ** (1 / 3), x), "log": math.log,
             "log10": math.log10, "exp": math.exp, "sin": math.sin, "cos": math.cos, "tan": math.tan,
             "asin": math.asin, "acos": math.acos, "atan": math.atan, "atan2": math.atan2,
             "radians": math.radians, "degrees": math.degrees, "abs": abs, "min": min, "max": max}
NAMES = {"pi": math.pi, "e": math.e, **{key: value[0] for key, value in CONSTANTS.items()}}
OPS = {ast.Add: lambda a, b: a + b, ast.Sub: lambda a, b: a - b, ast.Mult: lambda a, b: a * b,
       ast.Div: lambda a, b: a / b, ast.Pow: lambda a, b: a ** b, ast.Mod: lambda a, b: a % b}


class CalcError(ValueError):
    pass


def evaluate(expression):
    """안전한 식 평가. 허용된 노드만 따라간다(이름 조회·속성·임의 호출 불가)."""
    if not isinstance(expression, str) or not expression.strip() or len(expression) > 300:
        raise CalcError("식이 비었거나 너무 깁니다.")
    tree = ast.parse(expression.replace("^", "**"), mode="eval")

    def walk(node):
        if isinstance(node, ast.Expression):
            return walk(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            return float(node.value)
        if isinstance(node, ast.Name) and node.id in NAMES:
            return NAMES[node.id]
        if isinstance(node, ast.BinOp) and type(node.op) in OPS:
            left, right = walk(node.left), walk(node.right)
            if isinstance(node.op, ast.Pow) and abs(right) > 100:
                raise CalcError("지수가 너무 큽니다.")
            return OPS[type(node.op)](left, right)
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd)):
            value = walk(node.operand)
            return -value if isinstance(node.op, ast.USub) else value
        if (isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in FUNCTIONS
                and not node.keywords and 1 <= len(node.args) <= 4):
            return float(FUNCTIONS[node.func.id](*(walk(arg) for arg in node.args)))
        raise CalcError("허용되지 않은 식입니다.")

    try:
        value = walk(tree)
    except (ZeroDivisionError, OverflowError, ValueError, TypeError) as error:
        raise CalcError(str(error)) from None
    if not math.isfinite(value):
        raise CalcError("결과가 유한한 수가 아닙니다.")
    return value


def fmt(value, digits=4):
    """사람이 읽는 형태(유효숫자 4자리). 큰 수는 만·억·조 단위를 함께 보인다."""
    if value == 0:
        return "0"
    rounded = float(f"{value:.{digits}g}")
    magnitude = abs(rounded)
    if magnitude >= 1e4 and magnitude < 1e20:
        for unit, size in (("경", 1e16), ("조", 1e12), ("억", 1e8), ("만", 1e4)):
            if magnitude >= size:
                return f"{rounded / size:.{digits}g}{unit}"
    if magnitude < 1e-3:
        return f"{rounded:.{digits - 1}e}"
    return f"{rounded:,.{max(0, digits - 1 - int(math.floor(math.log10(magnitude))))}f}".rstrip("0").rstrip(".")


CUE = re.compile(r"\d|몇|얼마|배|환산|계산|차이|비교|합계|평균|걸리|시간|거리|무게|몸무게|속도|나이|퍼센트|%|비율|광년|AU|km|kg")

PLAN_PROMPT = """You plan exact calculations for an astronomy answer. You NEVER compute values
yourself: write expressions and code evaluates them. Return
{"calculations":[{"label":"짧은 한국어 이름","expression":"...","unit":"결과 단위","inputs":["C1"]}]}.
Expressions may use numbers, + - * / ** %, parentheses, functions
sqrt cbrt log log10 exp sin cos tan asin acos atan atan2 radians degrees abs min max,
and only the constant names listed in constants. Take input numbers from the evidence
quotes (list their evidence ids in inputs) or from constants. Include every derived number
the answer would need: unit conversions, ratios, light travel time, weight on another body,
differences, sums, ages, percentages. Use [] when the answer needs no derived number.
At most 6 calculations. Output only the JSON object."""


def plan_and_run(model, question, evidence):
    """식 계획(모델) → 실행(코드). 실패한 식은 버린다. 결과는 근거 목록 형식."""
    result = model.json(PLAN_PROMPT, {
        "question": question,
        "evidence": [{"evidence_id": item["evidence_id"], "quote": item["quote"]} for item in evidence],
        "constants": {key: f"{value} {unit} ({label})" for key, (value, unit, label) in CONSTANTS.items()}})
    rows = result.get("calculations") if isinstance(result, dict) else None
    done = []
    for row in rows[:6] if isinstance(rows, list) else []:
        if not isinstance(row, dict):
            continue
        label, expression, unit = str(row.get("label", ""))[:60], row.get("expression"), str(row.get("unit", ""))[:30]
        try:
            value = evaluate(expression)
        except (CalcError, SyntaxError):
            continue
        inputs = [value for value in row.get("inputs", []) if isinstance(value, str)][:6] if isinstance(row.get("inputs"), list) else []
        done.append({"label": label, "expression": expression, "unit": unit, "value": value,
                     "text": f"{label} = {fmt(value)} {unit}".strip(), "inputs": inputs})
    return done
