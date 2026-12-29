
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const stage = document.getElementById("fantasyHero");
const canvas = document.getElementById("fantasyCanvas");
const loadingLabel = document.getElementById("fantasyLoading");
const knightFallback = document.getElementById("knightFallback");

if (stage && canvas) {
  // Decorative background scene: no user pointer, drag, or click interaction.
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.matchMedia("(max-width: 700px)").matches;
  const KNIGHT_URL = "https://mint.gg/free-3d-models/download/medieval-knight-character.glb";
  const DRAGON_URL = "https://www.getcarve.app/assets/sunkeeper-iii.glb";

  let renderer;
  let animationFrame = 0;
  let frameRequested = false;
  let pageVisible = !document.hidden;
  let sceneVisible = true;
  let dragonMixer = null;
  let dragonAction = null;
  let dragonClipDuration = 0;
  let dragonGroup = null;
  let knightGroup = null;
  let dragonReady = false;
  let knightReady = false;
  let elapsed = 0;
  let lastScrollProgress = 0;
  const clock = new THREE.Clock();
  const cameraTarget = new THREE.Vector3(0, 1.35, -1.4);
  const cameraStart = new THREE.Vector3(0, 2.65, 13.2);
  const cameraEnd = new THREE.Vector3(2.5, 3.55, 10.1);
  const lookStart = new THREE.Vector3(0, 1.35, -1.6);
  const lookEnd = new THREE.Vector3(1.1, 1.75, -2.1);

  function setReadyState() {
    if (dragonReady && knightReady && loadingLabel) loadingLabel.classList.add("is-done");
  }

  function setFallback() {
    stage.dataset.knightFallback = "true";
    if (loadingLabel) {
      loadingLabel.textContent = "SCENE PREVIEW";
      loadingLabel.classList.add("is-done");
    }
  }

  function centerModelOnGround(model, targetHeight) {
    const initialBox = new THREE.Box3().setFromObject(model);
    const initialSize = initialBox.getSize(new THREE.Vector3());
    const scale = targetHeight / Math.max(initialSize.y, 0.001);
    model.scale.setScalar(scale);
    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.y -= scaledBox.min.y;
  }

  function makeSoftCloudTexture() {
    const size = 256;
    const cloudCanvas = document.createElement("canvas");
    cloudCanvas.width = size;
    cloudCanvas.height = size;
    const ctx = cloudCanvas.getContext("2d");
    const gradient = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
    gradient.addColorStop(0, "rgba(255,255,255,0.82)");
    gradient.addColorStop(0.33, "rgba(255,246,235,0.54)");
    gradient.addColorStop(0.7, "rgba(255,225,211,0.18)");
    gradient.addColorStop(1, "rgba(255,225,211,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(cloudCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function addCloudBank(scene) {
    const texture = makeSoftCloudTexture();
    const cloudMaterial = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      color: 0xfff1e6,
    });
    const cloudPositions = [
      [-8, 0.2, -4, 8.5, 2.6], [-5.3, 1.1, -6.5, 7.4, 2.4],
      [7.3, 0.5, -5.1, 8.2, 2.6], [9.3, 2.1, -8.5, 7.5, 2.4],
      [-1.5, -0.5, -7.5, 8.4, 2.2], [3.8, -0.8, -8.5, 7.8, 2.2],
      [-9.2, 2.8, -10, 9.5, 2.8], [10.5, 0.3, -11, 10, 2.7],
    ];
    cloudPositions.forEach(([x, y, z, w, h], index) => {
      const sprite = new THREE.Sprite(cloudMaterial.clone());
      sprite.position.set(x, y, z);
      sprite.scale.set(w, h, 1);
      sprite.material.opacity = 0.22 + (index % 3) * 0.08;
      scene.add(sprite);
    });
  }

  function addAtmosphere(scene) {
    const starCount = isMobile ? 60 : 120;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 25;
      positions[i * 3 + 1] = Math.random() * 11 - 1;
      positions[i * 3 + 2] = -12 - Math.random() * 9;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xfff4de,
      size: isMobile ? 0.045 : 0.055,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    scene.add(new THREE.Points(geometry, material));
  }

  function updateScrollCamera() {
    const rect = stage.getBoundingClientRect();
    const totalTravel = Math.max(1, stage.offsetHeight - window.innerHeight);
    const progress = THREE.MathUtils.clamp(-rect.top / totalTravel, 0, 1);
    lastScrollProgress = progress;
    if (dragonAction && dragonMixer && dragonClipDuration > 0) {
      dragonAction.time = Math.min(progress * dragonClipDuration, dragonClipDuration - 0.0001);
      dragonMixer.update(0);
    }
    const smooth = progress * progress * (3 - 2 * progress);
    if (renderer) {
      const mobileFactor = isMobile ? 0.42 : 1;
      camera.position.lerpVectors(cameraStart, cameraEnd, smooth);
      camera.position.x *= mobileFactor;
      cameraTarget.lerpVectors(lookStart, lookEnd, smooth);
      camera.lookAt(cameraTarget);
    }
    const count = document.getElementById("fantasySceneCount");
    if (count) count.textContent = progress < 0.34 ? "01" : progress < 0.68 ? "02" : "03";
    requestRender();
  }

  function requestRender() {
    if (frameRequested || !renderer || !pageVisible) return;
    frameRequested = true;
    animationFrame = window.requestAnimationFrame(renderFrame);
  }

  function renderFrame() {
    frameRequested = false;
    const delta = Math.min(clock.getDelta(), 0.05);
    elapsed += delta;

    if (dragonGroup) {
      dragonGroup.position.y = (isMobile ? 1.6 : 2.0) + Math.sin(elapsed * 0.65) * 0.08;
      dragonGroup.rotation.y = Math.sin(elapsed * 0.27) * 0.045;
      dragonGroup.rotation.z = Math.sin(elapsed * 0.38) * 0.012;
    }
    if (knightGroup) {
      knightGroup.position.y = Math.sin(elapsed * 1.05) * 0.018;
      knightGroup.rotation.y = Math.PI + Math.sin(elapsed * 0.25) * 0.025 + lastScrollProgress * 0.12;
    }

    renderer.render(scene, camera);
    if (!prefersReducedMotion && (sceneVisible || lastScrollProgress > 0 && lastScrollProgress < 1)) {
      animationFrame = window.requestAnimationFrame(renderFrame);
      frameRequested = true;
    }
  }

  let scene, camera;

  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: !isMobile,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.2 : 1.65));
    renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setClearColor(0x000000, 0);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xd9d2ed, 0.012);
    camera = new THREE.PerspectiveCamera(isMobile ? 46 : 39, 1, 0.1, 80);
    camera.position.copy(cameraStart);
    camera.lookAt(cameraTarget);

    scene.add(new THREE.HemisphereLight(0xeaf2ff, 0xf3c9a8, 2.0));
    const keyLight = new THREE.DirectionalLight(0xfff4df, 2.15);
    keyLight.position.set(-5, 10, 7);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x9fb8f2, 1.25);
    rimLight.position.set(6, 5, -8);
    scene.add(rimLight);
    addCloudBank(scene);
    addAtmosphere(scene);

    const loader = new GLTFLoader();

    loader.load(
      DRAGON_URL,
      (gltf) => {
        dragonGroup = new THREE.Group();
        const dragon = gltf.scene;
        centerModelOnGround(dragon, isMobile ? 3.1 : 3.65);
        dragonGroup.add(dragon);
        dragonGroup.position.set(isMobile ? 1.45 : 2.35, isMobile ? 1.85 : 2.05, -4.1);
        dragonGroup.scale.setScalar(isMobile ? 0.58 : 0.68);
        scene.add(dragonGroup);

        if (gltf.animations && gltf.animations.length) {
          dragonMixer = new THREE.AnimationMixer(dragon);
          dragonClipDuration = gltf.animations[0].duration || 1.6;
          dragonAction = dragonMixer.clipAction(gltf.animations[0]);
          dragonAction.setLoop(THREE.LoopOnce, 1);
          dragonAction.clampWhenFinished = true;
          dragonAction.play();
          dragonAction.paused = true;
        }
        dragonReady = true;
        setReadyState();
        updateScrollCamera();
      },
      undefined,
      (error) => {
        console.warn("LEVELUP dragon model could not be loaded.", error);
        if (loadingLabel) loadingLabel.textContent = "3D SCENE PARTIALLY LOADED";
        setFallback();
      }
    );

    loader.load(
      KNIGHT_URL,
      (gltf) => {
        knightGroup = new THREE.Group();
        const knight = gltf.scene;
        centerModelOnGround(knight, isMobile ? 2.45 : 2.75);
        knight.rotation.y = Math.PI;
        knightGroup.add(knight);
        knightGroup.position.set(isMobile ? -1.05 : -1.95, isMobile ? -0.08 : -0.12, isMobile ? 2.25 : 2.8);
        knightGroup.scale.setScalar(isMobile ? 0.82 : 0.9);
        scene.add(knightGroup);
        knightReady = true;
        if (knightFallback) knightFallback.style.opacity = "0";
        setReadyState();
        updateScrollCamera();
      },
      undefined,
      (error) => {
        console.warn("LEVELUP knight model could not be loaded.", error);
        stage.dataset.knightFallback = "true";
        if (loadingLabel) loadingLabel.textContent = "3D SCENE PARTIALLY LOADED";
        requestRender();
      }
    );

    function resizeRenderer() {
      const width = Math.max(1, canvas.clientWidth);
      const height = Math.max(1, canvas.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      requestRender();
    }

    window.addEventListener("resize", resizeRenderer, { passive: true });
    window.addEventListener("scroll", updateScrollCamera, { passive: true });
    document.addEventListener("visibilitychange", () => {
      pageVisible = !document.hidden;
      if (pageVisible) {
        clock.getDelta();
        requestRender();
      } else if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
        frameRequested = false;
      }
    });

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver((entries) => {
        sceneVisible = entries.some((entry) => entry.isIntersecting);
        if (sceneVisible) requestRender();
      }, { threshold: 0.01 });
      observer.observe(stage);
    }

    resizeRenderer();
    updateScrollCamera();
    if (!prefersReducedMotion) requestRender();
    else renderer.render(scene, camera);
  } catch (error) {
    console.warn("LEVELUP 3D scene initialization failed.", error);
    setFallback();
  }
}
