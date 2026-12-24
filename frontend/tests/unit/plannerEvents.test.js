import { describe, expect, it } from "vitest";
import { eventNote, findEvents } from "../../src/planner/events";
import { CONSTELLATION_IDS, buildNight, locate, nightPicks, skyAt, suitableEquipment } from "../../src/planner/night";
import { FIXED, isShower, skyTargetId, targetGroups, targetName, targetRule } from "../../src/planner/targets";
import { SKY_OBJECTS } from "../../src/data/skyCatalog";
import { moonNote } from "../../src/planner/conditions";

const SEOUL = { latitude: 37.5665, longitude: 126.978 };
const events = (from, days, site = SEOUL) => [...findEvents({ ...site, from: new Date(from), days })].filter(Boolean);
const near = (time, iso, minutes) => expect(Math.abs(time - Date.parse(iso)) / 60000, iso).toBeLessThan(minutes);
const winter = buildNight({ ...SEOUL, at: new Date("2026-12-23T12:00:00+09:00") });

describe("별자리와 유성우 대상", () => {
  it("남중한 오리온자리의 고도가 90 - 위도 + 적위다", () => {
    const altitude = Math.max(...winter.bodies["con:Orion"].altitude);
    expect(altitude).toBeCloseTo(90 - SEOUL.latitude + FIXED.get("con:Orion").dec, 0);
    const pick = nightPicks(winter, [], -Infinity, CONSTELLATION_IDS).picks.find(item => item.id === "con:Orion");
    expect(pick.altitude).toBeCloseTo(locate(winter, "con:Orion", pick.best).altitude, 6);
  });
  it("겨울밤에는 전갈자리 대신 오리온자리를 권하고, 저녁에 보이는 별자리를 새벽으로 미루지 않는다", () => {
    const { picks, hidden } = nightPicks(winter, [], -Infinity, CONSTELLATION_IDS);
    expect(picks.length + hidden.length).toBe(CONSTELLATION_IDS.length);
    expect(picks.slice(0, 4).map(item => item.id)).toContain("con:Orion");
    expect(hidden.map(item => item.id)).toContain("con:Scorpius");
    expect(new Date(picks.find(item => item.id === "con:Cassiopeia").best).getTime()).toBeLessThan(Date.parse("2026-12-23T20:00:00+09:00"));
  });
  it("플라네타리움이 찾을 수 있는 id이고, 유성우는 복사점이 있는 별자리로 바꾼다", () => {
    const known = new Set(SKY_OBJECTS.map(object => object.id));
    for (const id of FIXED.keys()) {
      expect(known.has(skyTargetId(id)), id).toBe(true);
      expect(targetName(id) && targetRule(id).minAltitude, id).toBeGreaterThan(0);
    }
  });
  it("하늘 지도에 고른 별자리의 선을 따로 준다", () => {
    const time = Date.parse("2026-12-23T23:30:00+09:00");
    expect(skyAt({ ...SEOUL, time, targetId: "con:Orion" }).target.lines.length).toBeGreaterThan(5);
    expect(skyAt({ ...SEOUL, time, targetId: "met:geminids" }).target.lines).toEqual([]);
    expect(skyAt({ ...SEOUL, time, targetId: "con:Scorpius" }).target).toBeNull();
    expect(skyAt({ ...SEOUL, time, targetId: "jupiter" }).target).toBeNull();
  });
  it("유성우는 고른 때만 후보 목록에 나온다", () => {
    const targets = [{ target_id: "moon", display_name: "달" }, { target_id: "con:Leo", display_name: "사자자리" }, { target_id: "met:geminids", display_name: "쌍둥이자리 유성우" }];
    expect(targetGroups(targets).map(group => group.label)).toEqual(["태양계", "별자리"]);
    expect(targetGroups(targets, "met:geminids")[0].items[0].target_id).toBe("met:geminids");
  });
  it("별자리에는 망원경 대신 맨눈을 권한다", () => {
    expect(suitableEquipment("con:Leo", "telescope")).toBe("naked_eye");
    expect(suitableEquipment("met:geminids", "camera")).toBe("camera");
  });
  it("달이 밝으면 어두운 별자리에만 달빛을 알린다", () => {
    const chart = id => ({ target_id: id, observation_start: "t", suitability_timeline: [{ time: "t", moon_altitude_deg: 40, moon_fraction: .9, moon_separation_deg: 50 }] });
    expect(moonNote(chart("con:Cancer"))).toContain("어두운 별은 보기 어려워요");
    expect(moonNote(chart("con:Orion"))).not.toContain("어려워요");
    expect(moonNote(chart("met:geminids"))).toContain("유성은 보기 어려워요");
  });
});

describe("천문 현상 달력", () => {
  const year = events("2026-12-23T12:00:00+09:00", 365);
  const find = title => year.find(event => event.title === title);
  it("유성우 극대 시각이 IMO 2027 달력과 맞다", () => {
    near(find("사분의자리 유성우").peak, "2027-01-04T03:25:00Z", 30);
    near(find("페르세우스자리 유성우").peak, "2027-08-13T08:00:00Z", 60);
    near(find("사자자리 유성우").peak, "2027-11-18T06:00:00Z", 60);
  });
  it("달력의 유성우는 하루 안에 지나간 극대를 내년 것으로 건너뛰지 않는다", () => {
    const [shower] = events("2027-08-14T00:00:00+09:00", 30).filter(event => event.id.startsWith("met:perseids"));
    expect(shower.id).toBe("met:perseids:2027");
    expect(shower.end).toBeGreaterThan(Date.parse("2027-08-14T00:00:00+09:00"));
  });
  it("모든 현상이 볼 수 있는 시간대 안에 있고 계획으로 받을 만큼 길다", () => {
    for (const event of year) {
      expect(event.best, event.id).toBeGreaterThanOrEqual(event.start);
      expect(event.best, event.id).toBeLessThanOrEqual(event.end);
      if (event.plannable) expect(event.end - event.start, event.id).toBeGreaterThanOrEqual(30 * 60000);
      expect(event.altitude, event.id).toBeGreaterThan(0);
      expect(eventNote(event), event.id).toMatch(/요(\(.+\))?\.$/);
      if (event.kind === "shower") expect(isShower(event.targetId)).toBe(true);
    }
  });
  it("알려진 월식을 찾는다: 2025년 9월 8일 새벽 개기월식(서울)", () => {
    const eclipse = events("2025-09-01T00:00:00+09:00", 30).find(event => event.kind === "eclipse");
    expect(eclipse.title).toBe("개기월식");
    near(eclipse.peak, "2025-09-07T18:11:00Z", 3);
    expect(eclipse.totalMinutes).toBeGreaterThan(80);
    expect(eclipse.whole).toBe(true);
  });
  it("기간 안에 월식이 없으면 볼 수 있는 다음 월식을 하나만 찾는다", () => {
    const eclipses = year.filter(event => event.kind === "eclipse");
    expect(eclipses.map(event => event.id)).toEqual(["eclipse:2028-07-06"]);
  });
  it("알려진 근접을 찾는다: 2020년 12월 21일 목성과 토성", () => {
    const meeting = events("2020-12-15T00:00:00+09:00", 14).find(event => event.pair?.join() === "jupiter,saturn");
    expect(meeting.separation).toBeLessThan(.2);
    near(meeting.best, "2020-12-21T09:00:00Z", 24 * 60);
    expect(meeting.plannable).toBe(false);
    expect(eventNote(meeting)).toContain("계획은 세워 드리지 못해요");
  });
  it("같은 날도 볼 수 없는 위치에서는 뺀다", () => {
    const south = events("2027-08-01T00:00:00Z", 30, { latitude: -45, longitude: 170 });
    expect(south.some(event => event.id.startsWith("met:perseids"))).toBe(false);
  });
});
