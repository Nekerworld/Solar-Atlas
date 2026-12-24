"""크로니클 가상 언어 교신음 만들기.

실제 녹음이 없는 챕터와 발사 카운트다운에 쓰는, 어느 나라 말도 아닌 교신을 합성한다.
설계와 정해진 것: docs/devlog/2026-12-23-chronicle-invented-radio-plan.md

준비(저장소 밖 가상환경): pip install piper-tts scipy pyworld, 그리고 ffmpeg
목소리 파일(.onnx, .onnx.json): en_US-libritts_r-medium, ru_RU-denis-medium
실행: python scripts/chronicle/make_invented_radio.py --voices 목소리폴더 --out 결과폴더 [--only 60-west-crew …] [--skip-words 낱말발음.json]
--skip-words에는 {"언어": ["발음 기호", …]} 꼴로 피할 실제 낱말을 넣는다(없어도 된다).
Piper의 잡음은 씨앗을 정할 수 없어, 다시 만들면 말의 내용은 같아도 소리는 조금 달라진다.
"""
import argparse
import json
import os
import random
import subprocess

import numpy as np
import pyworld as pw
from scipy.signal import butter, istft, resample_poly, sosfilt, stft

SR = 22050
EN, RU = "en_US-libritts_r-medium", "ru_RU-denis-medium"

# ── 가상 언어 ──────────────────────────────────────────────
# on 첫소리, nu 힘준 모음, un 힘없는 모음, co 받침, fn 짧은 이음말(모두 espeak 발음 기호)
FAMILY = {
    "west": dict(on="t k d v m n l s ɹ b f ʃ tɹ kl st v ð ɡ".split(), nu="ɛ ɪ ɔː æ ʌ iː eɪ oʊ ɑː".split(), un="ə ɪ ɐ".split(),
                 co=["n", "l", "t", "k", "m", "s", "ɹ", "", "", "v", "nt"], fn="nə vɪ lɐ tə ɐm ɪs də".split(), size=(2, 5, 2)),
    "sov": dict(on="t k d v m n l s r b ʒ ʃ zdr st p ɡ x tʲ nʲ vʲ".split(), nu="a o ɛ i u ɨ".split(), un="ɐ ʌ ɪ".split(),
                co=["m", "n", "j", "t", "l", "r", "", "", "k", "s"], fn="nɐ v jɪ tɐ pɐ i".split(), size=(2, 5, 2)),
    # 받침이 적고 음절 길이가 고른 말씨. 특정 언어를 흉내 내지 않는다
    "asia": dict(on="k t s m n h tʃ dʒ j w b ɡ ʃ l".split(), nu="ɑː iː uː oʊ ɛ eɪ aɪ ʌ".split(), un="ə ɪ ɑː oʊ".split(),
                 co=["n", "ŋ", "", "", "", "", "k"], fn="nə kɑː dɛ moʊ".split(), size=(2, 5, 4)),
}


def bare(word):
    return word.replace("ˈ", "").replace("ː", "")


def lexicon(family, rng, skip, count=46):
    F, words = FAMILY[family], []
    while len(words) < count:
        k = rng.choices([1, 2, 3], F["size"])[0]
        stress = rng.randrange(k) if k < 3 else rng.choice([0, 1])
        word = ""
        for i in range(k):
            word += rng.choice(F["on"]) + ("ˈ" + rng.choice(F["nu"]) if i == stress else rng.choice(F["un"]))
            if i == k - 1 or rng.random() < 0.25:
                word += rng.choice(F["co"])
        if word not in words and len(bare(word)) > 2 and bare(word) not in skip:
            words.append(word)
    return words


class Talk:
    """자주 쓰는 말이 되풀이되게 낱말마다 쓰임을 달리하고, 부르는 말·끝맺는 말·숫자를 정해 둔다."""

    def __init__(self, family, seed, skip):
        self.r = random.Random(seed)
        self.fn = FAMILY[family]["fn"]
        # 낱말은 말씨마다 한 벌만 둔다: 파일이 달라도 같은 말처럼 들린다
        lex = lexicon(family, random.Random(f"{family}-words"), skip)
        self.words, self.weight = lex, [1 / (i + 1.5) ** 0.8 for i in range(len(lex))]
        short = [w for w in lex if len(w) < 7]
        self.over, self.ack, self.numbers = lex[8], lex[9], (short + lex)[:10]
        self.call = self.r.sample(lex[10:], 3)

    def phrase(self, n):
        out = []
        for i in range(n):
            if i and self.r.random() < 0.35:
                out.append(self.r.choice(self.fn))
            out.append(self.r.choices(self.words, self.weight)[0])
        return " ".join(out)

    def digits(self, n):
        return " ".join(self.r.choice(self.numbers) for _ in range(n))


# ── 발음 뭉개기 ────────────────────────────────────────────
SOFT = {"t": "ɾ", "k": "ɡ", "p": "b", "s": "z", "ʃ": "ʒ", "f": "v", "d": "ð", "b": "v", "x": "ɣ"}
VOWEL = set("aeiouɛɪɔæʌɑəɐɨʊ")


def soften(text, k, seed):
    """자음을 무르게, 받침을 떨구고, 낱말을 이어 붙인다. k 0(또렷)~1"""
    r, out = random.Random(seed), []
    for word in text.split(" "):
        kept = []
        for i, ch in enumerate(word):
            before, after = word[i - 1] if i else "", word[i + 1] if i + 1 < len(word) else ""
            inner = (before in VOWEL or before in "ːˈ") and (after in VOWEL or after == "ˈ")
            if ch in SOFT and (inner and r.random() < k or r.random() < k * 0.3):
                ch = SOFT[ch]
            elif ch not in VOWEL and ch.isalpha() and ch not in "ːɹr" and i >= len(word) - 1 and r.random() < k * 0.55:
                continue
            elif ch == "ˈ" and r.random() < k * 0.3 or ch == "ː" and r.random() < k * 0.7:
                continue
            kept.append(ch)
        out.append("".join(kept))
    text = out[0]
    for word in out[1:]:
        text += ("" if text[-1:] not in ",.?" and r.random() < k * 0.6 else " ") + word
    return text


def smear(a, k):
    """소리 크기를 시간 방향으로 번지게 해 자음의 날을 없앤다"""
    f, _, Z = stft(a, SR, nperseg=512, noverlap=384)
    mag, n = np.abs(Z), 1 + 2 * round(2 + 5 * k)
    w = np.hanning(n + 2)[1:-1]
    blur = np.apply_along_axis(lambda x: np.convolve(x, w / w.sum(), "same"), 1, mag)
    g = (1 - 0.85 * k) * mag + 0.85 * k * blur
    g *= np.interp(f, [0, 1200, 2600, 5000, 11025], [1, 1, 1 - 0.35 * k, 1 - 0.6 * k, 1 - 0.8 * k])[:, None]
    return istft(g * np.exp(1j * np.angle(Z)), SR, nperseg=512, noverlap=384)[1][:len(a)]


# ── 합성과 말투 ────────────────────────────────────────────
class Voices:
    def __init__(self, folder):
        self.folder, self.loaded = folder, {}

    def say(self, text, name, speaker, speed, pitch=1.0):
        from piper_tts import PiperVoice
        from piper_tts.config import SynthesisConfig
        v = self.loaded.get(name) or self.loaded.setdefault(name, PiperVoice.load(os.path.join(self.folder, name + ".onnx")))
        ids = v.phonemes_to_ids([c for c in text if c in v.config.phoneme_id_map])
        a = v.phoneme_ids_to_audio(ids, SynthesisConfig(speaker_id=speaker, length_scale=speed * pitch, noise_scale=0.55, noise_w_scale=0.75))
        a = np.asarray(a[0] if isinstance(a, tuple) else a, dtype=np.float64).ravel()
        if pitch != 1:
            a = resample_poly(a, 1000, int(1000 * pitch))
        i = np.where(np.abs(a) > 0.02 * np.abs(a).max())[0]
        return level(a[max(0, i[0] - 400):i[-1] + 900])


def level(a):
    return a / np.sqrt(np.mean(a[np.abs(a) > 0.03 * np.abs(a).max()] ** 2)) * 0.12


def act(a, seed, median, spread, effort):
    """높낮이를 살린 침착한 교신 말투. median 중심 높이(Hz), spread 흩어짐(반음), effort 목소리에 주는 힘 0~1"""
    r = np.random.default_rng(seed)
    x = a.astype(np.float64)
    f, t = pw.harvest(x, SR, 60, 400)
    f = pw.stonemask(x, f, t, SR)
    sp, ap = pw.cheaptrick(x, f, t, SR), pw.d4c(x, f, t, SR)
    n, voiced = len(f), f > 0
    st = np.zeros(n)
    st[voiced] = 12 * np.log2(f[voiced] / np.median(f[voiced]))
    e = np.sqrt(np.convolve(np.interp(t, np.arange(len(x)) / SR, x ** 2), np.ones(9) / 9, "same"))
    lv = 20 * np.log10(e / e.max() + 1e-4)
    # 쉼으로 구절을 나눠, 구절마다 조금 높게 시작해 내려오게 한다
    quiet = np.convolve(lv < -34, np.ones(22), "same") > 20
    edges = np.flatnonzero(np.diff(np.r_[1, quiet.astype(int), 1]))
    add, tempo = np.zeros(n), np.ones(n)
    for s, g in zip(edges[::2], edges[1::2]):
        if g - s < 8:
            continue
        u = np.linspace(0, 1, g - s)
        add[s:g] += r.uniform(-1.1, 1.2) + (2.6 - 4.8 * u ** 0.8) * r.uniform(0.6, 1.25)
        tempo[s:g] = r.uniform(0.88, 1.1)
    hann = lambda m: np.hanning(m) / np.hanning(m).sum()
    peak = np.convolve(np.clip((lv + 13) / 10, 0, 1.2), hann(23), "same")
    add = np.convolve(np.pad(add + peak * 2.4 * effort, 8, "edge"), hann(17), "same")[8:-8]
    w = st * 1.25 + add
    w -= np.median(w[voiced])
    w *= spread / max(0.5, w[voiced].std())
    grid = np.arange(0, n * 0.005 + 0.2, 0.03)
    w += 0.10 * np.interp(np.arange(n) * 0.005, grid, r.normal(size=len(grid)))
    pitch = np.where(voiced, np.clip(median * 2 ** (np.clip(w, -9, 12) / 12), 70, 390), 0)
    fr = np.linspace(0, SR / 2, sp.shape[1])
    tilt = np.interp(fr, [0, 250, 900, 1800, 3200, 5000, 11025], [-3, -2, 1.5, 6, 7, 4, 0]) * effort
    sp = np.array([np.interp(fr / (1 + 0.045 * effort), fr, row) for row in sp]) * 10 ** (tilt * (0.7 + 0.5 * peak[:, None]) / 10)
    pos = np.cumsum(tempo)
    i = np.clip(np.round(np.interp(np.arange(int(pos[-1])), pos, np.arange(n))).astype(int), 0, n - 1)
    y = pw.synthesize(pitch[i].copy(), sp[i].copy(order="C"), np.clip(ap[i], 0, 1).copy(order="C"), SR)
    y *= np.interp(np.arange(len(y)) / (SR * 0.005), np.arange(len(i)), np.clip(0.72 + 0.5 * peak[i], 0.6, 1.35))
    return level(y)


# ── 무전 음색 ──────────────────────────────────────────────
ERA = {
    "60": dict(lo=320, hi=2600, drive=5, noise=0.0034, fade=0.35, rate=6000),
    "90": dict(lo=300, hi=3300, drive=2.5, noise=0.0018, fade=0.12, rate=8000),
    "20": dict(lo=200, hi=5000, drive=1.4, noise=0.0009, fade=0.03, rate=12000),
}
LEAD = 0.35  # 첫 말이 나오기 전 잡음만 들리는 시간


def band(y, lo, hi, order=4):
    return sosfilt(butter(order, [lo, min(hi, SR * 0.49)], "band", fs=SR, output="sos"), y)


def radio(turns, era, seed, keys=None):
    """turns: [(소리, 시작 초)]. 한 줄로 잇고 무전 음색을 입힌다. 잡음은 끝까지 끊지 않는다. keys: 송신 단추 소리를 낼 (시작, 끝) 초"""
    E, r = ERA[era], np.random.default_rng(seed)
    turns = [(a, int((LEAD + s) * SR)) for a, s in turns]
    n = max(p + len(a) for a, p in turns) + int(0.45 * SR)
    x, carrier = np.zeros(n), np.zeros(n)
    for a, p in turns:
        x[p:p + len(a)] += a
        carrier[max(0, p - int(0.12 * SR)):p + len(a) + int(0.14 * SR)] = 1
    x = np.tanh(band(x, E["lo"], E["hi"]) * E["drive"] * 1.6) / np.tanh(E["drive"] * 0.5) * 0.16
    m = max(4, int(n / SR * 2.2))
    x *= np.interp(np.arange(n), np.linspace(0, n, m), 1 - E["fade"] * r.random(m))
    w = band(r.normal(size=n), E["lo"] * 0.8, E["hi"] * 1.15, 2)
    y = x + w / w.std() * E["noise"] * (1 + 0.9 * np.convolve(carrier, np.ones(400) / 400, "same") * (era != "20"))
    spans = [(int((LEAD + s) * SR), int((LEAD + g) * SR)) for s, g in keys] if keys else [(p, p + len(a)) for a, p in turns]
    for s, g in spans:
        for q, gain in ((s - int(0.12 * SR), 0.035), (g + int(0.12 * SR), 0.05)):
            k = int(0.028 * SR)
            q = max(0, min(n - k, q))
            y[q:q + k] += band(r.normal(size=k), 500, E["hi"], 2) * gain * np.exp(-np.arange(k) / (k * 0.25))
    if era != "20":
        y = np.round(y * 900) / 900
    y = resample_poly(resample_poly(y, E["rate"], SR), SR, E["rate"])[:n]
    f = int(0.12 * SR)
    y[:f] *= np.linspace(0, 1, f)
    y[-f:] *= np.linspace(1, 0, f)
    return y / np.abs(y).max() * 0.8


# ── 화자와 묶음 ────────────────────────────────────────────
# (목소리, 화자, 빠르기, 높이 배율, 중심 Hz, 흩어짐 반음, 힘): 2026-12-23에 정한 "더 침착" 설정
W1, W2 = (EN, 868, 0.86, 1, 110, 2.9, 0.22), (EN, 518, 0.93, 1, 122, 3.1, 0.25)
R1, R2, R3 = (EN, 700, 0.84, 1, 107, 2.9, 0.15), (EN, 434, 0.85, 1, 186, 2.9, 0.12), (EN, 350, 0.82, 1, 116, 2.9, 0.15)
S1, S2 = (RU, None, 0.9, 0.94, 142, 3.1, 0.22), (RU, None, 0.98, 1.07, 154, 3.2, 0.25)
# 묶음 이름 = 시대-말씨-장면. crew 관제와 승무원, room 관제실 안 대화
SETS = {
    "60-west-crew": (5, W1, W2), "60-west-room": (3, W1, R1, W2), "60-sov-crew": (4, S1, S2), "60-sov-room": (4, S1, S2),
    "90-west-crew": (3, R1, W2), "90-west-room": (4, R1, R2, W1), "90-sov-crew": (4, S1, S2), "90-sov-room": (2, S1, S2), "90-asia-room": (3, R3, R1, W2),
    "20-west-crew": (4, R3, W2), "20-west-room": (7, R1, R2, R3), "20-sov-room": (2, S1, S2), "20-asia-crew": (3, R3, W2), "20-asia-room": (6, R3, R2, R1),
}
COUNT_CAST = {"west": {"60": W1, "90": R1, "20": R3}, "sov": {"60": S1, "90": S1, "20": S1}, "asia": {"60": R3, "90": R3, "20": R1}}


def script(kind, cast, T):
    """[(화자, 말, 앞 쉼 초)]. 4~9초가 되게 짧은 짜임 몇 가지에서 고른다"""
    G, C, X = cast[0], cast[1], cast[-1]
    if kind == "crew":
        return T.r.choice([
            lambda: [(G, f"{T.call[0]}, {T.call[1]}. {T.phrase(3)}. {T.over}.", 0), (C, f"{T.ack}, {T.call[1]}. {T.phrase(2)}.", 0.5)],
            lambda: [(C, f"{T.call[1]}, {T.call[0]}. {T.phrase(3)}, {T.phrase(2)}.", 0), (G, f"{T.ack}. {T.over}.", 0.55)],
            lambda: [(G, f"{T.call[0]}, {T.digits(3)}, {T.phrase(2)}?", 0), (C, f"{T.digits(3)}. {T.ack}.", 0.6)],
            lambda: [(C, f"{T.phrase(3)}. {T.over}.", 0), (G, f"{T.ack}, {T.call[0]}. {T.phrase(3)}.", 0.45)],
        ])()
    return T.r.choice([
        lambda: [(G, f"{T.call[0]}, {T.phrase(2)}?", 0), (C, f"{T.ack}, {T.digits(3)}.", 0.25), (G, f"{T.phrase(2)}, {T.over}.", 0.3)],
        lambda: [(G, f"{T.phrase(3)}, {T.phrase(2)}.", 0), (X, f"{T.ack}. {T.phrase(3)}.", 0.25)],
        lambda: [(C, f"{T.digits(4)}, {T.phrase(2)}.", 0), (G, f"{T.call[2]}?", 0.2), (X, f"{T.ack}. {T.phrase(2)}.", 0.2)],
        lambda: [(X, f"{T.call[0]}, {T.phrase(3)}.", 0), (G, f"{T.ack}. {T.digits(3)}, {T.over}.", 0.3)],
    ])()


# 카운트다운: 이륙 12초 전부터. 앱의 자막 시각(stageAudio.js COUNTDOWN_TIMING)과 같다. (이륙 기준 초, 말 길이 초)
COUNT_CUES = [(-12, 2.4), (-8.5, 3.2), (-4.5, 4.2), (0, 1.1), (4, 2.1), (8, 1.6)]


def speak(voices, who, text, seed, k, speed=1.0):
    name, speaker, rate, pitch, median, spread, effort = who
    a = voices.say(soften(text, k, seed) if k else text, name, speaker, rate * speed * (0.96 - 0.1 * k), pitch)
    a = act(smear(a, k) if k else a, seed, median * np.random.default_rng(seed).uniform(0.96, 1.05), spread, effort)
    f = int(0.02 * SR)
    a[:f] *= np.linspace(0, 1, f)
    a[-f:] *= np.linspace(1, 0, f)
    return a


def clip(voices, name, index, skip):
    era, family, kind = name.split("-")
    k = 0 if era == "60" else [0, 0.12, 0.25][index % 3]
    for tries in range(12):
        seed = 1000 * list(SETS).index(name) + 40 * index + tries
        turns, at = [], 0.0
        for i, (who, text, gap) in enumerate(script(kind, SETS[name][1:], Talk(family, seed, skip))):
            a = speak(voices, who, text, seed * 7 + i, k) * np.random.default_rng(seed + i).uniform(0.88, 1.08)
            turns.append((a, at + gap))
            at += gap + len(a) / SR
        if 3.6 <= at <= 8.4:
            return radio(turns, era, seed)
    raise SystemExit(f"{name} {index}: 길이가 맞는 말을 찾지 못했다")


def countdown(voices, era, family, skip):
    T, k, who = Talk(family, 77, skip), 0 if era == "60" else 0.1, COUNT_CAST[family][era]
    N = T.numbers
    texts = [f"{T.call[0]}, {T.phrase(2)}.", ", ".join(N[:4]) + ".", ", ".join(N[4:10]) + f", {T.over}.", f"{T.call[1]}!", f"{T.phrase(3)}.", f"{T.ack}, {T.phrase(1)}."]
    turns = []
    for i, ((t, length), text) in enumerate(zip(COUNT_CUES, texts)):
        speed = 1.0
        for _ in range(4):  # 말 길이를 자막 길이에 맞춘다
            a = speak(voices, who, text, 7000 + i, k, speed)
            if abs(len(a) / SR - length) < 0.12 * length:
                break
            speed = float(np.clip(speed * length / (len(a) / SR), 0.6, 1.7))
        turns.append((a, t + 12))
    end = [s + len(a) / SR for a, s in turns]
    return radio(turns, era, 7000, keys=[(0, end[3]), (turns[4][1], end[4]), (turns[5][1], end[5])])


def save(path, a):
    """음량을 앱의 다른 관제음과 같은 -17.7 LUFS로 맞춰 64kbps 모노 mp3로 저장한다"""
    raw = (np.clip(a, -1, 1) * 32767).astype("<i2").tobytes()
    head = ["ffmpeg", "-hide_banner", "-nostats", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-"]
    log = subprocess.run(head + ["-af", "ebur128", "-f", "null", "-"], input=raw, capture_output=True, check=True).stderr.decode("utf8", "replace")
    gain = -17.7 - float(log.rsplit("I:", 1)[1].split("LUFS")[0])
    subprocess.run(head + ["-af", f"volume={gain:.2f}dB,alimiter=limit=0.9:level=0", "-ar", "44100", "-b:a", "64k", path], input=raw, capture_output=True, check=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--voices", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--only", nargs="*", help="묶음 이름 또는 count-시대-말씨")
    p.add_argument("--skip-words")
    o = p.parse_args()
    skip = {w for ws in json.load(open(o.skip_words, encoding="utf8")).values() for w in ws} if o.skip_words else set()
    voices = Voices(o.voices)
    os.makedirs(o.out, exist_ok=True)
    for name, spec in SETS.items():
        if not o.only or name in o.only:
            for i in range(spec[0]):
                a = clip(voices, name, i, skip)
                save(os.path.join(o.out, f"{name}-{i + 1}.mp3"), a)
                print(f"{name}-{i + 1} {len(a) / SR:.1f}s", flush=True)
    for family in FAMILY:
        for era in ERA:
            name = f"count-{era}-{family}"
            if not o.only or name in o.only:
                a = countdown(voices, era, family, skip)
                save(os.path.join(o.out, f"{name}.mp3"), a)
                print(f"{name} {len(a) / SR:.1f}s", flush=True)


if __name__ == "__main__":
    main()
