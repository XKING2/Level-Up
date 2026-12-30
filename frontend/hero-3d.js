import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

(() => {
  "use strict";

  const hero = document.querySelector("#fantasyHero");
  const stage = document.querySelector("#fantasy3DScene");
  const status = document.querySelector("#fantasy3DStatus");

  if (!hero || !stage) return;

  const MODEL_URL =
    stage.dataset.modelUrl || "assets/models/LEVELUP_SIMPLE_FINAL_WEB.glb";
  const THREE_VERSION = "0.188.0";
  const DRACO_PATH =
    "https://cdn.jsdelivr.net/npm/three@" +
    THREE_VERSION +
    "/examples/jsm/libs/draco/";

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  let renderer = null;
  let mixer = null;
  let action = null;
  let headBone = null;
  let headBase = new THREE.Quaternion();
  let headOffset = new THREE.Quaternion();
  let pointerTarget = { x: 0, y: 0 };
  let pointerCurrent = { x: 0, y: 0 };
  let visible = true;
  let disposed = false;

  function setStatus(message, state = "") {
    if (!status) return;
    status.textContent = message;
    status.dataset.state = state;
  }

  function supportsWebGL2() {
    try {
      const probe = document.createElement("canvas");
      return Boolean(
        window.WebGL2RenderingContext &&
        probe.getContext("webgl2", { failIfMajorPerformanceCaveat: true })
      );
    } catch {
      return false;
    }
  }

  function onPointerMove(event) {
    const rect = hero.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;

    pointerTarget.x = THREE.MathUtils.clamp((x - 0.5) * 2, -1, 1);
    pointerTarget.y = THREE.MathUtils.clamp((0.5 - y) * 2, -1, 1);
  }

  function frameModel(camera, box, isMobile) {
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 1);
    const fov = isMobile ? 45 : 37;

    camera.fov = fov;
    camera.aspect = Math.max(stage.clientWidth, 1) /
      Math.max(stage.clientHeight, 1);
    camera.near = Math.max(radius / 500, 0.02);
    camera.far = Math.max(radius * 30, 500);
    camera.updateProjectionMatrix();

    const direction = new THREE.Vector3(0.42, 0.27, 0.86).normalize();
    const distance = radius / Math.sin(THREE.MathUtils.degToRad(fov * 0.5)) * 1.08;
    const forward = direction.clone().negate();
    const right = forward.clone().cross(camera.up).normalize();

    const target = center.clone();
    if (!isMobile) {
      // Make room for the headline and CTA on the left side of the hero.
      target.addScaledVector(right, -size.x * 0.15);
    }

    camera.position.copy(target).addScaledVector(direction, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
  }

  function disposeRenderer() {
    if (renderer) {
      renderer.setAnimationLoop(null);
      renderer.dispose();
      renderer.domElement.remove();
      renderer = null;
    }
  }

  async function start() {
    if (!supportsWebGL2()) {
      setStatus("3D preview unavailable — showing artwork", "fallback");
      return;
    }

    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
        failIfMajorPerformanceCaveat: false
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(stage.clientWidth, stage.clientHeight, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setClearColor(0x000000, 0);
      renderer.domElement.className = "fantasy-hero-canvas";
      renderer.domElement.setAttribute("aria-hidden", "true");
      stage.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 500);
      camera.up.set(0, 1, 0);

      scene.add(new THREE.HemisphereLight(0xe8efff, 0x4d3d32, 2.0));

      const keyLight = new THREE.DirectionalLight(0xffe6c4, 3.0);
      keyLight.position.set(-8, 15, 12);
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0x9bbcff, 1.65);
      fillLight.position.set(12, 7, -10);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xffc58b, 2.0);
      rimLight.position.set(-10, 8, -12);
      scene.add(rimLight);

      setStatus("Loading dragon and castle…", "loading");

      const manager = new THREE.LoadingManager();
      const dracoLoader = new DRACOLoader(manager);
      dracoLoader.setDecoderPath(DRACO_PATH);
      dracoLoader.setWorkerLimit(Math.max(1, Math.min(4, navigator.hardwareConcurrency || 2)));

      const loader = new GLTFLoader(manager);
      loader.setDRACOLoader(dracoLoader);

      const gltf = await loader.loadAsync(MODEL_URL);
      if (disposed) return;

      const modelGroup = new THREE.Group();
      modelGroup.name = "LEVELUP_3D_HERO_MODEL";
      modelGroup.add(gltf.scene);
      scene.add(modelGroup);

      gltf.scene.traverse((object) => {
        if (!object.isMesh) return;
        object.frustumCulled = true;
        object.castShadow = false;
        object.receiveShadow = false;
        if (object.material) {
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          for (const material of materials) {
            material.needsUpdate = true;
          }
        }
      });

      scene.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(modelGroup);
      if (bounds.isEmpty()) {
        throw new Error("GLB loaded but its scene has no visible geometry.");
      }

      const isMobile = window.matchMedia("(max-width: 820px)").matches;
      frameModel(camera, bounds, isMobile);

      if (gltf.animations && gltf.animations.length) {
        mixer = new THREE.AnimationMixer(gltf.scene);
        const clip = gltf.animations[0];
        action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.clampWhenFinished = false;
        action.play();

        // This export contains one 10-second clip combining the root flight
        // path and the armature pose; it repeats as one seamless hero cycle.
        if (reducedMotion.matches) {
          action.paused = true;
          mixer.setTime(0.04);
        }
        console.info(
          "[LEVELUP 3D] Animation ready:",
          clip.name,
          "duration:",
          clip.duration,
          "seconds"
        );
      } else {
        warnNoAnimation();
      }

      headBone = gltf.scene.getObjectByName("head") || null;
      if (!headBone) {
        console.warn("[LEVELUP 3D] Bone 'head' not found; cursor look disabled.");
      }

      // The pointer listener is attached to the whole hero, not only the
      // canvas, so it still works when the user moves over the copy/buttons.
      hero.addEventListener("pointermove", onPointerMove, { passive: true });
      hero.addEventListener("pointerleave", resetPointer, { passive: true });

      const resize = () => {
        if (!renderer) return;
        const width = Math.max(stage.clientWidth, 1);
        const height = Math.max(stage.clientHeight, 1);
        renderer.setSize(width, height, false);
        renderer.setPixelRatio(
          Math.min(window.devicePixelRatio || 1, width < 700 ? 1.15 : 1.5)
        );
        frameModel(
          camera,
          bounds,
          window.matchMedia("(max-width: 820px)").matches
        );
      };

      let resizeObserver = null;
      if ("ResizeObserver" in window) {
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(stage);
      } else {
        window.addEventListener("resize", resize, { passive: true });
      }

      const clock = new THREE.Clock();
      let lastRenderTime = 0;

      renderer.setAnimationLoop((timestamp) => {
        if (disposed || !renderer) return;
        const pageVisible = document.visibilityState !== "hidden";
        if (!visible || !pageVisible) {
          clock.getDelta();
          return;
        }

        const delta = Math.min(clock.getDelta(), 0.05);
        if (mixer && action && !reducedMotion.matches) {
          mixer.update(delta);
        }

        pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.09;
        pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.09;

        if (headBone) {
          // Mixer first applies the keyed pose; pointer offset is added after it.
          headBase.copy(headBone.quaternion);
          headOffset.setFromEuler(
            new THREE.Euler(
              pointerCurrent.y * 0.16,
              pointerCurrent.x * 0.34,
              0,
              "YXZ"
            )
          );
          headBone.quaternion.copy(headBase).multiply(headOffset);
        }

        scene.updateMatrixWorld(true);
        renderer.render(scene, camera);
        lastRenderTime = timestamp;
      });

      const observer = new IntersectionObserver(
        (entries) => {
          visible = Boolean(entries[0] && entries[0].isIntersecting);
          if (!visible) clock.getDelta();
        },
        { threshold: 0.02 }
      );
      observer.observe(hero);

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") clock.getDelta();
      });

      stage.classList.add("is-loaded");
      setStatus("3D scene ready", "ready");
      window.setTimeout(() => {
        if (status) status.classList.add("is-hidden");
      }, 1600);

      window.addEventListener("pagehide", () => {
        disposed = true;
        observer.disconnect();
        resizeObserver?.disconnect();
        window.removeEventListener("resize", resize);
        hero.removeEventListener("pointermove", onPointerMove);
        hero.removeEventListener("pointerleave", resetPointer);
        mixer?.stopAllAction();
        dracoLoader.dispose();
        disposeRenderer();
      }, { once: true });

      console.info(
        "[LEVELUP 3D] Loaded",
        gltf.scene.children.length,
        "root children;",
        gltf.animations?.length || 0,
        "animation clip(s)."
      );

      function resetPointer() {
        pointerTarget.x = 0;
        pointerTarget.y = 0;
      }
    } catch (error) {
      console.error("[LEVELUP 3D] Failed to load hero model:", error);
      disposeRenderer();
      stage.classList.remove("is-loaded");
      setStatus("3D preview unavailable — showing artwork", "fallback");
    }
  }

  function warnNoAnimation() {
    console.warn("[LEVELUP 3D] GLB has no animation clips; showing static model.");
  }

  start();
})();
