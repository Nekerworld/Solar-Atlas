import { wikiTextures } from "./wikiTextures.js";

export const venusSurfaceTexture = "/assets/planet-texture-maps/venus_magellan.jpg";

// Resolve the native renderer's lazy surface loads to the corresponding Atlas assets.
export const nativeSurfaceTextureOverrides = {
  venus: venusSurfaceTexture,
  jupiter: "/assets/8k_jupiter.jpg",
  saturn: "/assets/8k_saturn.jpg",
  uranus: "/assets/2k_uranus.jpeg",
  neptune: "/assets/2k_neptune.jpeg",
  ...Object.fromEntries(["Mimas", "Enceladus", "Ariel", "Umbriel", "Miranda"].map(name => [name.toLowerCase(), wikiTextures[name]])),
};
