import { useEffect, useRef, useState } from 'react';
import { RefreshCw, RotateCcw, Sparkles } from 'lucide-react';

export default function Satellite3DView({ categoryTag, name, isDark }) {
  const canvasRef = useRef(null);
  const [isTumbling, setIsTumbling] = useState(() => {
    return categoryTag === 'Spent rocket stage' || categoryTag === 'Debris';
  });
  const [flashIntensity, setFlashIntensity] = useState(0);

  const rotXRef = useRef(0.4);
  const rotYRef = useRef(0.6);
  const rotZRef = useRef(0);
  const isDraggingRef = useRef(false);
  const previousMouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;

    let width = (canvas.width = canvas.clientWidth * window.devicePixelRatio || 300);
    let height = (canvas.height = canvas.clientHeight * window.devicePixelRatio || 200);

    const isRocketStage = categoryTag === 'Spent rocket stage' || categoryTag === 'Debris';
    const isSpaceStation = categoryTag === 'Space station';

    const project = (x, y, z, rx, ry, rz) => {
      let cosX = Math.cos(rx), sinX = Math.sin(rx);
      let cosY = Math.cos(ry), sinY = Math.sin(ry);
      let cosZ = Math.cos(rz), sinZ = Math.sin(rz);

      let y1 = y * cosX - z * sinX;
      let z1 = y * sinX + z * cosX;

      let x2 = x * cosY + z1 * sinY;
      let z2 = -x * sinY + z1 * cosY;

      let x3 = x2 * cosZ - y1 * sinZ;
      let y3 = x2 * sinZ + y1 * cosZ;

      const fov = 350;
      const scale = fov / (fov + z2 + 250);
      return {
        x: width / 2 + x3 * scale,
        y: height / 2 + y3 * scale,
        z: z2,
        scale
      };
    };

    let nodes = [];
    let edges = [];

    if (isRocketStage) {
      const radius = 24;
      const h = 70;
      const segments = 8;
      nodes = [];
      edges = [];

      for (let i = 0; i < segments; i++) {
        const angle = (i / segments) * Math.PI * 2;
        const cx = Math.cos(angle) * radius;
        const cz = Math.sin(angle) * radius;
        nodes.push({ x: cx, y: -h / 2, z: cz });
        nodes.push({ x: cx, y: h / 2, z: cz });
      }

      for (let i = 0; i < segments; i++) {
        const topCurrent = i * 2;
        const bottomCurrent = i * 2 + 1;
        const topNext = ((i + 1) % segments) * 2;
        const bottomNext = ((i + 1) % segments) * 2 + 1;

        edges.push([topCurrent, bottomCurrent]);
        edges.push([topCurrent, topNext]);
        edges.push([bottomCurrent, bottomNext]);
      }

      nodes.push({ x: 0, y: h / 2 + 15, z: 0 });
      const nozzleTipIdx = nodes.length - 1;
      for (let i = 0; i < segments; i++) {
        edges.push([i * 2 + 1, nozzleTipIdx]);
      }
    } else if (isSpaceStation) {
      nodes = [
        { x: -80, y: 0, z: 0 }, { x: 80, y: 0, z: 0 },
        { x: -80, y: -45, z: 0 }, { x: -80, y: 45, z: 0 },
        { x: 80, y: -45, z: 0 }, { x: 80, y: 45, z: 0 },
        { x: -20, y: -18, z: -18 }, { x: 20, y: -18, z: -18 },
        { x: 20, y: 18, z: -18 }, { x: -20, y: 18, z: -18 },
        { x: -20, y: -18, z: 18 }, { x: 20, y: -18, z: 18 },
        { x: 20, y: 18, z: 18 }, { x: -20, y: 18, z: 18 }
      ];

      edges = [
        [0, 1], [0, 2], [0, 3], [1, 4], [1, 5],
        [6, 7], [7, 8], [8, 9], [9, 6],
        [10, 11], [11, 12], [12, 13], [13, 10],
        [6, 10], [7, 11], [8, 12], [9, 13]
      ];
    } else {
      nodes = [
        { x: -25, y: -18, z: -18 }, { x: 25, y: -18, z: -18 },
        { x: 25, y: 18, z: -18 }, { x: -25, y: 18, z: -18 },
        { x: -25, y: -18, z: 18 }, { x: 25, y: -18, z: 18 },
        { x: 25, y: 18, z: 18 }, { x: -25, y: 18, z: 18 },
        { x: -90, y: 0, z: 0 }, { x: -25, y: 0, z: 0 },
        { x: 25, y: 0, z: 0 }, { x: 90, y: 0, z: 0 }
      ];

      edges = [
        [0, 1], [1, 2], [2, 3], [3, 0],
        [4, 5], [5, 6], [6, 7], [7, 4],
        [0, 4], [1, 5], [2, 6], [3, 7],
        [8, 9], [10, 11]
      ];
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      if (isTumbling && !isDraggingRef.current) {
        rotXRef.current += 0.015;
        rotYRef.current += 0.022;
        rotZRef.current += 0.008;

        const alignment = Math.sin(rotXRef.current * 2) * Math.cos(rotYRef.current * 1.5);
        if (alignment > 0.85) {
          setFlashIntensity(Math.min(1, (alignment - 0.85) * 6.6));
        } else {
          setFlashIntensity(0);
        }
      } else if (!isDraggingRef.current) {
        rotYRef.current += 0.005;
        setFlashIntensity(0);
      }

      const projected = nodes.map(n => project(n.x, n.y, n.z, rotXRef.current, rotYRef.current, rotZRef.current));

      ctx.lineWidth = 1.5;
      ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.7)' : 'rgba(2, 132, 199, 0.8)';
      ctx.fillStyle = isDark ? '#ffffff' : '#000000';

      edges.forEach(([i, j]) => {
        const p1 = projected[i];
        const p2 = projected[j];
        if (p1 && p2) {
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      });

      projected.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, 2.5 * p.scale), 0, Math.PI * 2);
        ctx.fill();
      });

      if (flashIntensity > 0) {
        const glow = ctx.createRadialGradient(width / 2, height / 2, 5, width / 2, height / 2, 80);
        glow.addColorStop(0, `rgba(255, 255, 255, ${flashIntensity * 0.9})`);
        glow.addColorStop(0.5, `rgba(56, 189, 248, ${flashIntensity * 0.5})`);
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, 80, 0, Math.PI * 2);
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [categoryTag, isTumbling, isDark]);

  const handleMouseDown = (e) => {
    isDraggingRef.current = true;
    previousMouseRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e) => {
    if (!isDraggingRef.current) return;
    const deltaX = e.clientX - previousMouseRef.current.x;
    const deltaY = e.clientY - previousMouseRef.current.y;

    rotYRef.current += deltaX * 0.01;
    rotXRef.current += deltaY * 0.01;

    previousMouseRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const handleTouchStart = (e) => {
    if (e.touches.length === 1) {
      isDraggingRef.current = true;
      previousMouseRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  };

  const handleTouchMove = (e) => {
    if (!isDraggingRef.current || e.touches.length !== 1) return;
    const deltaX = e.touches[0].clientX - previousMouseRef.current.x;
    const deltaY = e.touches[0].clientY - previousMouseRef.current.y;

    rotYRef.current += deltaX * 0.01;
    rotXRef.current += deltaY * 0.01;

    previousMouseRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = () => {
    isDraggingRef.current = false;
  };

  return (
    <div className={`relative w-full p-4 rounded-xl flex flex-col items-center select-none overflow-hidden transition-colors ${
      isDark ? 'bg-black/40 border border-white/10' : 'bg-white/40 border border-black/10'
    }`}>
      <div className="w-full flex items-center justify-between text-xs font-mono mb-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-sky-400" />
          <span className="font-bold">simulated 3d attitude:</span>
          <span className="opacity-70">{isTumbling ? 'chaotic tumble' : 'nadir-stabilized'}</span>
        </div>

        <button
          onClick={() => setIsTumbling(!isTumbling)}
          className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1.5 ${
            isTumbling
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
          }`}
          title="toggle tumble physics mode"
        >
          <RefreshCw className={`w-3 h-3 ${isTumbling ? 'animate-spin' : ''}`} />
          <span>{isTumbling ? 'tumble: on' : 'nadir: locked'}</span>
        </button>
      </div>

      <div 
        className="relative w-full h-[180px] sm:h-[200px] cursor-grab active:cursor-grabbing touch-none"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <canvas ref={canvasRef} className="w-full h-full" />

        {flashIntensity > 0 && (
          <div className="absolute top-2 right-2 text-[10px] font-mono font-bold text-amber-400 bg-black/60 px-2 py-0.5 rounded backdrop-blur-sm animate-pulse">
            ⚡ specular reflection flash!
          </div>
        )}

        <div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-mono opacity-50 pointer-events-none">
          drag to rotate 3d chassis
        </div>
      </div>
    </div>
  );
}
