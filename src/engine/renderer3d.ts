import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Transform3DProps } from '../types/vexora';

interface ThreeRenderState {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  group: THREE.Group;
  frontMesh: THREE.Mesh;
  sideMesh: THREE.Mesh;
  modelGroup: THREE.Group;
  shadowPlane: THREE.Mesh;
  keyLight: THREE.DirectionalLight;
  isSoftwareGl: boolean;
  activeModelType: string;
}

let state: ThreeRenderState | null = null;
let _dofCanvas: HTMLCanvasElement | null = null;

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildPrimitiveGeometryGroup(modelType: string, colorHex: string): THREE.Group {
  const grp = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex || '#8b5cf6'),
    metalness: 0.65,
    roughness: 0.24,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    metalness: 0.85,
    roughness: 0.16,
  });

  if (modelType === 'cube') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.68), mat);
    box.castShadow = true;
    grp.add(box);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.72), new THREE.MeshBasicMaterial({ color: 0xc4b5fd, wireframe: true }));
    grp.add(frame);
  } else if (modelType === 'prism') {
    const oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mat);
    oct.castShadow = true;
    grp.add(oct);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.03, 12, 48), accentMat);
    ring.rotation.x = Math.PI / 2.4;
    grp.add(ring);
  } else if (modelType === 'rings') {
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(0.28 + i * 0.16, 0.035, 16, 64),
        i % 2 === 0 ? mat : accentMat
      );
      r.rotation.set(i * 0.55, i * 0.75, 0);
      r.castShadow = true;
      grp.add(r);
    }
  } else {
    // 'orb-rig' or default 3D metallic orb + orbital rings
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 32), mat);
    sphere.castShadow = true;
    grp.add(sphere);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.028, 12, 56), accentMat);
    ringA.rotation.set(0.7, 0.25, 0);
    grp.add(ringA);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.022, 12, 56), mat);
    ringB.rotation.set(-0.6, 0.9, 0.4);
    grp.add(ringB);
  }
  return grp;
}

function ensureThreeState(width: number, height: number): ThreeRenderState | null {
  try {
    if (!state) {
      const isSoftwareGl = detectSoftwareGl();
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !isSoftwareGl,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      const hemi = new THREE.HemisphereLight(0xc7d2fe, 0x1e1b4b, 0.9);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.4);
      keyLight.position.set(2.5, 3.2, 4.0);
      keyLight.castShadow = !isSoftwareGl;
      scene.add(keyLight);

      const camera = new THREE.PerspectiveCamera(45, width / Math.max(1, height), 0.1, 100);
      camera.position.set(0, 0, 2.4);

      const group = new THREE.Group();
      scene.add(group);

      const frontGeo = new THREE.PlaneGeometry(1, 1);
      const frontMat = new THREE.MeshBasicMaterial({
        transparent: true,
        side: THREE.DoubleSide,
      });
      const frontMesh = new THREE.Mesh(frontGeo, frontMat);
      frontMesh.castShadow = true;
      group.add(frontMesh);

      const sideGeo = new THREE.BoxGeometry(1.01, 1.01, 0.04);
      const sideMat = new THREE.MeshStandardMaterial({
        color: 0x312e81,
        metalness: 0.72,
        roughness: 0.28,
        transparent: true,
        opacity: 0,
      });
      const sideMesh = new THREE.Mesh(sideGeo, sideMat);
      sideMesh.position.z = -0.022;
      group.add(sideMesh);

      const modelGroup = buildPrimitiveGeometryGroup('orb-rig', '#8b5cf6');
      modelGroup.visible = false;
      group.add(modelGroup);

      const shadowGeo = new THREE.PlaneGeometry(3.2, 3.2);
      const shadowMat = new THREE.ShadowMaterial({ opacity: 0.38 });
      const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
      shadowPlane.position.z = -0.55;
      shadowPlane.receiveShadow = true;
      scene.add(shadowPlane);

      state = {
        renderer,
        scene,
        camera,
        group,
        frontMesh,
        sideMesh,
        modelGroup,
        shadowPlane,
        keyLight,
        isSoftwareGl,
        activeModelType: 'orb-rig',
      };
    }

    if (state.renderer.domElement.width !== width || state.renderer.domElement.height !== height) {
      state.renderer.setSize(width, height, false);
    }
    return state;
  } catch {
    return null;
  }
}

function applyDofBlurIfNeeded(
  renderedCanvas: HTMLCanvasElement,
  t3d: Transform3DProps,
  width: number,
  height: number
): HTMLCanvasElement {
  if (!t3d.dofEnabled || (t3d.dofBlur || 0) <= 0.2) return renderedCanvas;
  const distFromFocus = Math.abs((t3d.positionZ || 0) - (t3d.dofFocusZ || 0));
  const blurPx = Math.min(24, (distFromFocus / 120) * (t3d.dofBlur || 6));
  if (blurPx < 0.4) return renderedCanvas;

  if (!_dofCanvas) _dofCanvas = document.createElement('canvas');
  _dofCanvas.width = width;
  _dofCanvas.height = height;
  const dctx = _dofCanvas.getContext('2d')!;
  dctx.clearRect(0, 0, width, height);
  dctx.save();
  dctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  dctx.drawImage(renderedCanvas, 0, 0);
  dctx.restore();
  return _dofCanvas;
}

function configureCameraAndLighting(
  s: ThreeRenderState,
  t3d: Transform3DProps,
  outputWidth: number,
  outputHeight: number
) {
  const aspect = outputWidth / Math.max(1, outputHeight);
  const fov = Math.max(15, Math.min(110, t3d.perspective || 45));
  s.camera.fov = fov;
  s.camera.aspect = aspect;
  s.camera.updateProjectionMatrix();

  const fovRad = (fov * Math.PI) / 180;
  const baseDist = 0.5 / Math.tan(fovRad / 2);

  const orbitRad = ((t3d.orbitAngle || 0) * Math.PI) / 180;
  const tiltRad = ((t3d.tiltAngle || 0) * Math.PI) / 180;
  const dollyOffset = (t3d.dolly || 0) / 250;
  const camDist = Math.max(0.4, baseDist - dollyOffset);
  s.camera.position.set(
    Math.sin(orbitRad) * camDist,
    Math.sin(tiltRad) * camDist,
    Math.cos(orbitRad) * Math.cos(tiltRad) * camDist
  );
  s.camera.lookAt(0, 0, 0);

  s.group.rotation.order = 'YXZ';
  s.group.rotation.set(
    ((t3d.rotateX || 0) * Math.PI) / 180,
    ((t3d.rotateY || 0) * Math.PI) / 180,
    ((t3d.rotateZ || 0) * Math.PI) / 180
  );
  s.group.position.set(
    (t3d.positionX || 0) / 600,
    -(t3d.positionY || 0) / 600,
    (t3d.positionZ || 0) / 400
  );
  s.group.scale.set(
    t3d.scaleX || 1,
    t3d.scaleY || 1,
    t3d.scaleZ || 1
  );

  const lightRad = ((t3d.lightAngle || 35) * Math.PI) / 180;
  s.keyLight.intensity = t3d.lightIntensity ?? 1.4;
  s.keyLight.position.set(Math.cos(lightRad) * 3.5, Math.sin(lightRad) * 3.5 + 1.5, 4.0);
  s.shadowPlane.visible = Boolean(t3d.castShadow && !s.isSoftwareGl);
}

export function renderLayerIn3D(
  sourceCanvas: HTMLCanvasElement,
  t3d: Transform3DProps,
  outputWidth: number,
  outputHeight: number
): HTMLCanvasElement | null {
  const s = ensureThreeState(outputWidth, outputHeight);
  if (!s) return null;

  const aspect = outputWidth / Math.max(1, outputHeight);
  configureCameraAndLighting(s, t3d, outputWidth, outputHeight);

  s.frontMesh.visible = true;
  s.sideMesh.visible = true;
  s.modelGroup.visible = false;

  const texture = new THREE.CanvasTexture(sourceCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const frontMat = s.frontMesh.material as THREE.MeshBasicMaterial;
  if (frontMat.map) frontMat.map.dispose();
  frontMat.map = texture;
  frontMat.needsUpdate = true;

  s.frontMesh.scale.set(aspect, 1, 1);

  const hasExtrude = (t3d.extrudeDepth || 0) > 1 && (Math.abs(t3d.rotateX) > 1 || Math.abs(t3d.rotateY) > 1);
  const sideMat = s.sideMesh.material as THREE.MeshStandardMaterial;
  sideMat.opacity = hasExtrude ? 0.92 : 0;
  const depthNorm = Math.max(0.01, (t3d.extrudeDepth || 12) / 350);
  s.sideMesh.scale.set(aspect, 1, depthNorm / 0.04);
  s.sideMesh.position.z = -depthNorm * 0.5 - 0.002;

  s.renderer.render(s.scene, s.camera);
  return applyDofBlurIfNeeded(s.renderer.domElement, t3d, outputWidth, outputHeight);
}

export function renderStandalone3DObject(
  t3d: Transform3DProps,
  outputWidth: number,
  outputHeight: number,
  localTime: number
): HTMLCanvasElement | null {
  const s = ensureThreeState(outputWidth, outputHeight);
  if (!s) return null;

  const desiredType = t3d.modelType || 'orb-rig';
  const colorKey = `${desiredType}:${t3d.modelColor || '#8b5cf6'}`;
  if (s.activeModelType !== colorKey) {
    s.group.remove(s.modelGroup);
    s.modelGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material.dispose();
      }
    });
    s.modelGroup = buildPrimitiveGeometryGroup(desiredType, t3d.modelColor || '#8b5cf6');
    s.group.add(s.modelGroup);
    s.activeModelType = colorKey;
  }

  s.frontMesh.visible = false;
  s.sideMesh.visible = false;
  s.modelGroup.visible = true;

  configureCameraAndLighting(s, t3d, outputWidth, outputHeight);
  // Subtle organic turntable motion + time-based micro-drift
  s.modelGroup.rotation.y = localTime * 0.55;
  s.modelGroup.rotation.x = Math.sin(localTime * 0.8) * 0.18;

  s.renderer.render(s.scene, s.camera);
  return applyDofBlurIfNeeded(s.renderer.domElement, t3d, outputWidth, outputHeight);
}

export function dispose3DRenderer(): void {
  if (!state) return;
  const frontMat = state.frontMesh.material as THREE.MeshBasicMaterial;
  if (frontMat.map) frontMat.map.dispose();
  frontMat.dispose();
  state.frontMesh.geometry.dispose();
  (state.sideMesh.material as THREE.Material).dispose();
  state.sideMesh.geometry.dispose();
  (state.shadowPlane.material as THREE.Material).dispose();
  state.shadowPlane.geometry.dispose();
  state.renderer.dispose();
  state = null;
}
