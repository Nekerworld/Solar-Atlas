<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { AmbientLight, AnimationMixer, Box3, DirectionalLight, Group, LoopOnce, OrthographicCamera, Scene, Vector3, WebGLRenderer } from "three";
import { DRACOLoader, GLTFLoader } from "three-stdlib";
import { assetUrl } from "../assetUrl";
import { disposeEggModel } from "../scene/eggModelResources";

const props = defineProps({
  modelUrl: { type: String, required: true },
  opening: Boolean,
});
const emit = defineEmits(["ready"]);
const canvas = ref(null);
const width = 45;
const height = 64;
let renderer, mixer, door, model, decoder, scene, camera, frame;
let disposed = false;

function animateDoor() {
  if (!door || frame) return;
  door.reset().play();
  let last;
  function tick(now) {
    mixer.update(last === undefined ? 0 : Math.max(0, now - last) / 1000);
    last = now;
    renderer.render(scene, camera);
    frame = door.isRunning() ? requestAnimationFrame(tick) : undefined;
  }
  frame = requestAnimationFrame(tick);
}

watch(() => props.opening, opening => {
  if (opening) animateDoor();
});

onMounted(async () => {
  try {
    // Decode first so an unavailable GLB leaves the CSS silhouette in place.
    decoder = new DRACOLoader().setDecoderPath(assetUrl("/assets/models/draco/"));
    const asset = await new GLTFLoader().setDRACOLoader(decoder).loadAsync(assetUrl(props.modelUrl));
    if (disposed) {
      disposeEggModel(asset.scene);
      return;
    }
    model = asset.scene;
    renderer = new WebGLRenderer({ canvas: canvas.value, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    scene = new Scene();
    const bounds = new Box3().setFromObject(model);
    const modelHeight = bounds.getSize(new Vector3()).y;
    model.position.sub(bounds.getCenter(new Vector3()));
    const holder = new Group();
    holder.add(model);
    holder.scale.setScalar(2 / modelHeight);
    scene.add(holder, new AmbientLight(0xbecffa, 1.15));
    const key = new DirectionalLight(0xeaf4ff, 1.4);
    key.position.set(-3, 4, -5);
    scene.add(key);
    const top = 1.28;
    const side = top * width / height;
    camera = new OrthographicCamera(-side, side, top, -top, 0.1, 30);
    camera.position.set(3.5, 1.4, -7);
    camera.lookAt(0, 0, 0);
    mixer = new AnimationMixer(model);
    const clip = asset.animations.find(item => item.name === "door");
    if (clip) {
      door = mixer.clipAction(clip).setLoop(LoopOnce, 1);
      door.clampWhenFinished = true;
    }
    renderer.render(scene, camera);
    emit("ready");
    if (props.opening) animateDoor();
  } catch (error) {
    if (!disposed) console.warn("Could not display TARDIS model", error);
  }
});

onBeforeUnmount(() => {
  disposed = true;
  if (frame) cancelAnimationFrame(frame);
  mixer?.stopAllAction();
  if (model) disposeEggModel(model);
  renderer?.dispose();
  renderer?.forceContextLoss();
  decoder?.dispose();
});
</script>

<template>
  <canvas ref="canvas" class="tardis-model" aria-hidden="true"></canvas>
</template>

<style scoped>
.tardis-model { display: block; width: 100%; height: 100%; pointer-events: none; }
</style>
