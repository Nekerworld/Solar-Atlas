const DEAD_ZONE = 0.16;
const idle = Object.freeze({
  connected: false, forward: 0, right: 0, up: 0, yaw: 0, pitch: 0, roll: 0, lookX: 0, lookY: 0,
  boost: false, warp: false, brake: false, labels: false, view: false, map: false, menu: false, land: false, touched: false,
});

function stick(value, deadZone) {
  const amount = Math.max(0, (Math.abs(value || 0) - deadZone) / (1 - deadZone));
  return Math.sign(value || 0) * Math.min(amount, 1) ** 1.4;
}

// 오른쪽 스틱은 두 배치 모두 카메라(둘러보기). lookX 양수 = 오른쪽, lookY 양수 = 위
// layout: "flight"(기본, 비행 게임식: 왼쪽 스틱 = 피치·롤, LB/RB = 요)
//         "steer"(조향식: 왼쪽 스틱 = 피치·요, LB/RB = 롤)
// pitch는 스틱을 위로 밀면 양수(기수 올림)로 돌려준다. 비행기식 반전(밀면 기수 내림)은 장면에서 설정으로 곱한다
export function readFlightGamepad(gamepads, output = { ...idle }, deadZone = DEAD_ZONE, layout = "flight") {
  let pad;
  for (let i = 0; i < (gamepads?.length || 0); i++) {
    if (gamepads[i]?.connected && gamepads[i].mapping === "standard") {
      pad = gamepads[i];
      break;
    }
  }
  if (!pad) return Object.assign(output, idle);

  const held = (index) => Boolean(pad.buttons[index]?.pressed);
  const trigger = (index) => pad.buttons[index]?.value || 0;
  output.connected = true;
  const shoulders = Number(held(4)) - Number(held(5));
  output.pitch = -stick(pad.axes[1], deadZone);
  output.right = 0;
  output.up = 0;
  output.lookX = stick(pad.axes[2], deadZone);
  output.lookY = -stick(pad.axes[3], deadZone);
  if (layout === "steer") {
    output.yaw = -stick(pad.axes[0], deadZone);
    output.roll = shoulders;
  } else {
    output.roll = -stick(pad.axes[0], deadZone);
    output.yaw = shoulders;
  }
  output.forward = trigger(7) - trigger(6);
  output.boost = held(0);
  output.brake = held(1);
  output.warp = held(2);
  output.labels = held(3);
  // 오른쪽 스틱 누르기 = 1인칭·3인칭 전환
  output.view = held(11);
  // 보기(View/Back) 버튼 = 지도, 메뉴(Menu/Start) 버튼 = 비행 메뉴
  output.map = held(8);
  output.menu = held(9);
  // 방향 패드 아래 = 착륙·이륙 (길게)
  output.land = held(13);
  output.touched = pad.buttons.some(button => button?.pressed) || pad.axes.some(value => Math.abs(value || 0) > deadZone);
  return output;
}
