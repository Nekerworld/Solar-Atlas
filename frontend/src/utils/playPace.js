// 재생 배속 곡선: 임무 시각과 화면에서 흐르는 시간을 서로 바꾼다.
// 배속이 챕터 안에서 달라져도 "화면 시간 10초 앞뒤"를 정확히 찾을 수 있게, 배속이 아니라 두 시간의 대응을 기준으로 삼는다.
const DAY = 86400;

// keys: [[챕터 시작부터의 초, 배속], ...]. 사이의 배속은 로그로 잇는다(1배와 600배 사이도 고르게 빨라진다).
// 첫 점 앞과 끝 점 뒤는 그 점의 배속을 그대로 쓴다
export function createPace(startJd, endJd, keys) {
  const span = Math.max(0, (endJd - startJd) * DAY);
  const rateIn = t => {
    if (t <= keys[0][0]) return keys[0][1];
    const i = keys.findIndex(([at]) => at > t);
    if (i < 0) return keys.at(-1)[1];
    const [a, p] = keys[i - 1], [b, q] = keys[i];
    return p * (q / p) ** ((t - a) / (b - a));
  };
  const marks = [0, ...keys.map(([at]) => at).filter(at => at > 0 && at < span), span];
  let sum = 0;
  const parts = marks.slice(1).map((to, i) => {
    const from = marks[i], length = to - from;
    // 같은 시각에 배속이 바로 바뀌는 점이 있어도 구간 안쪽 값을 쓴다
    const p = rateIn(from + length * 1e-9), q = rateIn(to - length * 1e-9);
    const slope = length > 0 ? Math.log(q / p) / length : 0;
    const flat = Math.abs(slope * length) < 1e-6;
    const part = {
      from, to, s0: sum,
      // 구간 안에서 dt초 갈 때 화면 시간, 그리고 그 반대
      screen: dt => (flat ? dt / p : (1 - Math.exp(-slope * dt)) / (slope * p)),
      mission: ds => (flat ? ds * p : -Math.log(Math.max(1e-12, 1 - ds * slope * p)) / slope),
    };
    sum += part.screen(length);
    part.s1 = sum;
    return part;
  });
  return {
    duration: sum,
    rateAt: jd => rateIn((jd - startJd) * DAY),
    screenAt(jd) {
      const t = Math.min(span, Math.max(0, (jd - startJd) * DAY));
      const part = parts.find(p => t <= p.to) ?? parts.at(-1);
      return part.s0 + part.screen(t - part.from);
    },
    jdAt(s) {
      if (s <= 0) return startJd;
      if (s >= sum) return endJd;
      const part = parts.find(p => s <= p.s1) ?? parts.at(-1);
      return Math.min(endJd, startJd + (part.from + part.mission(s - part.s0)) / DAY);
    },
  };
}

export const constantPace = (startJd, endJd, rate) => createPace(startJd, endJd, [[0, rate]]);

// 배속이 시각의 함수로만 주어질 때(근접 통과 감속): 화면 시간 0.1초씩 따라가며 표를 만든다
export function sampledPace(startJd, endJd, rateAt, { step = 0.1, max = 20000 } = {}) {
  const times = [startJd];
  while (times.at(-1) < endJd && times.length < max) times.push(Math.min(endJd, times.at(-1) + rateAt(times.at(-1)) * step / DAY));
  const last = times.length - 1;
  const rest = times[last] < endJd ? (endJd - times[last]) * DAY / rateAt(times[last]) : 0;
  const duration = last * step + rest;
  return {
    duration, rateAt,
    screenAt(jd) {
      if (jd >= times[last]) return rest ? last * step + (Math.min(jd, endJd) - times[last]) / (endJd - times[last]) * rest : duration;
      const i = Math.max(1, times.findIndex(t => t > jd));
      return (i - 1 + Math.max(0, (jd - times[i - 1]) / (times[i] - times[i - 1]))) * step;
    },
    jdAt(s) {
      if (s <= 0) return startJd;
      if (s >= duration) return endJd;
      const x = s / step, i = Math.floor(x);
      if (i >= last) return times[last] + (endJd - times[last]) * (s - last * step) / rest;
      return times[i] + (times[i + 1] - times[i]) * (x - i);
    },
  };
}

// 실제 녹음이 흐르는 동안 화면 시계를 녹음에 맞춘다. 소리는 프레임이 느려도 제 속도로 흐르므로 소리가 기준이다.
// ahead: 녹음이 화면보다 앞선 초. 반환: 이번 프레임에 흘릴 초(뒤로는 가지 않는다), 너무 벌어졌으면 null
export function followVoice(dt, ahead) {
  if (ahead > 4 || ahead < -3) return null;
  return Math.max(dt * 0.2, dt + (Math.abs(ahead) > 0.15 ? ahead : (ahead - dt) * 0.1));
}

// 화면 시간으로 seconds만큼 옮긴 자리. 챕터 경계를 넘으면 남은 초를 그 챕터의 배속으로 이어서 센다
// (챕터 사이에 건너뛴 임무 시간은 화면에 나온 적이 없으므로 세지 않는다). paceOf(chapter) → 배속 곡선
export function skipTo(chapters, index, jd, seconds, paceOf) {
  let i = index;
  let s = paceOf(chapters[i]).screenAt(jd) + seconds;
  while (s < 0 && i > 0) {
    i -= 1;
    s += paceOf(chapters[i]).duration;
  }
  while (i < chapters.length - 1 && s >= paceOf(chapters[i]).duration) {
    s -= paceOf(chapters[i]).duration;
    i += 1;
  }
  return { index: i, jd: paceOf(chapters[i]).jdAt(s) };
}
