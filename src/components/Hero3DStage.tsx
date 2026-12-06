import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Layers, RotateCcw } from "lucide-react";

interface Hero3DStageProps {
  theme: "light" | "dark";
}

function createSheetTexture(variant: "top" | "mid" | "back"): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  // Paper stock background
  ctx.fillStyle = variant === "top" ? "#fcfcfd" : variant === "mid" ? "#f4f6fa" : "#eef2f7";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Margin vertical line
  ctx.strokeStyle = "rgba(239, 68, 68, 0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(104, 0);
  ctx.lineTo(104, canvas.height);
  ctx.stroke();

  // Horizontal ruled lines
  ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
  ctx.lineWidth = 1.5;
  for (let y = 136; y < 960; y += 44) {
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(728, y);
    ctx.stroke();
  }

  // Header strip
  ctx.fillStyle = "#0f172a";
  ctx.font = "700 26px system-ui, sans-serif";
  ctx.fillText(
    variant === "top"
      ? "Aarav Sharma  ·  Roll CS-204"
      : variant === "mid"
      ? "Answer Sheet — Page 2 (Q3, Q1)"
      : "Rubric Key & Verification Sheet",
    48,
    72
  );

  ctx.fillStyle = "#475569";
  ctx.font = "500 18px monospace";
  ctx.fillText(
    variant === "top"
      ? "Physics & Photosynthesis Booklet  ·  Best 2 of 3"
      : variant === "mid"
      ? "Out-of-order question mapping active"
      : "Criterion Breakdown & Evidence Quotes",
    48,
    106
  );

  if (variant === "top") {
    // Score badge drawn cleanly on sheet
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 4;
    ctx.strokeRect(540, 40, 180, 68);
    ctx.fillStyle = "#0284c7";
    ctx.font = "700 30px monospace";
    ctx.fillText("18.5 / 20", 560, 84);

    // Handwritten-style ink lines
    const writeLine = (y: number, text: string, color = "#1e293b") => {
      ctx.fillStyle = color;
      ctx.font = "italic 600 22px Georgia, serif";
      ctx.fillText(text, 124, y);
    };

    writeLine(172, "Q1. Photosynthesis converts light energy into chemical");
    writeLine(216, "    energy inside leaf chloroplasts:");
    writeLine(260, "    6CO2 + 6H2O + sunlight -> C6H12O6 + 6O2", "#0f766e");

    // Emerald checkmark & partial mark note
    ctx.strokeStyle = "#059669";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(56, 244);
    ctx.lineTo(70, 260);
    ctx.lineTo(94, 228);
    ctx.stroke();
    ctx.fillStyle = "#059669";
    ctx.font = "700 18px monospace";
    ctx.fillText("+4/4", 44, 294);

    writeLine(348, "Q3 (Attempted before Q2): Light-dependent reactions");
    writeLine(392, "    occur on thylakoid membranes, splitting H2O and");
    writeLine(436, "    generating ATP + NADPH for the Calvin cycle.");

    ctx.strokeStyle = "#059669";
    ctx.beginPath();
    ctx.moveTo(56, 376);
    ctx.lineTo(70, 392);
    ctx.lineTo(94, 360);
    ctx.stroke();
    ctx.fillStyle = "#059669";
    ctx.fillText("+4.5/5", 34, 428);

    // Drawn schematic diagram box (chloroplast / wave diagram)
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(130, 488, 430, 190);
    ctx.fillStyle = "#0284c7";
    ctx.font = "600 16px monospace";
    ctx.fillText("THYLAKOID + STROMA DIAGRAM", 150, 518);

    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(270, 594, 90, 52, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "#059669";
    ctx.beginPath();
    ctx.moveTo(395, 560);
    ctx.lineTo(520, 560);
    ctx.lineTo(506, 548);
    ctx.moveTo(520, 560);
    ctx.lineTo(506, 572);
    ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.font = "500 16px Georgia, serif";
    ctx.fillText("ATP & NADPH -> Calvin Cycle", 374, 622);

    // Evidence highlight strip
    ctx.fillStyle = "rgba(14, 165, 233, 0.14)";
    ctx.fillRect(120, 718, 570, 86);
    ctx.fillStyle = "#0369a1";
    ctx.font = "600 18px monospace";
    ctx.fillText("EVIDENCE MATCHED · BALANCED EQUATION + DIAGRAM", 136, 752);
    ctx.fillStyle = "#334155";
    ctx.font = "500 17px system-ui, sans-serif";
    ctx.fillText("No missing SI coefficients; Calvin cycle role explained.", 136, 784);
  } else if (variant === "mid") {
    ctx.fillStyle = "#334155";
    ctx.font = "italic 600 22px Georgia, serif";
    ctx.fillText("Q2. Rate-limiting factors: light intensity,", 124, 172);
    ctx.fillText("    carbon dioxide concentration & temperature.", 124, 216);
    ctx.fillStyle = "#0284c7";
    ctx.font = "700 20px monospace";
    ctx.fillText("Best 2 of 3 applied  ·  Auto-ranked", 124, 304);
  } else {
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 22px monospace";
    ctx.fillText("01. Balanced Chemical Equation   4.0 / 4.0", 124, 174);
    ctx.fillText("02. Thylakoid + Stroma Pathway   4.5 / 5.0", 124, 224);
    ctx.fillText("03. Diagram & Labeling           5.0 / 5.0", 124, 274);
    ctx.fillText("04. Limiting Factors Analysis    5.0 / 5.0", 124, 324);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  grad.addColorStop(0, "rgba(2, 6, 23, 0.45)");
  grad.addColorStop(0.55, "rgba(2, 6, 23, 0.16)");
  grad.addColorStop(1, "rgba(2, 6, 23, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function Hero3DStage({ theme }: Hero3DStageProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [exploded, setExploded] = useState(false);
  const [webglReady, setWebglReady] = useState(true);

  const explodedRef = useRef(exploded);
  explodedRef.current = exploded;

  const themeRef = useRef(theme);
  themeRef.current = theme;

  const resetSignalRef = useRef(0);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL guard
    let isSoftwareGl = false;
    try {
      const probe = document.createElement("canvas").getContext("webgl2");
      if (!probe) {
        setWebglReady(false);
        return;
      }
      const ext = probe.getExtension("WEBGL_debug_renderer_info");
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param) || "");
      probe.getExtension("WEBGL_lose_context")?.loseContext();
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      setWebglReady(false);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglReady(false);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 440;
    renderer.setSize(width, height);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgLight = new THREE.Color(0xf1f5f9);
    const bgDark = new THREE.Color(0x09101f);
    scene.background = themeRef.current === "dark" ? bgDark.clone() : bgLight.clone();
    scene.fog = new THREE.FogExp2(
      themeRef.current === "dark" ? 0x09101f : 0xf1f5f9,
      0.032
    );

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(0.35, 3.2, 6.1);
    camera.lookAt(0, 0.15, 0);

    // Three-point studio lighting + warm/cool contrast
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.85);
    keyLight.position.set(4.5, 6.5, 5.0);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      const d = 4;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-4.5, 3.2, -3.5);
    scene.add(rimLight);

    // Composite 3D Subject Group
    const assembly = new THREE.Group();
    assembly.position.set(0, 0.12, 0);
    scene.add(assembly);

    const disposables: Array<{ dispose: () => void }> = [envTexture];
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 1. Beveled Anodized Aluminum Clipboard Base (ExtrudeGeometry)
    const boardShape = new THREE.Shape();
    const bw = 2.55;
    const bh = 3.35;
    const br = 0.14;
    boardShape.moveTo(-bw / 2 + br, -bh / 2);
    boardShape.lineTo(bw / 2 - br, -bh / 2);
    boardShape.quadraticCurveTo(bw / 2, -bh / 2, bw / 2, -bh / 2 + br);
    boardShape.lineTo(bw / 2, bh / 2 - br);
    boardShape.quadraticCurveTo(bw / 2, bh / 2, bw / 2 - br, bh / 2);
    boardShape.lineTo(-bw / 2 + br, bh / 2);
    boardShape.quadraticCurveTo(-bw / 2, bh / 2, -bw / 2, bh / 2 - br);
    boardShape.lineTo(-bw / 2, -bh / 2 + br);
    boardShape.quadraticCurveTo(-bw / 2, -bh / 2, -bw / 2 + br, -bh / 2);

    const boardGeo = new THREE.ExtrudeGeometry(boardShape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 3,
    });
    boardGeo.center();
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.65,
      roughness: 0.34,
    });
    const boardMesh = new THREE.Mesh(boardGeo, boardMat);
    boardMesh.rotation.x = -Math.PI / 2;
    boardMesh.position.y = -0.18;
    boardMesh.castShadow = !isSoftwareGl;
    boardMesh.receiveShadow = !isSoftwareGl;
    assembly.add(boardMesh);
    disposables.push(boardGeo, boardMat);

    // 2. Top Brushed Metallic Binder Clip Bar
    const clipGeo = new THREE.BoxGeometry(1.15, 0.08, 0.24);
    const clipMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.9,
      roughness: 0.18,
    });
    const clipMesh = new THREE.Mesh(clipGeo, clipMat);
    clipMesh.position.set(0, 0.16, -1.48);
    clipMesh.castShadow = !isSoftwareGl;
    assembly.add(clipMesh);
    disposables.push(clipGeo, clipMat);

    // Clip Accent Hinge Pin
    const pinGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.24, 16);
    const pinMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      metalness: 0.85,
      roughness: 0.2,
    });
    const pinMesh = new THREE.Mesh(pinGeo, pinMat);
    pinMesh.rotation.z = Math.PI / 2;
    pinMesh.position.set(0, 0.21, -1.48);
    assembly.add(pinMesh);
    disposables.push(pinGeo, pinMat);

    // 3. Three Stacked Exam Pages with procedural textures
    const pageGeo = new THREE.BoxGeometry(2.22, 0.018, 2.95);
    disposables.push(pageGeo);

    const makePage = (variant: "back" | "mid" | "top", baseY: number) => {
      const tex = createSheetTexture(variant);
      tex.anisotropy = maxAniso;
      const sideMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.85,
        metalness: 0.0,
      });
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.72,
        metalness: 0.02,
      });
      const mesh = new THREE.Mesh(pageGeo, [
        sideMat,
        sideMat,
        faceMat,
        sideMat,
        sideMat,
        sideMat,
      ]);
      mesh.position.y = baseY;
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = !isSoftwareGl;
      assembly.add(mesh);
      disposables.push(tex, sideMat, faceMat);
      return mesh;
    };

    const backPage = makePage("back", -0.08);
    const midPage = makePage("mid", -0.02);
    const topPage = makePage("top", 0.05);

    // 4. Optical Grading Scanner Bar (glides over the top sheet)
    const scannerGroup = new THREE.Group();
    const scannerBodyGeo = new THREE.BoxGeometry(2.42, 0.065, 0.18);
    const scannerBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      metalness: 0.15,
      roughness: 0.14,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.82,
    });
    const scannerBody = new THREE.Mesh(scannerBodyGeo, scannerBodyMat);
    scannerGroup.add(scannerBody);

    const scannerLaserGeo = new THREE.BoxGeometry(2.24, 0.012, 0.035);
    const scannerLaserMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const scannerLaser = new THREE.Mesh(scannerLaserGeo, scannerLaserMat);
    scannerLaser.position.y = -0.035;
    scannerGroup.add(scannerLaser);

    scannerGroup.position.set(0, 0.24, -0.35);
    assembly.add(scannerGroup);
    disposables.push(scannerBodyGeo, scannerBodyMat, scannerLaserGeo, scannerLaserMat);

    // 5. Floating Score Calibration Ring (beside upper-right corner)
    const ringGroup = new THREE.Group();
    ringGroup.position.set(1.48, 0.42, -0.82);

    const outerRingGeo = new THREE.TorusGeometry(0.42, 0.045, 16, 48);
    const outerRingMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      metalness: 0.78,
      roughness: 0.22,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = Math.PI / 2.2;
    ringGroup.add(outerRing);

    const innerRingGeo = new THREE.TorusGeometry(0.3, 0.025, 12, 36);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.85,
      roughness: 0.18,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = Math.PI / 2.2;
    ringGroup.add(innerRing);

    assembly.add(ringGroup);
    disposables.push(outerRingGeo, outerRingMat, innerRingGeo, innerRingMat);

    // 6. Contact Shadow Ground Plane
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(5.6, 6.2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.85;
    scene.add(shadowPlane);
    disposables.push(shadowTex, shadowGeo, shadowMat);

    // Interactive pointer tilt + drag orbit
    let targetRotY = -0.28;
    let targetRotX = 0.14;
    let currentRotY = targetRotY;
    let currentRotX = targetRotX;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let lastResetSignal = resetSignalRef.current;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        targetRotY = THREE.MathUtils.clamp(targetRotY + dx * 0.008, -1.1, 0.85);
        targetRotX = THREE.MathUtils.clamp(targetRotX + dy * 0.006, -0.35, 0.55);
      } else if (rect.width > 0 && rect.height > 0) {
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        targetRotY = -0.26 + nx * 0.36;
        targetRotX = 0.14 + ny * 0.22;
      }
    };

    const onPointerUp = () => {
      dragging = false;
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    // ResizeObserver for crisp responsive sizing
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, entry.contentRect.width);
        const h = Math.max(200, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglReady(false);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      if (resetSignalRef.current !== lastResetSignal) {
        lastResetSignal = resetSignalRef.current;
        targetRotY = -0.28;
        targetRotX = 0.14;
      }

      // Sync theme background smoothly
      const targetBg = themeRef.current === "dark" ? bgDark : bgLight;
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(targetBg, 0.15);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(targetBg, 0.15);
      }

      // Damped rotation
      currentRotY = THREE.MathUtils.damp(currentRotY, targetRotY, 6, dt);
      currentRotX = THREE.MathUtils.damp(currentRotX, targetRotX, 6, dt);

      const floatY = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.4) * 0.045;
      assembly.rotation.y = currentRotY;
      assembly.rotation.x = currentRotX;
      assembly.position.y = 0.12 + floatY;

      // Exploded layers spring interpolation
      const isExp = explodedRef.current;
      boardMesh.position.y = THREE.MathUtils.damp(
        boardMesh.position.y,
        isExp ? -0.58 : -0.18,
        7,
        dt
      );
      backPage.position.y = THREE.MathUtils.damp(
        backPage.position.y,
        isExp ? -0.24 : -0.08,
        7,
        dt
      );
      midPage.position.y = THREE.MathUtils.damp(
        midPage.position.y,
        isExp ? 0.08 : -0.02,
        7,
        dt
      );
      midPage.rotation.y = THREE.MathUtils.damp(
        midPage.rotation.y,
        isExp ? -0.08 : 0.02,
        6,
        dt
      );
      topPage.position.y = THREE.MathUtils.damp(
        topPage.position.y,
        isExp ? 0.42 : 0.05,
        7,
        dt
      );
      topPage.rotation.y = THREE.MathUtils.damp(
        topPage.rotation.y,
        isExp ? 0.05 : -0.015,
        6,
        dt
      );
      clipMesh.position.y = THREE.MathUtils.damp(
        clipMesh.position.y,
        isExp ? 0.56 : 0.16,
        7,
        dt
      );
      pinMesh.position.y = clipMesh.position.y + 0.05;

      // Scanner glide along Z over the top paper
      const scanZ = prefersReducedMotion ? -0.2 : Math.sin(elapsed * 1.15) * 0.92;
      scannerGroup.position.z = scanZ;
      scannerGroup.position.y = THREE.MathUtils.damp(
        scannerGroup.position.y,
        isExp ? 0.72 : 0.22,
        7,
        dt
      );

      // Calibration ring rotation
      if (!prefersReducedMotion) {
        ringGroup.rotation.z += dt * 0.55;
        innerRing.rotation.z -= dt * 0.9;
      }
      ringGroup.position.y = THREE.MathUtils.damp(
        ringGroup.position.y,
        isExp ? 0.85 : 0.42,
        6,
        dt
      );

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      for (const d of disposables) {
        d.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-[380px] sm:h-[440px] lg:h-full min-h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#09101f] overflow-hidden studio-card-3d">
      {webglReady ? (
        <div
          ref={mountRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          aria-label="Interactive 3D stacked exam booklet and optical rubric scanner"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-dot-grid">
          <div className="w-56 h-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-5 text-left space-y-3 rotate-[-3deg]">
            <div className="flex items-center justify-between text-xs font-mono-tabular font-bold text-sky-600 dark:text-sky-400">
              <span>Q1 — Q3 BOOKLET</span>
              <span>18.5 / 20</span>
            </div>
            <div className="h-px bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <p>01. Balanced equation verified (+4/4)</p>
              <p>02. Thylakoid + stroma pathway (+4.5/5)</p>
              <p>03. Best 2 of 3 attempt rule applied</p>
            </div>
          </div>
        </div>
      )}

      {/* Compact Bottom Dock (solid/alpha surface, zero backdrop-filter over WebGL) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-lg">
        <button
          type="button"
          onClick={() => setExploded((v) => !v)}
          className={`h-8 px-3 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            exploded
              ? "bg-sky-600 text-white"
              : "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          {exploded ? "Stack Pages" : "Explode 3D Layers"}
        </button>
        <button
          type="button"
          onClick={() => {
            resetSignalRef.current += 1;
            setExploded(false);
          }}
          aria-label="Reset 3D view"
          className="h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>
    </div>
  );
}
