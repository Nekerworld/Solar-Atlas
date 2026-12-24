"""Import the bundled sky gazetteers into the versioned surface-place seed."""

import argparse
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BODY_LABELS = {
    "Earth": "지구", "Moon": "달", "Mars": "화성", "Mercury": "수성", "Venus": "금성",
    "Phobos": "포보스", "Deimos": "데이모스", "Io": "이오", "Europa": "유로파",
    "Ganymede": "가니메데", "Callisto": "칼리스토", "Janus": "야누스", "Tethys": "테티스",
    "Dione": "디오네", "Rhea": "레아", "Titan": "타이탄", "Hyperion": "히페리온",
    "Iapetus": "이아페투스", "Titania": "티타니아", "Oberon": "오베론", "Triton": "트리톤",
    "Proteus": "프로테우스", "Pluto": "명왕성", "Charon": "카론",
}

# Singular and plural Latin descriptors can appear on either side of the proper name.
DESCRIPTORS = {
    "arcus": "호상 지형", "catena catenae": "연쇄 충돌구", "cavus cavi": "함몰지",
    "chasma chasmata": "협곡", "chaos": "혼돈 지형", "collis colles": "구릉",
    "corona coronae": "코로나", "dorsum dorsa": "능선", "facula faculae": "밝은 반점",
    "farrum farra": "원반형 돔", "flexus flexūs": "굽이", "fluctus fluctūs": "유동 지형",
    "flumen flumina": "하천", "fossa fossae": "지구대", "fretum freta": "해협",
    "insula insulae": "섬", "labes labēs": "산사태 지형", "labyrinthus labyrinthi": "미로 지형",
    "lacuna lacunae": "마른 호수", "lacus lacūs": "호수", "linea lineae": "선상 지형",
    "lingula lingulae": "혀 모양 지형", "macula maculae": "어두운 반점",
    "mare maria": "바다", "mensa mensae": "탁상지", "mons": "산", "montes": "산맥",
    "oceanus": "대양", "palus paludes": "늪", "patera paterae": "파테라",
    "planitia planitiae": "평원", "planum plana": "고원", "promontorium promontoria": "곶",
    "regio regiones": "지역", "rima rimae": "골짜기", "rupes rupēs": "절벽",
    "scopulus scopuli": "급경사면", "serpens serpentes": "굽이 능선", "sinus sinūs": "만",
    "sulcus sulci": "고랑", "terra terrae": "대지", "tessera tesserae": "테세라",
    "tholus tholi": "돔", "unda undae": "사구", "vallis valles": "협곡",
    "vastitas vastitates": "광야", "virga virgae": "띠 지형",
}
TYPE_LABELS = {word.casefold(): label for words, label in DESCRIPTORS.items() for word in words.split()}
EXTRA_TYPES = {"ringed feature": "고리 지형", "eruptive center": "분화 중심", "plume": "분출 기둥"}

# Established readings and names inherited from literature, myth, and terrestrial geography.
READINGS = dict(line.split("|") for line in """
Valhalla|발할라
Asgard|아스가르드
Adlinda|아들린다
Utgard|우트가르드
Heimdall|헤임달
Lofn|로픈
Balgatan|발가탄
Falga|팔가
Annwn|아눈
Powys|포이스
Conamara|코나마라
Marius|마리우스
Galileo|갈릴레오
Melotte|멜로트
Nicholson|니컬슨
Uruk|우루크
Colchis|콜키스
Media|메디아
Bosphorus|보스포루스
Tarsus|타르수스
Loki|로키
Pele|펠레
Prometheus|프로메테우스
Amaterasu|아마테라스
Tvashtar|트바슈타르
Voltaire|볼테르
Swift|스위프트
Laputa|라퓨타
Stickney|스틱니
Kepler|케플러
Gulliver|걸리버
Pharos|파로스
Kraken|크라켄
Abatos|아바토스
Cipango|치팡고
Akupara|아쿠파라
Tombaugh|톰보
Sputnik|스푸트니크
Belton|벨턴
Vega|베가
Cthulhu|크툴루
Lowell|로웰
Hall|홀
Andromache|안드로마케
Aitken|에이킨
Herschel|허셜
Shakespeare|셰익스피어
Rimae|골짜기
Chryse|크리세
Marineris|마리네리스
Syrtis Major|대시르티스
Neverland|네버랜드
Caleuche|칼레우체
Mandjet|만제트
Argo|아르고
Eurotas|에우로타스
Palatine|팔라티노
Padua|파도바
Janiculum|야니쿨룸
Lassell|라셀
Bond|본드
Bahloo|발루
Helios|헬리오스
Jarilo|야릴로
Saragossa|사라고사
Roncevaux|롱스보
Toledo|톨레도
Abisme|아비슴
Castor|카스토르
Idas|이다스
Lynceus|린케우스
Phoibe|포이베
Avaiki|아바이키
Galunlati|갈룬라티
Mamaldi|마말디
Yamsi|얌시
Ithaca|이타카
Odysseus|오디세우스
Telemus|텔레모스
Melanthius|멜란티오스
Xanadu|제너두
Caladan|칼라단
Paititi|파이티티
Poritrin|포리트린
Ligeia|리게이아
Shangri-La|샹그릴라
Punga|풍가
Ontario|온타리오
Jingpo|징포
Moray|머리
Hammar|함마르
Mackay|매카이
Qinghai|칭하이
Toba|토바
Towada|도와다
Suwa|스와
Gatun|가툰
Taupo|타우포
Balaton|벌러톤
Winnipeg|위니펙
Brienz|브리엔츠
Baffin|배핀
Ladoga|라도가
Puget|퓨젓
Maracaibo|마라카이보
Neagh|네이
Van|반
Urmia|우르미아
Ohrid|오흐리드
Mývatn|미바튼
Vänern|베네른
Mommur|모뮈르
Hamlet|햄릿
Macbeth|맥베스
Romeo|로미오
Juliet|줄리엣
Othello|오셀로
Lear|리어
Gertrude|거트루드
Messina|메시나
Belmont|벨몬트
Rousillon|루시용
Ursula|어슐러
Phoebe|포이베
""".strip().splitlines())

LANDMARK_NAMES = {
    ("Callisto", "Valhalla"): "발할라 분지",
    ("Callisto", "Asgard"): "아스가르드 분지",
    ("Mars", "Chryse Planitia"): "크리세 평원",
    ("Mars", "Argyre Planitia"): "아르기레 분지",
    ("Pluto", "Sputnik Planitia"): "스푸트니크 평원",
}

MOON_MEANINGS = dict(line.split("|") for line in """
Spumans|거품
Anguis|뱀
Successus|성공
Solitudinis|고독
Bonitatis|선의
Lunicus|달
Honoris|명예
Doloris|슬픔
Felicitatis|행복
Gaudii|기쁨
Aestatis|여름
Tenebrarum|어둠
Lenitatis|온화함
Spei|희망
Odii|증오
Fidei|신의
Perseverantiae|인내
Viscositatis|끈기
Luxuriae|사치
Oblivionis|망각
Hiemalis|겨울
""".strip().splitlines())

INITIAL = dict(zip("g kk n d tt r m b pp s ss zero j jj ch k t p h".split(), range(19)))
VOWEL = dict(zip("a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i".split(), range(21)))
FINAL = {"k": 1, "n": 4, "t": 7, "l": 8, "m": 16, "p": 17, "ng": 21}
CONSONANTS = {
    "b": "b", "c": "k", "d": "d", "f": "p", "g": "g", "h": "h", "j": "j",
    "k": "k", "l": "r", "m": "m", "n": "n", "p": "p", "q": "k", "r": "r",
    "s": "s", "t": "t", "v": "b", "z": "j", "ch": "ch", "sh": "s",
    "th": "t", "ph": "p", "kh": "h", "ts": "ch", "ng": "n",
}
VOWELS = {
    "a": "a", "e": "e", "i": "i", "o": "o", "u": "u",
    "ya": "ya", "ye": "ye", "yo": "yo", "yu": "yu",
    "wa": "wa", "we": "we", "wi": "wi", "wo": "wo",
    "ai": "ai", "au": "au", "ae": "ae", "ei": "ei", "eu": "eu", "ou": "u", "oo": "u", "ee": "i",
}
TOKEN = re.compile(r"ch|sh|th|ph|kh|ts|ng|ya|ye|yo|yu|wa|we|wi|wo|ai|au|ae|ei|eu|ou|oo|ee|[a-z]")
CODAS = {"n": "n", "m": "m", "l": "l", "ng": "ng"}
LETTERS = dict(zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ",
                   "에이 비 시 디 이 에프 지 에이치 아이 제이 케이 엘 엠 엔 오 피 큐 알 에스 티 유 브이 더블유 엑스 와이 제트".split()))


def syllable(onset="zero", vowel="eu", coda=""):
    return chr(0xAC00 + (INITIAL[onset] * 21 + VOWEL[vowel]) * 28 + FINAL.get(coda, 0))


def transliterate_word(word):
    if word in READINGS:
        return READINGS[word]
    if word.isupper() and len(word) <= 4 and word.isascii():
        return "".join(LETTERS.get(letter, letter) for letter in word)
    # Unknown names use a spelling-based approximation; curated readings above override it.
    ascii_word = unicodedata.normalize("NFKD", word.translate(str.maketrans(
        {"Ł": "L", "ł": "l", "Ø": "O", "ø": "o", "Đ": "D", "đ": "d", "ß": "ss",
         "Æ": "Ae", "æ": "ae", "Œ": "Oe", "œ": "oe", "Ð": "D", "ð": "d",
         "Þ": "Th", "þ": "th", "ı": "i", "Ħ": "H", "ħ": "h"}))).encode("ascii", "ignore").decode()
    ascii_word = re.sub(r"c(?=[ei])", "s", ascii_word.lower())
    ascii_word = re.sub(r"y(?![aeou])", "i", ascii_word.replace("qu", "kw").replace("x", "ks"))
    tokens = TOKEN.findall(re.sub(r"([bcdfghjklmnpqrstvz])\1+", r"\1", ascii_word))
    result = []
    onset = "zero"
    for index, token in enumerate(tokens):
        following = tokens[index + 1] if index + 1 < len(tokens) else ""
        if token in VOWELS:
            vowel = VOWELS[token]
            coda = CODAS.get(following, "")
            after = tokens[index + 2] if index + 2 < len(tokens) else ""
            if after in VOWELS:
                coda = ""
            if len(vowel) == 2 and vowel not in VOWEL:
                result.extend([syllable(onset, vowel[0]), syllable("zero", vowel[1], coda)])
            else:
                result.append(syllable(onset, vowel, coda))
            onset = "zero"
        elif token in CONSONANTS:
            previous = tokens[index - 1] if index else ""
            if token in CODAS and previous in VOWELS and following not in VOWELS:
                continue
            onset = CONSONANTS[token]
            if following not in VOWELS:
                if token == following:
                    onset = "zero"
                    continue
                result.append(syllable(onset, "i" if token == "sh" else "eu"))
                onset = "zero"
    return "".join(result) or word


def transliterate(text):
    if text in READINGS:
        return READINGS[text]
    return re.sub(r"[^\W\d_]+", lambda match: transliterate_word(match[0]), text, flags=re.UNICODE)


def display_name(body, name, kind):
    if (body, name) in LANDMARK_NAMES:
        return LANDMARK_NAMES[body, name]
    if name in ("North Pole", "South Pole"):
        return "북극" if name.startswith("North") else "남극"
    if body == "Moon" and kind == "crater":
        satellite = re.fullmatch(r"(.+) ([A-Z])", name)
        if satellite:
            return f"{transliterate(satellite[1])} {satellite[2]}"
    words = name.split()
    descriptor = next((words[i] for i in (0, -1) if words[i].casefold() in TYPE_LABELS), "")
    if descriptor:
        first = words[0] == descriptor
        proper = " ".join(words[1:] if first else words[:-1])
        if proper:
            label = TYPE_LABELS[descriptor.casefold()]
            if body == "Moon" and proper in MOON_MEANINGS:
                return f"{MOON_MEANINGS[proper]}의 {label}"
            return f"{transliterate(proper)}{'' if label == '산' else ' '}{label}"
    translated = transliterate(name)
    if kind == "crater" and body != "Moon":
        return f"{translated} 충돌구"
    if kind in EXTRA_TYPES:
        return f"{translated} {EXTRA_TYPES[kind]}"
    return translated


def import_places(sky_root, existing):
    rows = {(body, place["name"]): place for body, place in existing}
    for path in sorted(sky_root.rglob("places.json")):
        body = path.parent.name.capitalize()
        if body not in BODY_LABELS:
            raise ValueError(f"Missing Korean body name for {path}")
        for place in json.loads(path.read_text(encoding="utf-8"))["places"]:
            name = place.get("en", place["n"])
            current = rows.get((body, name))
            if current:
                continue
            rows[body, name] = {
                "id": f"surface-place:{body}:{name}", "kind": "surface-place", "body": body,
                "parentDisplayName": BODY_LABELS[body], "name": name,
                "displayName": place["n"] if place.get("en") or body == "Earth" else display_name(body, name, place.get("k")),
                "aliases": [], "latitude": place["lat"], "longitude": place["lng"], "tier": place["t"],
            }
    return [(body, place) for (body, _), place in rows.items()]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT, help="Solar Atlas checkout to read")
    parser.add_argument("--output", type=Path, help="Write to a separate file for review")
    args = parser.parse_args()
    seed = args.root / "catalog/sqlite/surface.json"
    existing = json.loads(seed.read_text(encoding="utf-8"))
    rows = import_places(args.root / "frontend/public/sky/data", existing)
    output = args.output or seed
    lines = (json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows)
    output.write_text("[\n" + ",\n".join(lines) + "\n]\n", encoding="utf-8", newline="\n")
    print(f"{len(rows)} surface places across {len({body for body, _ in rows})} bodies")


if __name__ == "__main__":
    main()
