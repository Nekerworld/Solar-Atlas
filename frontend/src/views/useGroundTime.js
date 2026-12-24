import { computed, ref } from "vue";

export const MINUTES_PER_DAY = 1440;
const MINUTE_MS = 60_000;
export const DAY_SLIDER_STEP = 5;
export const LAST_DAY_STEP = MINUTES_PER_DAY - DAY_SLIDER_STEP;

export function seoulInput(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

function seoulClock(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

const EARTH_DAY_MS = 86_400_000;

/**
 * @param {object} options
 * @param {() => ({dayMs: number, midnight: (ms: number) => number}|null)} [options.localDay]
 *   지구가 아닌 관측지의 현지 하루(평균 태양일). 있으면 슬라이더의 0~24시가 현지 하루가 된다. 없으면 KST 하루.
 */
export function useGroundTime({ pushView, stopPlaying, deferTimeSync, localDay = () => null }) {
  const time = ref("");
  const simNow = ref(0);
  function isoTime() {
    return time.value ? `${time.value}:00+09:00` : "";
  }

  // 폼의 시각은 분 단위라 초가 없다. 천구가 알려 준 시각이 폼과 같은 분이면 초까지 있는 그 시각을 쓴다.
  function currentDate() {
    const stamp = simNow.value;
    if (stamp > 0 && seoulInput(new Date(stamp)) === time.value) return new Date(stamp);
    return new Date(isoTime());
  }

  const clockText = computed(() => seoulClock(simNow.value) || (time.value ? `${time.value.replace("T", " ")}:00` : ""));
  const panelDate = computed(() => {
    const [year, month, day] = clockText.value.split(" ")[0].split("-");
    return day ? `${year}년 ${Number(month)}월 ${Number(day)}일 · KST` : "KST";
  });
  const panelTime = computed(() => clockText.value.split(" ")[1] || "--:--:--");
  const daySlider = ref(null);
  let dayDrag = null;

  /** 이 시각이 속한 하루의 시작(ms)과 길이. 지구는 KST 자정. */
  function dayFrame(ms) {
    const local = localDay();
    if (local) return { midnight: local.midnight(ms), dayMs: local.dayMs };
    return { midnight: Date.parse(`${seoulInput(new Date(ms)).split("T")[0]}T00:00:00+09:00`), dayMs: EARTH_DAY_MS };
  }

  const minutesOfDay = computed({
    get() {
      if (localDay()) {
        const ms = currentDate().getTime();
        const { midnight, dayMs } = dayFrame(ms);
        // 지구 시각은 분 단위라 현지 분을 반올림한다(현지 1분이 지구 몇 초인 천체도 있다)
        return Math.round(((ms - midnight) / dayMs) * MINUTES_PER_DAY) % MINUTES_PER_DAY;
      }
      const [hour, minute] = (time.value.split("T")[1] || "00:00").split(":").map(Number);
      return hour * 60 + minute;
    },
    set(value) {
      const total = Math.min(LAST_DAY_STEP, Math.max(0, Number(value)));
      if (localDay()) {
        const { midnight, dayMs } = dayFrame(currentDate().getTime());
        const at = new Date(midnight + (total / MINUTES_PER_DAY) * dayMs);
        time.value = seoulInput(at);
        pushView(at, { seekTime: true });
        return;
      }
      const clock = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
      time.value = `${time.value.split("T")[0]}T${clock}`;
      pushView(currentDate(), { seekTime: true });
    },
  });

  function setDraggedTime(drag) {
    const minutes = Math.round(drag.minutes / DAY_SLIDER_STEP) * DAY_SLIDER_STEP;
    if (minutes === drag.appliedMinutes) return;
    drag.appliedMinutes = minutes;
    const at = new Date(drag.midnight + (minutes / MINUTES_PER_DAY) * drag.dayMs);
    time.value = seoulInput(at);
    deferTimeSync();
    pushView(at, { seekTime: true });
  }

  function startDayDrag(event) {
    if (dayDrag || event.button !== 0 || !event.isPrimary) return;
    const { midnight, dayMs } = localDay()
      ? dayFrame(currentDate().getTime())
      : { midnight: Date.parse(`${time.value.split("T")[0]}T00:00:00+09:00`), dayMs: MINUTES_PER_DAY * MINUTE_MS };
    if (!Number.isFinite(midnight)) return;
    const slider = event.currentTarget;
    const { left, width } = slider.getBoundingClientRect();
    if (!width) return;

    event.preventDefault();
    slider.focus({ preventScroll: true });
    stopPlaying();
    const fraction = Math.min(1, Math.max(0, (event.clientX - left) / width));
    const thumbX = left + width * Math.min(1, minutesOfDay.value / LAST_DAY_STEP);
    const minutes = Math.abs(event.clientX - thumbX) <= 10 ? minutesOfDay.value
      : Math.round(fraction * LAST_DAY_STEP / DAY_SLIDER_STEP) * DAY_SLIDER_STEP;
    dayDrag = {
      id: event.pointerId, slider, x: event.clientX, minutes, midnight, dayMs,
      minutesPerPixel: MINUTES_PER_DAY / width, appliedMinutes: minutesOfDay.value, locked: false,
    };
    slider.setPointerCapture(event.pointerId);
    if (minutes !== minutesOfDay.value) setDraggedTime(dayDrag);
    if (event.pointerType === "mouse") {
      // Relative motion keeps working at the browser window's edge.
      slider.requestPointerLock?.()?.catch(() => {});
    }
  }

  function moveDayDrag(event) {
    const drag = dayDrag;
    if (!drag || (!drag.locked && drag.id !== event.pointerId)) return;
    const dx = drag.locked ? event.movementX : event.clientX - drag.x;
    drag.x = event.clientX;
    if (!dx) return;
    drag.minutes += dx * drag.minutesPerPixel;
    setDraggedTime(drag);
  }

  function endDayDrag(event) {
    const drag = dayDrag;
    if (!drag || (event && !drag.locked && event.pointerId !== drag.id)) return;
    dayDrag = null;
    if (drag.slider.hasPointerCapture(drag.id)) drag.slider.releasePointerCapture(drag.id);
    if (document.pointerLockElement === drag.slider) document.exitPointerLock();
  }

  function syncDayPointerLock() {
    if (document.pointerLockElement === daySlider.value && daySlider.value) {
      if (dayDrag) dayDrag.locked = true;
      else document.exitPointerLock();
    } else if (dayDrag?.locked) {
      endDayDrag();
    }
  }

  return { time, simNow, isoTime, currentDate, clockText, panelDate, panelTime, daySlider, minutesOfDay,
    startDayDrag, moveDayDrag, endDayDrag, syncDayPointerLock };
}
