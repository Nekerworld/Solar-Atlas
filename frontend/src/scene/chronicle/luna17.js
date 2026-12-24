// 루나 17호: 하강단 + 루노호트. 발사 때는 다리와 경사로를 접고, 착륙 뒤 경사로를 내려 탐사차가 굴러 내려온다
import * as THREE from "three";
import { loadChronicleModel } from "./modelAssets";
import { jdOf } from "../../utils/missionClock";

const D = Math.PI / 180;
const S = Math.SQRT1_2;
const LEG_AXES = [[S, 0, S], [S, 0, -S], [-S, 0, -S], [-S, 0, S]];
const RAMP_AXES = [[1, 0, 0], [-1, 0, 0]];
const DECK = { height: 0.941, edge: 1.04, foot: 3.11 };
const RAMPS_AT = jdOf("1970-11-17 05:20");
const DRIVE_AT = jdOf("1970-11-17 06:24");
const { smoothstep } = THREE.MathUtils;
const axis = new THREE.Vector3();
const swing = (node, direction, degrees) => node.quaternion.setFromAxisAngle(axis.fromArray(direction), degrees * D);

export async function loadLuna17() {
  const [stage, rover] = await Promise.all(["luna_17_descent", "lunokhod_1"].map(loadChronicleModel));
  const root = new THREE.Group();
  root.name = "luna_17";
  rover.name = "luna_17_rover";
  root.add(stage, rover);
  return root;
}

/** @param pose { legs: 0 펼침~1 접음, ramps: 0 내림~1 접음, drive: 갑판 가운데에서 굴러간 거리(m), lid: 태양전지 뚜껑 열림 } */
export function poseLuna17(root, { legs = 0, ramps = 0, drive = 0, lid = true }) {
  const node = name => root.getObjectByName(name);
  LEG_AXES.forEach((direction, i) => swing(node("leg_" + i), direction, legs * 136));
  RAMP_AXES.forEach((direction, i) => swing(node("rover_ramp_" + i), direction, ramps * 112));
  const rover = node("luna_17_rover");
  const down = THREE.MathUtils.clamp((drive - DECK.edge) / (DECK.foot - DECK.edge), 0, 1);
  rover.position.set(0, DECK.height * (1 - down), drive);
  const slope = Math.atan2(DECK.height, DECK.foot - DECK.edge);
  rover.rotation.x = slope * smoothstep(drive, DECK.edge - 0.5, DECK.edge + 0.5) * (1 - smoothstep(drive, DECK.foot - 0.4, DECK.foot + 0.6));
  node("solar_lid").visible = lid;
}

export function poseLuna17Landing(root, jd) {
  poseLuna17(root, { ramps: 1 - smoothstep((jd - RAMPS_AT) * 86400, 0, 40), drive: 7 * smoothstep((jd - DRIVE_AT) * 86400, 0, 240) });
}
