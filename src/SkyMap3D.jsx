import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Compass, Smartphone, ArrowUp, Sparkles } from 'lucide-react';
import { BRIGHT_STARS, getStarHorizontalCoords } from './brightStars';

function getAdaptiveFOV(aspect) {
  if (!aspect || isNaN(aspect) || aspect <= 0) return 65;
  const halfHorizontalRad = (65 * Math.PI / 180) / 2;
  const verticalRad = 2 * Math.atan(Math.tan(halfHorizontalRad) / aspect);
  const verticalFovDeg = verticalRad * (180 / Math.PI);
  return Math.min(135, Math.max(30, verticalFovDeg));
}

function azElTo3D(azimuthDeg, elevationDeg, radius = 50) {
  const safeEl = Math.max(-90, Math.min(90, elevationDeg));
  const azRad = (azimuthDeg - 90) * (Math.PI / 180);
  const elRad = safeEl * (Math.PI / 180);

  const x = radius * Math.cos(elRad) * Math.cos(azRad);
  const y = radius * Math.sin(elRad);
  const z = radius * Math.cos(elRad) * Math.sin(azRad);

  return new THREE.Vector3(x, y, z);
}

function getCardinalDirection(azimuth) {
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = Math.round(((azimuth % 360) / 22.5)) % 16;
  return directions[(index + 16) % 16];
}

function createSatelliteGeometry(categoryTag) {
  const group = new THREE.Group();
  const isRocketStage = categoryTag === 'Spent rocket stage' || categoryTag === 'Debris';
  const isSpaceStation = categoryTag === 'Space station';

  if (isRocketStage) {
    const bodyGeo = new THREE.CylinderGeometry(1.5, 1.8, 8, 12);
    const bodyMat = new THREE.MeshBasicMaterial({ color: 0xd4d4d4 });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    group.add(bodyMesh);

    const coneGeo = new THREE.ConeGeometry(1.5, 3, 12);
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xa3a3a3 });
    const coneMesh = new THREE.Mesh(coneGeo, coneMat);
    coneMesh.position.y = 5.5;
    group.add(coneMesh);

    const nozzleGeo = new THREE.CylinderGeometry(1.2, 0.8, 1.5, 10);
    const nozzleMat = new THREE.MeshBasicMaterial({ color: 0x404040 });
    const nozzleMesh = new THREE.Mesh(nozzleGeo, nozzleMat);
    nozzleMesh.position.y = -4.55;
    group.add(nozzleMesh);
  } else if (isSpaceStation) {
    const coreGeo = new THREE.CylinderGeometry(1.6, 1.6, 10, 12);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xf5f5f5 });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.rotation.z = Math.PI / 2;
    group.add(coreMesh);

    const modGeo = new THREE.CylinderGeometry(1.4, 1.4, 6, 12);
    const modMesh = new THREE.Mesh(modGeo, coreMat);
    group.add(modMesh);

    const trussGeo = new THREE.BoxGeometry(22, 0.6, 0.6);
    const trussMat = new THREE.MeshBasicMaterial({ color: 0x737373 });
    const trussMesh = new THREE.Mesh(trussGeo, trussMat);
    group.add(trussMesh);

    const panelGeo = new THREE.BoxGeometry(7, 0.1, 14);
    const panelMat = new THREE.MeshBasicMaterial({ color: 0x0284c7 });

    const panelLeft = new THREE.Mesh(panelGeo, panelMat);
    panelLeft.position.x = -11;
    group.add(panelLeft);

    const panelRight = new THREE.Mesh(panelGeo, panelMat);
    panelRight.position.x = 11;
    group.add(panelRight);
  } else {
    const bodyGeo = new THREE.BoxGeometry(3, 2.5, 2.5);
    const bodyMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    group.add(bodyMesh);

    const panelGeo = new THREE.BoxGeometry(14, 0.2, 3);
    const panelMat = new THREE.MeshBasicMaterial({ color: 0x0284c7 });
    const panelMesh = new THREE.Mesh(panelGeo, panelMat);
    group.add(panelMesh);
  }

  return group;
}

function createCircularStarTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.4, 'rgba(255, 255, 255, 0.8)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(16, 16, 16, 0, Math.PI * 2);
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

export default function SkyMap3D({ flare, isDark, activeHeading, devicePitch, categoryTag, rawSensors, isDimmed, observerLat, observerLng }) {
  const mountRef = useRef(null);

  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const satMeshRef = useRef(null);
  const domeGroupRef = useRef(null);
  const animFrameIdRef = useRef(null);

  const isDraggingRef = useRef(false);
  const previousMouseRef = useRef({ x: 0, y: 0 });
  const cameraRotRef = useRef({ yaw: 0, pitch: 0 });
  const activeHeadingRef = useRef(activeHeading);
  const devicePitchRef = useRef(devicePitch);

  useEffect(() => {
    activeHeadingRef.current = activeHeading;
  }, [activeHeading]);

  useEffect(() => {
    devicePitchRef.current = devicePitch;
  }, [devicePitch]);

  useEffect(() => {
    const container = mountRef.current;
    if (container && rendererRef.current && cameraRef.current) {
      const updateSize = () => {
        const w = isDimmed ? window.innerWidth : (container.clientWidth || 340);
        const h = isDimmed ? window.innerHeight : (container.clientHeight || 340);
        const aspect = w / h;
        cameraRef.current.aspect = aspect;
        cameraRef.current.fov = getAdaptiveFOV(aspect);

        cameraRef.current.updateProjectionMatrix();
        rendererRef.current.setSize(w, h);
        if (rendererRef.current.domElement) {
          rendererRef.current.domElement.style.width = isDimmed ? '100vw' : '100%';
          rendererRef.current.domElement.style.height = isDimmed ? '100vh' : '100%';
        }
      };
      updateSize();
      const t1 = setTimeout(updateSize, 50);
      const t2 = setTimeout(updateSize, 250);
      const t3 = setTimeout(updateSize, 600);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    }
  }, [isDimmed]);

  const pathPoints = flare.pathPoints || [];
  const isTumbling = categoryTag === 'Spent rocket stage' || categoryTag === 'Debris';

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 340;
    const height = container.clientHeight || 340;
    const aspect = width / height;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(getAdaptiveFOV(aspect), aspect, 0.1, 1000);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    rendererRef.current = renderer;

    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0x38bdf8, 2.0);
    dirLight.position.set(50, 80, 50);
    scene.add(dirLight);

    const domeGroup = new THREE.Group();
    domeGroupRef.current = domeGroup;
    scene.add(domeGroup);

    const radius = 50;

    // Real Astronomical Starfield (Yale Bright Star Catalog)
    const starCount = BRIGHT_STARS.length;
    const starPositions = new Float32Array(starCount * 3);
    const passDate = flare?.time ? new Date(flare.time) : new Date();
    const lat = observerLat !== undefined ? observerLat : 45.0;
    const lng = observerLng !== undefined ? observerLng : 10.0;

    for (let s = 0; s < starCount; s++) {
      const star = BRIGHT_STARS[s];
      const horiz = getStarHorizontalCoords(star, lat, lng, passDate);
      const pos = azElTo3D(horiz.az, horiz.el, radius + 25);

      starPositions[s * 3] = pos.x;
      starPositions[s * 3 + 1] = pos.y;
      starPositions[s * 3 + 2] = pos.z;
    }

    const starsGeo = new THREE.BufferGeometry();
    starsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starTexture = createCircularStarTexture();
    const starsMat = new THREE.PointsMaterial({
      map: starTexture,
      color: isDark ? 0xffffff : 0x94a3b8,
      size: isDark ? 2.2 : 1.6,
      transparent: true,
      opacity: isDark ? 0.95 : 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });
    const starPoints = new THREE.Points(starsGeo, starsMat);
    domeGroup.add(starPoints);

    const latAngles = [-75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75];
    latAngles.forEach(lat => {
      const ringGeo = new THREE.BufferGeometry();
      const points = [];
      for (let a = 0; a <= 360; a += 10) {
        points.push(azElTo3D(a, lat, radius));
      }
      ringGeo.setFromPoints(points);
      const ringMat = new THREE.LineBasicMaterial({
        color: lat === 0 ? (isDark ? 0x38bdf8 : 0x0284c7) : (isDark ? 0xffffff : 0x334155),
        transparent: true,
        opacity: lat === 0 ? 0.4 : 0.12
      });
      const ring = new THREE.Line(ringGeo, ringMat);
      domeGroup.add(ring);
    });

    const lonAngles = [0, 45, 90, 135, 180, 225, 270, 315];
    lonAngles.forEach(lon => {
      const arcGeo = new THREE.BufferGeometry();
      const points = [];
      for (let el = -90; el <= 90; el += 10) {
        points.push(azElTo3D(lon, el, radius));
      }
      arcGeo.setFromPoints(points);
      const arcMat = new THREE.LineBasicMaterial({
        color: isDark ? 0xffffff : 0x334155,
        transparent: true,
        opacity: 0.12
      });
      const arc = new THREE.Line(arcGeo, arcMat);
      domeGroup.add(arc);
    });

    const domeGeo = new THREE.SphereGeometry(radius, 20, 16, 0, Math.PI * 2, 0, Math.PI);
    const domeMat = new THREE.MeshBasicMaterial({
      color: isDark ? 0x0284c7 : 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide
    });
    const domeMesh = new THREE.Mesh(domeGeo, domeMat);
    domeGroup.add(domeMesh);

    const cardDirs = [
      { text: 'N', az: 0 },
      { text: 'E', az: 90 },
      { text: 'S', az: 180 },
      { text: 'W', az: 270 }
    ];

    cardDirs.forEach(cd => {
      const pos = azElTo3D(cd.az, 4, radius - 3);
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = isDark ? '#ffffff' : '#000000';
      ctx.font = 'Bold 38px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cd.text, 32, 32);

      const texture = new THREE.CanvasTexture(canvas);
      const spriteMat = new THREE.SpriteMaterial({ map: texture, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.copy(pos);
      sprite.scale.set(7, 7, 1);
      domeGroup.add(sprite);
    });

    if (pathPoints.length >= 2) {
      const curvePoints = pathPoints.map(p => azElTo3D(Number(p.azimuth), Number(p.elevation), radius - 2));
      const curve = new THREE.CatmullRomCurve3(curvePoints);
      const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.35, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: isDark ? 0xe2e8f0 : 0x334155,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      domeGroup.add(tubeMesh);
    }

    const satGroup = createSatelliteGeometry(categoryTag);
    satMeshRef.current = satGroup;
    domeGroup.add(satGroup);

    const peakPos = azElTo3D(Number(flare.azimuth), Number(flare.elevation), radius - 2);

    const peakMeshGeo = new THREE.SphereGeometry(1.2, 10, 10);
    const peakMeshMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.95
    });
    const peakMesh = new THREE.Mesh(peakMeshGeo, peakMeshMat);
    peakMesh.position.copy(peakPos);
    domeGroup.add(peakMesh);

    const peakCanvas = document.createElement('canvas');
    peakCanvas.width = 384;
    peakCanvas.height = 64;
    const peakCtx = peakCanvas.getContext('2d');
    peakCtx.fillStyle = '#fbbf24';
    peakCtx.font = 'Bold 28px monospace';
    peakCtx.textAlign = 'center';
    peakCtx.textBaseline = 'middle';
    peakCtx.fillText('✨ peak flare', 192, 32);
    const peakTexture = new THREE.CanvasTexture(peakCanvas);
    const peakSpriteMat = new THREE.SpriteMaterial({ map: peakTexture, side: THREE.DoubleSide });
    const peakSprite = new THREE.Sprite(peakSpriteMat);
    peakSprite.position.copy(peakPos).add(new THREE.Vector3(0, 3.2, 0));
    peakSprite.scale.set(15, 2.5, 1);
    domeGroup.add(peakSprite);

    let currentHeadingLerp = activeHeadingRef.current !== null ? activeHeadingRef.current : 0;
    let currentPitchLerp = devicePitchRef.current !== null ? devicePitchRef.current : 25;

    const animate = (now) => {
      animFrameIdRef.current = requestAnimationFrame(animate);

      if (document.hidden) return; // Pause rendering when tab is hidden

      const targetHeading = activeHeadingRef.current !== null ? activeHeadingRef.current : 0;
      const targetPitch = devicePitchRef.current !== null ? devicePitchRef.current : 25;

      // Handle 360-degree heading wrap for lerp interpolation
      let hDiff = (targetHeading - currentHeadingLerp) % 360;
      if (hDiff < -180) hDiff += 360;
      if (hDiff > 180) hDiff -= 360;

      // Smooth 60 FPS / 120 FPS camera lerp interpolation
      currentHeadingLerp = (currentHeadingLerp + hDiff * 0.35 + 360) % 360;
      currentPitchLerp += (targetPitch - currentPitchLerp) * 0.35;
      
      const manualPitchDeg = cameraRotRef.current.pitch * (180 / Math.PI);
      const totalPitchDeg = Math.max(-85, Math.min(85, currentPitchLerp + manualPitchDeg));

      const realTimeOffsetSec = (Date.now() - flare.time) / 1000;

      if (cameraRef.current) {
        cameraRef.current.position.set(0, 0.1, 0);

        const pitchRad = (totalPitchDeg * Math.PI) / 180;
        const headingRad = (currentHeadingLerp * Math.PI) / 180 + cameraRotRef.current.yaw;

        const lookX = 100 * Math.cos(pitchRad) * Math.sin(headingRad);
        const lookY = 100 * Math.sin(pitchRad);
        const lookZ = -100 * Math.cos(pitchRad) * Math.cos(headingRad);

        cameraRef.current.lookAt(lookX, lookY, lookZ);
      }

      if (satMeshRef.current && pathPoints.length > 0) {
        let currentAz = Number(flare.azimuth);
        let currentEl = Number(flare.elevation);

        if (pathPoints.length >= 2) {
          let foundPair = false;

          for (let i = 0; i < pathPoints.length - 1; i++) {
            const t1 = pathPoints[i].timeOffsetSec !== undefined ? pathPoints[i].timeOffsetSec : (-240 + i * 20);
            const t2 = pathPoints[i + 1].timeOffsetSec !== undefined ? pathPoints[i + 1].timeOffsetSec : (-240 + (i + 1) * 20);

            if (realTimeOffsetSec >= t1 && realTimeOffsetSec <= t2) {
              const p1 = pathPoints[i];
              const p2 = pathPoints[i + 1];
              const span = t2 - t1 || 1;
              const frac = (realTimeOffsetSec - t1) / span;
              currentAz = Number(p1.azimuth) + frac * (Number(p2.azimuth) - Number(p1.azimuth));
              currentEl = Number(p1.elevation) + frac * (Number(p2.elevation) - Number(p1.elevation));
              foundPair = true;
              break;
            }
          }

          if (!foundPair) {
            const firstT = pathPoints[0].timeOffsetSec !== undefined ? pathPoints[0].timeOffsetSec : -240;
            if (realTimeOffsetSec < firstT) {
              currentAz = Number(pathPoints[0].azimuth);
              currentEl = Number(pathPoints[0].elevation);
            } else {
              const last = pathPoints[pathPoints.length - 1];
              currentAz = Number(last.azimuth);
              currentEl = Number(last.elevation);
            }
          }
        }

        const pos = azElTo3D(currentAz, currentEl, radius - 2);
        satMeshRef.current.position.copy(pos);

        if (isTumbling) {
          satMeshRef.current.rotation.x += 0.04;
          satMeshRef.current.rotation.y += 0.06;
        } else {
          satMeshRef.current.lookAt(0, 0, 0);
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      const aspect = w / h;
      cameraRef.current.aspect = aspect;
      cameraRef.current.fov = getAdaptiveFOV(aspect);
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
      if (rendererRef.current) {
        try {
          const gl = rendererRef.current.getContext();
          if (gl) {
            const loseExt = gl.getExtension('WEBGL_lose_context');
            if (loseExt && loseExt.loseContext) loseExt.loseContext();
          }
        } catch (e) {}
        rendererRef.current.dispose();
        if (rendererRef.current.domElement && rendererRef.current.domElement.parentNode) {
          rendererRef.current.domElement.parentNode.removeChild(rendererRef.current.domElement);
        }
        rendererRef.current = null;
      }
    };
  }, [flare, isDark, categoryTag]);

  const handleMouseDown = (e) => {
    isDraggingRef.current = true;
    previousMouseRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e) => {
    if (!isDraggingRef.current) return;
    const deltaX = e.clientX - previousMouseRef.current.x;
    const deltaY = e.clientY - previousMouseRef.current.y;

    cameraRotRef.current.yaw += deltaX * 0.008;
    cameraRotRef.current.pitch += deltaY * 0.005;
    cameraRotRef.current.pitch = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, cameraRotRef.current.pitch));

    previousMouseRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const azimuth = Number(flare.azimuth);
  const elevation = Number(flare.elevation);

  let currentHeading = activeHeading !== null ? activeHeading : 0;
  let currentPitchVal = devicePitch !== null ? devicePitch : 25;

  let azDiff = (azimuth - (currentHeading % 360) + 360) % 360;
  if (azDiff > 180) azDiff -= 360;
  const isAzAligned = Math.abs(azDiff) < 10;

  let pitchDiff = elevation - currentPitchVal;
  const isPitchAligned = Math.abs(pitchDiff) < 12;

  const isFull3DLocked = isAzAligned && isPitchAligned;

  const arrowAngleRad = Math.atan2(-pitchDiff, azDiff);
  const arrowAngleDeg = (arrowAngleRad * 180) / Math.PI + 90;

  return (
    <div className="flex flex-col items-center w-full select-none">
      <div 
        ref={mountRef}
        className={`transition-all duration-700 ${
          isDimmed
            ? 'fixed inset-0 z-40 w-screen h-screen bg-black flex flex-col items-center justify-center cursor-grab touch-none'
            : `relative w-full aspect-square max-w-[340px] sm:max-w-[360px] mx-auto rounded-2xl overflow-hidden cursor-grab active:cursor-grabbing touch-none transition-all duration-300 ${
                isFull3DLocked 
                  ? 'ring-2 ring-green-400 shadow-[inset_0_0_30px_rgba(74,222,128,0.35)]' 
                  : ''
              }`
        }`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >

        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-10">
          {!isFull3DLocked && (
            <div className="flex flex-col items-center gap-1">
              <div 
                className="p-2.5 rounded-full bg-sky-500/20 border border-sky-400/60 shadow-lg shadow-sky-500/30 transition-transform duration-300 flex items-center justify-center"
                style={{ transform: `rotate(${arrowAngleDeg}deg)` }}
              >
                <ArrowUp className="w-6 h-6 text-sky-400 animate-bounce" />
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-black/70 text-sky-300 font-bold backdrop-blur-sm">
                {Math.abs(azDiff) > 10 ? (azDiff > 0 ? 'turn right' : 'turn left') : (pitchDiff > 0 ? 'look up' : 'tilt down')}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className={`mt-2 px-2 py-1.5 text-xs font-mono text-center w-full flex flex-col gap-1 ${
        isFull3DLocked 
          ? 'text-green-300 animate-pulse font-bold' 
          : isDark 
            ? 'text-white' 
            : 'text-neutral-900'
      }`}>
        {isFull3DLocked ? (
          <div className="flex flex-col gap-0.5 items-center">
            <span className="text-xs font-extrabold text-green-300 flex items-center justify-center gap-1.5">
              <Smartphone className="w-4 h-4 text-green-300" />
              🎯 target locked! look straight ahead
            </span>
            <span className="text-xs text-green-400 font-semibold">
              <span className="opacity-50 font-normal">bearing:</span> {getCardinalDirection(azimuth)} ({azimuth}°) | <span className="opacity-50 font-normal">pitch:</span> {elevation}°
            </span>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-center gap-1.5 text-xs font-semibold tracking-wide">
              <Compass className="w-4 h-4 text-sky-400 shrink-0" />
              <span>
                <span className="opacity-50 font-normal">bearing:</span> face {getCardinalDirection(azimuth)} ({azimuth}°)
              </span>
            </div>

            <div className="flex items-center justify-center gap-1.5 text-xs font-medium opacity-90">
              <Smartphone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              {devicePitch !== null ? (
                <span>
                  <span className="opacity-50 font-normal">pitch:</span> {isPitchAligned ? `✓ aligned (${devicePitch}°)` : devicePitch < elevation ? `look up at ${Math.round(elevation)}°` : `tilt down to ${Math.round(elevation)}°`}
                </span>
              ) : (
                <span>
                  <span className="opacity-50 font-normal">pitch:</span> look up at {elevation}° above horizon
                </span>
              )}
            </div>

            {rawSensors && (
              <div className="mt-1 text-[10px] font-mono text-neutral-400 px-2 py-0.5 rounded bg-black/50 border border-white/10 flex items-center justify-center gap-2">
                <span>β: {rawSensors.beta}°</span>
                <span>γ: {rawSensors.gamma}°</span>
                <span>α: {rawSensors.alpha}°</span>
                <span className="text-emerald-400 font-bold">pitch: {devicePitch !== null ? `${devicePitch}°` : '--'}</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
