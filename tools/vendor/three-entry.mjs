// Entry for the Three.js classic-script bundle (see tools/vendor.mjs).
// The bundle exposes `THREE` = the whole namespace plus the add-ons below.
export * from 'three';
export { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
export { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
export { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
