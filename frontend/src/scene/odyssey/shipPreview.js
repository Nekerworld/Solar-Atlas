import { AmbientLight, Color, DirectionalLight, GridHelper, PerspectiveCamera, Scene, Vector3, WebGLRenderer, sRGBEncoding } from "three";
import { GLTFLoader } from "three-stdlib";
import { assetUrl } from "../../assetUrl";
import { buildShipModel } from "./shipModel";

// 격납고 미리보기: 함선 하나를 천천히 돌려 보여 준다. 끌면 직접 돌리고, 놓으면 몇 초 뒤 다시 자동 회전.
export function createShipPreview(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputEncoding = sRGBEncoding;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 500);
  scene.add(new AmbientLight(0x8899aa, 0.55));
  const key = new DirectionalLight(0xffffff, 1.4);
  key.position.set(8, 12, 6);
  const rim = new DirectionalLight(new Color(0xe8662a), 0.6);
  rim.position.set(-10, 4, -8);
  scene.add(key, rim);
  const grid = new GridHelper(40, 40, 0x3e4a56, 0x232a31);
  scene.add(grid);

  let model = null;
  let yaw = -0.6;
  let pitch = 0.32;
  let distance = 30;
  let dragging = null;
  let idleAt = 0;
  let frame = 0;
  let last = performance.now();
  const target = new Vector3();

  const glbs = new Map();
  let wanted = "";
  function setShip(id) {
    wanted = id;
    if (glbs.has(id)) return place(glbs.get(id));
    place(buildShipModel(id));
    new GLTFLoader().load(assetUrl(`/assets/models/odyssey/ships/${id}.glb`), (gltf) => {
      const loaded = gltf.scene;
      loaded.userData.dispose = () => loaded.traverse((child) => { child.geometry?.dispose(); child.material?.dispose?.(); });
      loaded.userData.cached = true;
      glbs.set(id, loaded);
      if (wanted === id && !disposed) place(loaded);
    });
  }
  let disposed = false;
  function place(next) {
    if (model) {
      scene.remove(model);
      if (!model.userData.cached) model.userData.dispose();
    }
    model = next;
    // 가운데에 놓고 크기에 맞춰 카메라 거리를 정한다
    model.updateMatrixWorld(true);
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    model.traverse((child) => {
      if (!child.geometry) return;
      child.geometry.computeBoundingBox();
      const box = child.geometry.boundingBox.clone().applyMatrix4(child.matrixWorld);
      minX = Math.min(minX, box.min.x); minY = Math.min(minY, box.min.y); minZ = Math.min(minZ, box.min.z);
      maxX = Math.max(maxX, box.max.x); maxY = Math.max(maxY, box.max.y); maxZ = Math.max(maxZ, box.max.z);
    });
    target.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
    distance = Math.max(maxX - minX, maxY - minY, maxZ - minZ) * 1.9;
    scene.add(model);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!dragging && now > idleAt) yaw += dt * 0.35;
    resize();
    camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
      target.y + Math.sin(pitch) * distance,
      target.z + Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    camera.lookAt(target);
    renderer.render(scene, camera);
  }

  const down = (event) => { dragging = { x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId); };
  const move = (event) => {
    if (!dragging) return;
    yaw -= (event.clientX - dragging.x) * 0.01;
    pitch = Math.max(-0.2, Math.min(1.3, pitch + (event.clientY - dragging.y) * 0.01));
    dragging = { x: event.clientX, y: event.clientY };
  };
  const up = () => { dragging = null; idleAt = performance.now() + 2500; };
  const wheel = (event) => { event.preventDefault(); distance = Math.max(8, Math.min(80, distance * (1 + Math.sign(event.deltaY) * 0.1))); };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  frame = requestAnimationFrame(tick);

  return {
    setShip,
    dispose() {
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", wheel);
      disposed = true;
      if (!model?.userData.cached) model?.userData.dispose();
      glbs.forEach((loaded) => loaded.userData.dispose());
      grid.geometry.dispose();
      grid.material.dispose();
      renderer.dispose();
    },
  };
}
