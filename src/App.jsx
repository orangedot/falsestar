import { useState, useEffect, useRef, Component } from 'react';
import * as satellite from 'satellite.js';
import * as SunCalc from 'suncalc';
import { motion, AnimatePresence } from 'framer-motion';
import { Share2, Compass, RefreshCw, Sun, Moon, Info, Navigation, ChevronLeft, ChevronRight, Database, Sparkles, SlidersHorizontal, Square, MapPin, ChevronDown, ChevronUp, Smartphone, X, ListFilter, Bell, Calendar, Box, Globe, ArrowUp, Target, Maximize2, Minimize2, Cloud } from 'lucide-react';
import Satellite3DView from './Satellite3DView';
import SkyMap3D from './SkyMap3D';

const safeStorage = {
  getItem: (key, fallback = null) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const val = window.localStorage.getItem(key);
        return val !== null ? val : fallback;
      }
    } catch (e) {}
    return fallback;
  },
  setItem: (key, value) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch (e) {}
  },
  removeItem: (key) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch (e) {}
  }
};

const FALLBACK_TLES = [
  {
    name: "ISS (Zarya)",
    noradId: "25544",
    line1: "1 25544U 98067A   24210.52044816  .00014605  00000+0  26135-3 0  9993",
    line2: "2 25544  51.6405 210.8256 0004735 241.6775 220.1704 15.49845704464161"
  },
  {
    name: "Tiangong (CSS)",
    noradId: "48274",
    line1: "1 48274U 21035A   24210.48512345  .00021000  00000+0  24000-3 0  9991",
    line2: "2 48274  41.4720 180.1234 0006200 120.4500 240.1200 15.61000000185000"
  },
  {
    name: "Hubble (HST)",
    noradId: "20580",
    line1: "1 20580U 90037B   24210.41234567  .00001200  00000+0  50000-4 0  9992",
    line2: "2 20580  28.4690 150.1234 0002800  90.1234 270.4321 15.09000000192000"
  },
  {
    name: "SL-14 R/B",
    noradId: "22672",
    line1: "1 22672U 93036B   24210.12345678  .00002000  00000+0  10000-3 0  9995",
    line2: "2 22672  82.5000 140.0000 0020000 150.0000 210.0000 14.4000000010100"
  },
  {
    name: "SL-8 R/B",
    noradId: "24809",
    line1: "1 24809U 97023B   24210.33445566  .00001500  00000+0  12000-3 0  9996",
    line2: "2 24809  74.0300 135.2000 0035000 110.0000 250.0000 14.2500000010200"
  },
  {
    name: "CZ-2D R/B",
    noradId: "38998",
    line1: "1 38998U 12064B   24210.55667788  .00002500  00000+0  18000-3 0  9997",
    line2: "2 38998  63.4500 160.1000 0018000 140.0000 220.0000 14.8500000010300"
  },
  {
    name: "Starlink-1007",
    noradId: "44713",
    line1: "1 44713U 19074A   24210.12345678  .00001000  00000+0  10000-4 0  9999",
    line2: "2 44713  53.0500 120.0000 0001000  90.0000 270.0000 15.0600000010000"
  },
  {
    name: "Starlink-3012",
    noradId: "51012",
    line1: "1 51012U 22001A   24210.22334455  .00001200  00000+0  11000-4 0  9998",
    line2: "2 51012  53.2000 115.4000 0001200  95.0000 265.0000 15.0650000010050"
  },
  {
    name: "ENVISAT",
    noradId: "27386",
    line1: "1 27386U 02009A   24210.88776655  .00000800  00000+0  80000-5 0  9994",
    line2: "2 27386  98.5400 175.2000 0001000  80.0000 280.0000 14.3800000010090"
  }
];

const DEFAULT_LOCATION = { lat: 39.4897, lng: 16.8153, name: "Pietrapaola, Italy" };

const slideVariants = {
  enter: (direction) => ({
    x: direction > 0 ? 60 : -60,
    opacity: 0
  }),
  center: {
    x: 0,
    opacity: 1
  },
  exit: (direction) => ({
    x: direction < 0 ? 60 : -60,
    opacity: 0
  })
};

function getHaversineDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function normalizeSatName(rawName) {
  const upper = rawName.toUpperCase();
  if (upper.includes('ISS') || upper.includes('ZARYA') || upper.includes('NAUKA') || upper.includes('KIBO')) {
    return 'ISS (Zarya)';
  }
  if (upper.includes('TIANGONG') || upper.includes('CSS')) {
    return 'Tiangong (CSS)';
  }
  return rawName.trim();
}

function deduplicateFlares(flaresList) {
  const sorted = [...flaresList].sort((a, b) => a.time - b.time);
  const result = [];

  for (const flare of sorted) {
    const normName = normalizeSatName(flare.name);
    flare.name = normName;

    const isDup = result.some(existing => {
      const existingNorm = normalizeSatName(existing.name);
      const timeDiff = Math.abs(existing.time - flare.time);
      return existingNorm === normName && timeDiff < 4 * 60 * 1000;
    });

    if (!isDup) {
      result.push(flare);
    }
  }

  return result;
}

function parseTLEText(text) {
  const lines = text.split('\n');
  const tles = [];
  for (let i = 0; i < lines.length; i += 3) {
    if (lines[i] && lines[i + 1] && lines[i + 2]) {
      const l1 = lines[i + 1].trim();
      const noradId = l1.substring(2, 7).trim();
      tles.push({
        name: normalizeSatName(lines[i]),
        noradId: noradId,
        line1: l1,
        line2: lines[i + 2].trim()
      });
    }
  }
  return tles;
}

function getSatCategoryTag(name) {
  if (!name) return '';
  const upper = String(name).toUpperCase();
  if (upper.includes('STARLINK')) {
    return 'Starlink';
  }
  if (upper.includes('CSS') || upper.includes('TIANGONG') || upper.includes('ISS')) {
    return 'Space station';
  }
  if (upper.includes('COSMOS') || upper.includes('INTERCOSMOS')) {
    return 'Reconnaissance satellite';
  }
  if (upper.includes('HST') || upper.includes('HUBBLE')) {
    return 'Space telescope';
  }
  if (upper.includes('ENVISAT') || upper.includes('RADARSAT') || upper.includes('ALOS')) {
    return 'Earth observation';
  }
  return 'Active payload';
}

const getCategoryTag = getSatCategoryTag;

function getVisibilityProbability(flare) {
  const elev = Number(flare.elevation) || 10;
  let baseProb = 50;
  if (elev >= 45) baseProb += 40;
  else if (elev >= 25) baseProb += 30;
  else if (elev >= 15) baseProb += 20;
  else baseProb += 10;

  const cat = getSatCategoryTag(flare.name);
  if (cat === 'Space station' || cat === 'Starlink') baseProb += 8;

  const finalPct = Math.min(98, Math.max(45, baseProb));
  let label = 'high';
  if (finalPct < 65) label = 'moderate';
  if (finalPct >= 85) label = 'excellent';
  return { pct: finalPct, label };
}

function getCardinalDirection(azimuth) {
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = Math.round(((azimuth % 360) / 22.5)) % 16;
  return directions[(index + 16) % 16];
}

function formatDateString(date) {
  return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatTimeString(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

function formatShortTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatCoord(dec, isLat) {
  const dir = isLat ? (dec >= 0 ? 'N' : 'S') : (dec >= 0 ? 'E' : 'W');
  return `${Math.abs(dec).toFixed(4)}° ${dir}`;
}

function azElToXY(azimuth, elevation, maxRadius = 82) {
  const cx = 100;
  const cy = 100;

  const angleRad = (azimuth - 90) * (Math.PI / 180);
  const distance = Math.max(0, ((90 - elevation) / 90) * maxRadius);

  return {
    x: cx + distance * Math.cos(angleRad),
    y: cy + distance * Math.sin(angleRad)
  };
}

function Background3DOrbits({ isDark }) {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0">
      <svg className="w-full h-full opacity-30" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="orbitGlow1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="orbitGlow2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0" />
            <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="earthGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0284c7" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="400" cy="300" r="240" fill="url(#earthGlow)" />

        <g transform="translate(400, 300) rotate(-25) scale(1, 0.35)">
          <ellipse cx="0" cy="0" rx="320" ry="320" fill="none" stroke="url(#orbitGlow1)" strokeWidth="2" strokeDasharray="8 6" className="animate-[spin_40s_linear_infinite]" />
          <circle cx="280" cy="150" r="4" fill="#38bdf8" className="animate-pulse" />
        </g>

        <g transform="translate(400, 300) rotate(35) scale(1, 0.45)">
          <ellipse cx="0" cy="0" rx="360" ry="360" fill="none" stroke="url(#orbitGlow2)" strokeWidth="2.5" strokeDasharray="12 8" className="animate-[spin_55s_linear_infinite_reverse]" />
          <circle cx="-250" cy="-200" r="5" fill="#4ade80" className="animate-pulse" />
        </g>

        <g transform="translate(400, 300) rotate(75) scale(1, 0.3)">
          <ellipse cx="0" cy="0" rx="390" ry="390" fill="none" stroke={isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.15)"} strokeWidth="1.5" strokeDasharray="4 4" />
        </g>

        <circle cx="120" cy="100" r="1.5" fill="#ffffff" opacity="0.6" />
        <circle cx="680" cy="140" r="2" fill="#ffffff" opacity="0.8" />
        <circle cx="220" cy="480" r="1.5" fill="#ffffff" opacity="0.5" />
        <circle cx="710" cy="420" r="2" fill="#ffffff" opacity="0.7" />
        <circle cx="340" cy="80" r="1" fill="#ffffff" opacity="0.4" />
      </svg>
    </div>
  );
}

function LiveCountdown({ targetTime, isDark }) {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const diffMs = targetTime - now;
  
  if (diffMs <= 0) {
    const elapsedSecs = Math.floor(Math.abs(diffMs) / 1000);
    return (
      <div className="flex items-center gap-1.5 text-xs font-mono font-semibold py-1.5 shrink-0 text-red-400">
        <span>passed +{elapsedSecs}s ago</span>
      </div>
    );
  }

  const totalSecs = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSecs / (3600 * 24));
  const hours = Math.floor((totalSecs % (3600 * 24)) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;

  const pad = (n) => String(n).padStart(2, '0');

  return (
    <div className="flex items-center gap-1.5 text-xs font-mono font-semibold py-1.5 shrink-0">
      <span>
        in {days > 0 && `${days}d `}{pad(hours)}h {pad(mins)}m {pad(secs)}s
      </span>
    </div>
  );
}

function SkyMap({ flare, azimuth, elevation, pathPoints, isDark, activeHeading, devicePitch, rawSensors }) {
  const cx = 100;
  const cy = 100;
  const maxRadius = 82;

  const [realtimePos, setRealtimePos] = useState({ azimuth, elevation });
  const lastPosRef = useRef({ azimuth, elevation });

  useEffect(() => {
    let timerId;
    const updatePosition = () => {
      if (flare && pathPoints && pathPoints.length >= 2) {
        const realTimeOffsetSec = (Date.now() - flare.time) / 1000;
        let currentAz = azimuth;
        let currentEl = elevation;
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

        const dz = Math.abs(currentAz - lastPosRef.current.azimuth);
        const de = Math.abs(currentEl - lastPosRef.current.elevation);
        if (dz >= 0.1 || de >= 0.1) {
          lastPosRef.current = { azimuth: currentAz, elevation: currentEl };
          setRealtimePos({ azimuth: currentAz, elevation: currentEl });
        }
      }
    };

    timerId = setInterval(updatePosition, 250);
    return () => clearInterval(timerId);
  }, [flare, azimuth, elevation, pathPoints]);

  const currentHeading = activeHeading !== null ? activeHeading : 0;
  const currentPitchVal = devicePitch !== null ? devicePitch : 25;
  
  const continuousAngleRef = useRef(currentHeading);
  
  // Real-time continuous angle unwrap without 1-frame React render lag
  let diff = currentHeading - (continuousAngleRef.current % 360);
  while (diff < -180) diff += 360;
  while (diff > 180) diff -= 360;
  continuousAngleRef.current += diff;

  const rotationOffset = -continuousAngleRef.current;

  const curAz = realtimePos.azimuth;
  const curEl = realtimePos.elevation;
  const satPos = azElToXY(curAz, curEl, maxRadius);
  const categoryTag = flare ? getSatCategoryTag(flare.name) : '';
  const isRocketStage = categoryTag === 'Spent rocket stage' || categoryTag === 'Debris';

  const pathXYPoints = pathPoints && pathPoints.length > 0
    ? pathPoints.map(p => azElToXY(p.azimuth, p.elevation, maxRadius))
    : [];

  const pathSvgPoints = pathXYPoints.map(pt => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');

  let entryPoint = null;
  let exitPoint = null;
  if (pathXYPoints.length >= 2) {
    entryPoint = pathXYPoints[0];
    exitPoint = pathXYPoints[pathXYPoints.length - 1];
  }

  const strokeColor = isDark ? '#444' : '#d4d4d4';
  const subStrokeColor = isDark ? '#262626' : '#f0f0f0';
  const textColor = isDark ? '#a3a3a3' : '#525252';

  let azDiff = (azimuth - (currentHeading % 360) + 360) % 360;
  if (azDiff > 180) azDiff -= 360;
  const isAzAligned = Math.abs(azDiff) < 10;

  let pitchDiff = elevation - currentPitchVal;
  const isPitchAligned = Math.abs(pitchDiff) < 12;
  const isFull3DLocked = isAzAligned && isPitchAligned;

  const arrowAngleRad = Math.atan2(-pitchDiff, azDiff);
  const arrowAngleDeg = (arrowAngleRad * 180) / Math.PI + 90;

  return (
    <div className="flex flex-col items-center w-full">
      <div className={`relative w-full aspect-square max-w-[320px] sm:max-w-[360px] mx-auto select-none overflow-hidden rounded-2xl transition-all duration-300 ${
        isFull3DLocked 
          ? 'ring-2 ring-green-400 shadow-[inset_0_0_30px_rgba(74,222,128,0.35)]' 
          : ''
      }`}>
        <svg 
          viewBox="-16 -16 232 232" 
          className="w-full h-full font-mono text-[10px] transition-transform duration-100 ease-out overflow-visible"
          style={{ transform: `rotate(${rotationOffset}deg)` }}
        >
          <defs>
            <linearGradient id="pathGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={isDark ? '#0284c7' : '#38bdf8'} stopOpacity="0.3" />
              <stop offset="60%" stopColor={isDark ? '#38bdf8' : '#0284c7'} stopOpacity="0.9" />
              <stop offset="100%" stopColor={isDark ? '#ffffff' : '#0284c7'} stopOpacity="1.0" />
            </linearGradient>

            <marker id="pathArrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill={isDark ? '#38bdf8' : '#0284c7'} />
            </marker>
          </defs>

          <circle cx={cx} cy={cy} r={maxRadius} fill="none" stroke={strokeColor} strokeWidth="1.2" />
          <circle cx={cx} cy={cy} r={maxRadius * 0.66} fill="none" stroke={subStrokeColor} strokeWidth="1" strokeDasharray="2 4" />
          <circle cx={cx} cy={cy} r={maxRadius * 0.33} fill="none" stroke={subStrokeColor} strokeWidth="1" strokeDasharray="2 4" />
          
          <line x1={cx} y1={cx - maxRadius} x2={cx} y2={cx + maxRadius} stroke={strokeColor} strokeWidth="1" />
          <line x1={cx - maxRadius} y1={cy} x2={cx + maxRadius} y2={cy} stroke={strokeColor} strokeWidth="1" />

          <g transform={`rotate(${-rotationOffset}, ${cx}, 4)`}><text x={cx} y={4} fill={textColor} textAnchor="middle" fontWeight="bold">N</text></g>
          <g transform={`rotate(${-rotationOffset}, 196, ${cy + 3})`}><text x={196} y={cy + 3} fill={textColor} textAnchor="end" fontWeight="bold">E</text></g>
          <g transform={`rotate(${-rotationOffset}, ${cx}, 202)`}><text x={cx} y={202} fill={textColor} textAnchor="middle" fontWeight="bold">S</text></g>
          <g transform={`rotate(${-rotationOffset}, 4, ${cy + 3})`}><text x={4} y={cy + 3} fill={textColor} textAnchor="start" fontWeight="bold">W</text></g>

          {pathSvgPoints && (
            <>
              <polyline
                points={pathSvgPoints}
                fill="none"
                stroke="url(#pathGradient)"
                strokeWidth="2.5"
                strokeDasharray="4 3"
              />
              {entryPoint && (
                <circle cx={entryPoint.x} cy={entryPoint.y} r="2.5" fill={isDark ? '#0284c7' : '#38bdf8'} opacity="0.6" />
              )}
              {exitPoint && pathXYPoints.length >= 2 && (
                <line 
                  x1={pathXYPoints[pathXYPoints.length - 2].x} 
                  y1={pathXYPoints[pathXYPoints.length - 2].y} 
                  x2={exitPoint.x} 
                  y2={exitPoint.y} 
                  stroke={isDark ? '#38bdf8' : '#0284c7'} 
                  strokeWidth="2.5"
                  markerEnd="url(#pathArrow)"
                />
              )}
            </>
          )}

          {(() => {
            const peakSpot = azElToXY(azimuth, elevation, maxRadius);
            return (
              <g transform={`translate(${peakSpot.x}, ${peakSpot.y})`}>
                <circle cx="0" cy="0" r="7" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="2 2" className="animate-spin" />
                <polygon points="0,-5 1.5,-1.5 5,0 1.5,1.5 0,5 -1.5,1.5 -5,0 -1.5,-1.5" fill="#fbbf24" />
                <g transform={`rotate(${-rotationOffset})`}>
                  <text x="0" y="-9" fill="#fbbf24" textAnchor="middle" fontSize="7px" fontWeight="bold">peak flare</text>
                </g>
              </g>
            );
          })()}

          <line 
            x1={cx} 
            y1={cy} 
            x2={satPos.x} 
            y2={satPos.y} 
            stroke={isDark ? '#fff' : '#000'} 
            strokeWidth="1" 
            opacity="0.4" 
            strokeDasharray="2 2" 
          />

          <g transform={`translate(${satPos.x}, ${satPos.y})`}>
            {isRocketStage ? (
              <g transform="scale(0.8)">
                <rect x="-3" y="-8" width="6" height="14" rx="2" fill={isDark ? '#f5f5f5' : '#171717'} stroke="#38bdf8" strokeWidth="1" />
                <path d="M-3,-8 L0,-12 L3,-8 Z" fill="#38bdf8" />
                <rect x="-2" y="6" width="4" height="3" fill="#ef4444" />
                <circle cx="0" cy="0" r="14" fill="none" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 2" className="animate-spin" />
              </g>
            ) : (
              <g transform="scale(0.8)">
                <rect x="-4" y="-4" width="8" height="8" fill={isDark ? '#ffffff' : '#000000'} stroke="#38bdf8" strokeWidth="1" />
                <rect x="-14" y="-2" width="8" height="4" fill="#0284c7" />
                <rect x="6" y="-2" width="8" height="4" fill="#0284c7" />
                <circle cx="0" cy="0" r="14" fill="none" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 2" className="animate-spin" />
              </g>
            )}
          </g>
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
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

      <div className={`mt-4 px-2 py-2 text-xs font-mono text-center w-full flex flex-col gap-1 pointer-events-auto ${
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
                  <span className="opacity-50 font-normal">pitch:</span> {isPitchAligned ? `✓ aligned (${devicePitch}°)` : devicePitch < (elevation - 6) ? `look up at ${Math.round(elevation)}°` : `tilt down to ${Math.round(elevation)}°`}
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

function TargetGuidanceOverlay({ flare, deviceHeading, devicePitch, rawSensors, onCopyLogs, baselineHeading, onSetBaseline, onCopyDriftLogs, driftLogsCount }) {
  if (!flare) return null;
  const azimuth = Number(flare.azimuth);
  const elevation = Number(flare.elevation);

  const isHeadingAligned = deviceHeading !== null && Math.abs((((deviceHeading - azimuth + 540) % 360) - 180)) < 12;
  const isPitchAligned = devicePitch !== null && Math.abs(devicePitch - elevation) < 12;
  const isTargetLocked = isHeadingAligned && isPitchAligned;

  const azDiff = deviceHeading !== null ? (((azimuth - deviceHeading + 540) % 360) - 180) : 0;
  const pitchDiff = devicePitch !== null ? (elevation - devicePitch) : 0;

  const calcDrift = baselineHeading !== null && deviceHeading !== null
    ? Math.round((((deviceHeading - baselineHeading + 540) % 360) - 180))
    : 0;

  return (
    <div className="w-full max-w-sm mx-auto flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-black/85 backdrop-blur-md border border-white/20 text-white shadow-2xl">
      {isTargetLocked ? (
        <div className="flex flex-col items-center gap-0.5 text-center">
          <span className="text-xs font-mono font-extrabold text-emerald-400 flex items-center gap-1.5 animate-pulse">
            <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
            🎯 target locked! look straight ahead
          </span>
          <span className="text-[11px] font-mono text-emerald-300/90 font-semibold">
            bearing: face {getCardinalDirection(azimuth)} ({azimuth}°) | pitch: {elevation}°
          </span>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1 text-center">
          <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-sky-300">
            <Compass className="w-4 h-4 text-sky-400 shrink-0" />
            <span>
              {deviceHeading !== null ? (
                Math.abs(azDiff) > 10 ? (azDiff > 0 ? 'turn right ➔' : '⇦ turn left') : (pitchDiff > 0 ? 'look up ⬆' : 'tilt down ⬇')
              ) : (
                `bearing: face ${getCardinalDirection(azimuth)} (${azimuth}°)`
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-300">
            <span>bearing: face {getCardinalDirection(azimuth)} ({azimuth}°)</span>
            <span className="opacity-40">|</span>
            <span>pitch: {devicePitch !== null ? (isPitchAligned ? `✓ ${devicePitch}°` : `look up at ${Math.round(elevation)}°`) : `look up at ${Math.round(elevation)}°`}</span>
          </div>
        </div>
      )}

    </div>
  );
}

async function fetchWeatherData(lat, lng) {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=cloud_cover,weather_code,visibility,temperature_2m&hourly=cloud_cover,visibility&forecast_days=2`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    return {
      currentCloudCover: data.current?.cloud_cover ?? null,
      currentVisibilityKm: data.current?.visibility ? Math.round(data.current.visibility / 1000) : null,
      hourlyTimes: data.hourly?.time || [],
      hourlyCloudCover: data.hourly?.cloud_cover || [],
      tempC: data.current?.temperature_2m ?? null
    };
  } catch (e) {
    return null;
  }
}

function getCloudCoverForTime(weatherData, timestamp) {
  if (!weatherData) return null;
  if (!weatherData.hourlyTimes || weatherData.hourlyTimes.length === 0) {
    return weatherData.currentCloudCover;
  }
  try {
    const dateStr = new Date(timestamp).toISOString().slice(0, 13) + ':00';
    const idx = weatherData.hourlyTimes.findIndex(t => t && t.startsWith(dateStr.slice(0, 13)));
    if (idx !== -1 && weatherData.hourlyCloudCover[idx] !== undefined) {
      return weatherData.hourlyCloudCover[idx];
    }
  } catch (e) {}
  return weatherData.currentCloudCover;
}

function FlareCard({ flare, isDark, deviceHeading, devicePitch, rawSensors, handleShare, isDimmed, onCopyLogs, baselineHeading, onSetBaseline, onCopyDriftLogs, driftLogsCount, weatherData, observerLat, observerLng }) {
  const categoryTag = getSatCategoryTag(flare.name);
  const prob = getVisibilityProbability(flare);
  const passDate = new Date(flare.time);
  const cloudCoverAtPass = getCloudCoverForTime(weatherData, flare.time);
  const [viewMode, setViewModeState] = useState(() => {
    try {
      return localStorage.getItem('falsestar_view_mode') || '3d';
    } catch {
      return '3d';
    }
  });

  const setViewMode = (mode) => {
    setViewModeState(mode);
    try {
      localStorage.setItem('falsestar_view_mode', mode);
    } catch {}
  };

  const handleCalendarNotification = () => {
    if ('Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied') {
      Notification.requestPermission();
    }

    const startTime = passDate.toISOString().replace(/-|:|\.\d+/g, '');
    const endTime = new Date(flare.time + 10 * 60 * 1000).toISOString().replace(/-|:|\.\d+/g, '');
    const shareUrl = `${window.location.origin}${window.location.pathname}?sat=${encodeURIComponent(flare.noradId || flare.name)}`;

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//False Star//Orbital Flare Predictor//EN',
      'BEGIN:VEVENT',
      `SUMMARY:🛰️ ${flare.name} satellite flare pass`,
      `DESCRIPTION:look azimuth ${flare.azimuth}° (${getCardinalDirection(Number(flare.azimuth))}, max elevation ${flare.elevation}°)\\n${shareUrl}`,
      `DTSTART:${startTime}`,
      `DTEND:${endTime}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT10M',
      'ACTION:DISPLAY',
      `DESCRIPTION:🛰️ ${flare.name} pass starting in 10 minutes!`,
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.setAttribute('download', `${flare.name.replace(/\s+/g, '_')}_pass.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className={`group p-4 sm:p-5 relative overflow-hidden transition-colors rounded-xl h-full flex flex-col justify-between min-h-[75vh] sm:min-h-[78vh] w-full ${
        isDark 
          ? 'bg-white/[0.04]' 
          : 'bg-black/[0.04]'
      }`}
    >
      <div className="relative z-10 flex flex-col items-center justify-between h-full gap-5 w-full text-center">
        <div className="w-full flex flex-col items-center">
          <div className={`flex items-center justify-center gap-2 mb-2 transition-opacity duration-700 ${
            isDimmed ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}>
            <h3 className="text-lg sm:text-xl font-bold tracking-tight">{flare.name}</h3>
            
            <button 
              onClick={() => handleShare(flare)}
              className={`p-1.5 transition-colors rounded-full shrink-0 ${
                isDark 
                  ? 'bg-white/10 hover:bg-white hover:text-black text-neutral-300' 
                  : 'bg-black/10 hover:bg-black hover:text-white text-neutral-700'
              }`}
              title="Share pass"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>

            <button 
              onClick={handleCalendarNotification}
              className={`p-1.5 transition-colors rounded-full shrink-0 ${
                isDark 
                  ? 'bg-sky-500/20 hover:bg-sky-500 hover:text-black text-sky-300' 
                  : 'bg-sky-500/20 hover:bg-sky-500 hover:text-white text-sky-800'
              }`}
              title="save lock screen notification & calendar event"
            >
              <Bell className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className={`flex flex-wrap items-center justify-center gap-2 w-full max-w-full transition-opacity duration-700 ${
            isDimmed ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}>
            {categoryTag && (
              <span className={`inline-block text-[11px] font-medium px-2.5 py-0.5 rounded shrink-0 ${
                isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-500/20 text-amber-800'
              }`}>
                {categoryTag}
              </span>
            )}
            <span className={`inline-block text-[11px] font-mono font-bold px-2.5 py-0.5 rounded shrink-0 ${
              prob.pct >= 85 
                ? 'bg-green-500/20 text-green-400' 
                : prob.pct >= 65 
                  ? 'bg-sky-500/20 text-sky-400' 
                  : 'bg-yellow-500/20 text-yellow-400'
            }`}>
              probability: {prob.pct}% ({prob.label})
            </span>

            {cloudCoverAtPass !== null && (
              <span className={`inline-block text-[11px] font-mono font-bold px-2.5 py-0.5 rounded shrink-0 ${
                cloudCoverAtPass <= 20 
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                  : cloudCoverAtPass <= 60 
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' 
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/30 animate-pulse'
              }`} title={`Forecast cloud cover at ${passDate.toLocaleTimeString()}`}>
                ☁️ clouds: {cloudCoverAtPass}% ({cloudCoverAtPass <= 20 ? 'clear sky' : cloudCoverAtPass <= 60 ? 'partly cloudy' : 'overcast'})
              </span>
            )}

            <div className="inline-flex rounded-lg p-0.5 border border-white/10 shrink-0">
              <button
                onClick={() => setViewMode('3d')}
                className={`px-2.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors flex items-center gap-1 ${
                  viewMode !== '2d'
                    ? 'bg-sky-500 text-black'
                    : isDark ? 'text-neutral-400 hover:text-white' : 'text-neutral-600 hover:text-black'
                }`}
              >
                <Globe className="w-3 h-3" />
                <span>3d dome</span>
              </button>

              <button
                onClick={() => setViewMode('2d')}
                className={`px-2.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors flex items-center gap-1 ${
                  viewMode === '2d'
                    ? 'bg-sky-500 text-black'
                    : isDark ? 'text-neutral-400 hover:text-white' : 'text-neutral-600 hover:text-black'
                }`}
              >
                <Compass className="w-3 h-3" />
                <span>2d map</span>
              </button>
            </div>
          </div>

          <div className={`w-full py-1 flex flex-wrap items-center gap-2 justify-between transition-all duration-300 ${
            isDimmed 
              ? 'fixed top-3 left-3 right-16 z-50 px-3.5 py-1.5 rounded-xl bg-black/75 backdrop-blur-md border border-white/15 shadow-2xl text-white' 
              : 'mt-3'
          }`}>
            <div className="flex items-center gap-2 font-mono text-xs font-semibold">
              <span>{formatDateString(passDate)}</span>
              <span className="opacity-40">|</span>
              <span className="text-xs sm:text-sm font-bold">{formatTimeString(passDate)}</span>
            </div>

            <LiveCountdown targetTime={passDate} isDark={isDimmed ? true : isDark} />
          </div>
        </div>

        <div className="w-full flex-1 flex flex-col items-center justify-center py-1">
          {viewMode !== '2d' ? (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full my-auto flex flex-col items-center gap-2"
            >
              <SkyMap3D 
                flare={flare} 
                isDark={isDark} 
                activeHeading={deviceHeading}
                devicePitch={devicePitch}
                categoryTag={categoryTag}
                rawSensors={rawSensors}
                observerLat={observerLat}
                observerLng={observerLng}
              />
              <TargetGuidanceOverlay
                flare={flare}
                deviceHeading={deviceHeading}
                devicePitch={devicePitch}
                rawSensors={rawSensors}
                onCopyLogs={onCopyLogs}
                baselineHeading={baselineHeading}
                onSetBaseline={onSetBaseline}
                onCopyDriftLogs={onCopyDriftLogs}
                driftLogsCount={driftLogsCount}
              />
            </motion.div>
          ) : (
            <SkyMap 
              flare={flare}
              azimuth={Number(flare.azimuth)} 
              elevation={Number(flare.elevation)} 
              pathPoints={flare.pathPoints}
              isDark={isDark} 
              activeHeading={deviceHeading}
              devicePitch={devicePitch}
              rawSensors={rawSensors}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function parseSatNOGSJSON(data, group = 'all') {
  if (!Array.isArray(data)) return [];
  const tles = [];
  for (const item of data) {
    if (item.tle1 && item.tle2) {
      let rawName = item.tle0 ? item.tle0.replace(/^0\s+/, '').trim() : '';
      if (!rawName) {
        rawName = `SAT-${item.norad_cat_id || ''}`;
      }
      const normName = normalizeSatName(rawName);
      const noradIdStr = String(item.norad_cat_id || item.tle1.substring(2, 7).trim());
      const noradNum = Number(noradIdStr);
      const uppercaseName = normName.toUpperCase();

      const isStarlink = uppercaseName.includes('STARLINK') || (noradNum >= 44000 && noradNum <= 65000 && item.tle1.includes('U'));

      if (group === 'stations') {
        const isStation = noradIdStr === '25544' || noradIdStr === '48274' || uppercaseName.includes('ISS') || uppercaseName.includes('TIANGONG') || uppercaseName.includes('STATION');
        if (!isStation) continue;
      } else if (group === 'starlink') {
        if (!isStarlink) continue;
      } else if (group === 'visual') {
        const isStationOrPayload = noradIdStr === '25544' || noradIdStr === '48274' || noradIdStr === '20580' || noradIdStr === '27386' || noradIdStr === '25994' || uppercaseName.includes('ISS') || uppercaseName.includes('HST') || uppercaseName.includes('ROCKET') || uppercaseName.includes('R/B');
        if (isStarlink && !isStationOrPayload) continue;
      }

      tles.push({
        name: normName,
        noradId: noradIdStr,
        line1: item.tle1.trim(),
        line2: item.tle2.trim()
      });
    }
  }
  return tles;
}

export const dataSourceLogStore = [];

function logDataSource(level, msg, detail = null) {
  const timestamp = new Date().toLocaleTimeString('en-GB', { hour12: false });
  const logEntry = `[DATA_SOURCE ${timestamp}] ${msg}${detail ? ' ' + (typeof detail === 'object' ? JSON.stringify(detail) : detail) : ''}`;
  dataSourceLogStore.push(logEntry);
  if (dataSourceLogStore.length > 150) dataSourceLogStore.shift();

  if (level === 'error') {
    console.error(`[DATA_SOURCE] ❌ ${msg}`, detail || '');
  } else if (level === 'warn') {
    console.warn(`[DATA_SOURCE] ⚠️ ${msg}`, detail || '');
  } else {
    console.log(`[DATA_SOURCE] 📡 ${msg}`, detail || '');
  }
}

async function fetchSingleGroupTLE(group) {
  logDataSource('info', `Starting TLE download for catalog group "${group}"...`);

  const celestrakUrl = group === 'starlink'
    ? 'https://celestrak.org/NORAD/elements/supplemental/sup-gp.php?FILE=starlink&FORMAT=tle'
    : `https://celestrak.org/NORAD/elements/gp.php?GROUP=${group}&FORMAT=tle`;

  const targetSources = [
    { name: `Cloudflare Worker Proxy (/api/tle?group=${group})`, url: `/api/tle?group=${group}`, timeoutMs: 3000 },
    { name: `Direct CelesTrak (${group})`, url: celestrakUrl, timeoutMs: 2500 },
    { name: 'Direct SatNOGS DB API', url: 'https://db.satnogs.org/api/tle/', timeoutMs: 3500 },
    { name: 'Local TLE Cache (/tle_cache.json)', url: `/tle_cache.json`, timeoutMs: 4000 }
  ];

  for (const source of targetSources) {
    logDataSource('info', `Connecting to ${source.name}...`, { url: source.url });
    try {
      const startTime = performance.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), source.timeoutMs);

      const res = await fetch(source.url, { mode: 'cors', signal: controller.signal });
      clearTimeout(timer);
      const elapsed = Math.round(performance.now() - startTime);

      if (!res.ok) {
        logDataSource('warn', `${source.name} failed with HTTP status ${res.status} ${res.statusText} (${elapsed}ms)`);
        continue;
      }

      const textOrJson = await res.text();
      const bytes = textOrJson.length;

      if (!textOrJson || textOrJson.trim().length === 0) {
        logDataSource('warn', `${source.name} returned 0 bytes empty body (${elapsed}ms)`);
        continue;
      }

      let parsed = [];
      if (textOrJson.trim().startsWith('[')) {
        try {
          const json = JSON.parse(textOrJson);
          parsed = parseSatNOGSJSON(json, group);
        } catch (jsonErr) {
          logDataSource('warn', `${source.name} JSON parse error: ${jsonErr.message}`);
        }
      } else {
        parsed = parseTLEText(textOrJson);
      }

      if (parsed && parsed.length > 0) {
        logDataSource('info', `✅ SUCCESS: Loaded ${parsed.length} satellites for "${group}" from ${source.name} (${bytes} bytes, ${elapsed}ms)`);
        return parsed;
      } else {
        logDataSource('warn', `${source.name} returned content, but 0 valid TLE records matched group "${group}" (${bytes} bytes, ${elapsed}ms)`);
      }
    } catch (err) {
      const isAbort = err.name === 'AbortError';
      logDataSource('error', `${isAbort ? 'Timeout (2.5s)' : 'Network/CORS exception'} on ${source.name}: ${err.message || err}`);
    }
  }

  logDataSource('warn', `⚠️ ALL remote & local sources failed for group "${group}". Falling back to static cache.`);
  return parseSatNOGSJSON(FALLBACK_TLES, group);
}

function App() {
  const [flares, setFlares] = useState([]);
  const [loading, setLoading] = useState(false);
  const [locationAcquiring, setLocationAcquiring] = useState(false);
  const [locationGranted, setLocationGranted] = useState(false);
  const [isLiveGPSActive, setIsLiveGPSActive] = useState(false);
  const [status, setStatus] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [location, setLocation] = useState(null);
  const [weatherData, setWeatherData] = useState(null);

  useEffect(() => {
    if (location && location.lat && location.lng) {
      fetchWeatherData(location.lat, location.lng).then(data => {
        if (data) setWeatherData(data);
      });
    }
  }, [location?.lat, location?.lng]);
  const [showLocationDetails, setShowLocationDetails] = useState(false);
  const [expandScanForm, setExpandScanForm] = useState(false);
  const [showEventListModal, setShowEventListModal] = useState(false);
  const [isDimmed, setIsDimmed] = useState(false);
  const [isManualFullscreen, setIsManualFullscreen] = useState(false);
  const isManualFullscreenRef = useRef(false);
  const autoScanTriggeredRef = useRef(false);

  useEffect(() => {
    isManualFullscreenRef.current = isManualFullscreen;
  }, [isManualFullscreen]);
  
  const [hourHorizon, setHourHorizon] = useState(() => {
    const saved = safeStorage.getItem('falsestar_hourHorizon');
    return saved ? Math.min(24, Math.max(3, Number(saved))) : 12;
  });

  const [minElevation, setMinElevation] = useState(() => {
    const saved = safeStorage.getItem('falsestar_minElevation');
    return saved ? Number(saved) : 15;
  });

  const [catalogScope, setCatalogScope] = useState(() => {
    return safeStorage.getItem('falsestar_catalogScope', 'visual');
  });

  useEffect(() => {
    safeStorage.setItem('falsestar_hourHorizon', String(hourHorizon));
    safeStorage.setItem('falsestar_minElevation', String(minElevation));
    safeStorage.setItem('falsestar_catalogScope', catalogScope);
  }, [hourHorizon, minElevation, catalogScope]);

  const [activeSlide, setActiveSlide] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [cacheTimestamp, setCacheTimestamp] = useState(null);

  const [theme, setTheme] = useState(() => {
    return safeStorage.getItem('falsestar_theme', 'dark');
  });

  const [showInfo, setShowInfo] = useState(false);
  
  const [deviceHeading, setDeviceHeading] = useState(null);
  const [devicePitch, setDevicePitch] = useState(null);
  const [rawSensors, setRawSensors] = useState({ beta: 0, gamma: 0, alpha: 0 });
  const [invertPitch, setInvertPitch] = useState(() => {
    return safeStorage.getItem('falsestar_invert_pitch') === 'true';
  });
  const [compassActive, setCompassActive] = useState(false);
  const [sensorStatusMsg, setSensorStatusMsg] = useState('');

  const smoothedHeadingRef = useRef(null);
  const touchStartRef = useRef(0);
  const progressBarRef = useRef(null);
  const workerRef = useRef(null);
  const watchIdRef = useRef(null);
  const inactivityTimerRef = useRef(null);
  const passSectionRef = useRef(null);
  const hasAutoScrolledRef = useRef(false);
  const initialCacheLoadedRef = useRef(false);
  const activeFlareIdRef = useRef(null);
  const isDark = theme === 'dark';

  useEffect(() => {
    if (flares[activeSlide]) {
      activeFlareIdRef.current = flares[activeSlide].noradId || flares[activeSlide].name || flares[activeSlide].time;
    }
  }, [flares, activeSlide]);

  useEffect(() => {
    // Keep isDimmed synced with manual fullscreen toggle button
  }, []);

  useEffect(() => {
    safeStorage.setItem('falsestar_theme', theme);
  }, [theme]);

  useEffect(() => {
    const pruneInterval = setInterval(() => {
      setFlares((prevFlares) => {
        const nowTime = Date.now();
        const valid = prevFlares.filter(f => f.time + 20000 > nowTime);
        const dedupped = deduplicateFlares(valid);
        
        if (dedupped.length !== prevFlares.length) {
          try {
            const cached = safeStorage.getItem('falsestar_cache');
            if (cached) {
              const parsed = JSON.parse(cached);
              parsed.flares = dedupped;
              safeStorage.setItem('falsestar_cache', JSON.stringify(parsed));
            }
          } catch (e) {}

          if (dedupped.length > 0 && activeFlareIdRef.current) {
            const newIndex = dedupped.findIndex(f => (f.noradId || f.name || f.time) === activeFlareIdRef.current);
            if (newIndex !== -1) {
              setActiveSlide(newIndex);
            } else {
              setActiveSlide(prev => Math.min(prev, dedupped.length - 1));
            }
          }
        }
        return dedupped;
      });
    }, 1000);

    return () => clearInterval(pruneInterval);
  }, []);

  useEffect(() => {
    if (activeSlide >= flares.length && flares.length > 0) {
      setActiveSlide(flares.length - 1);
    }
  }, [flares.length, activeSlide]);

  const toggleLocationTracking = () => {
    if (isLiveGPSActive) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsLiveGPSActive(false);
    } else {
      startLocationTracking();
    }
  };

  const startLocationTracking = () => {
    setLocationAcquiring(true);
    enableCompass();

    let cachedLocation = null;
    let cachedFlares = [];
    let cachedTime = null;

    try {
      const cached = safeStorage.getItem('falsestar_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        const nowTime = Date.now();
        cachedFlares = parsed.flares ? deduplicateFlares(parsed.flares.filter(f => (f.endTime || f.time) > nowTime - 15000)) : [];
        cachedTime = parsed.timestamp ? new Date(parsed.timestamp) : null;
        if (parsed.location) cachedLocation = parsed.location;
      }
    } catch (e) {}

    const handleResolvedLocation = (locObj, isLive) => {
      if (cachedLocation) {
        const distKm = getHaversineDistanceKm(locObj.lat, locObj.lng, cachedLocation.lat, cachedLocation.lng);
        if (distKm > 25) {
          safeStorage.removeItem('falsestar_cache');
          cachedFlares = [];
          cachedTime = null;
        }
      }

      setLocation(locObj);
      setIsLiveGPSActive(isLive);

      if (!initialCacheLoadedRef.current) {
        initialCacheLoadedRef.current = true;
        if (cachedFlares.length > 0) {
          const dedupped = deduplicateFlares(cachedFlares);
          setFlares(dedupped);
          setCacheTimestamp(cachedTime);

          if (!hasAutoScrolledRef.current) {
            hasAutoScrolledRef.current = true;
            setTimeout(() => {
              if (passSectionRef.current) {
                passSectionRef.current.scrollIntoView({ behavior: 'smooth' });
              }
            }, 300);
          }
        }
      }
      setLocationGranted(true);
      setLocationAcquiring(false);
    };

    if (navigator.geolocation) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }

      const id = navigator.geolocation.watchPosition(
        (pos) => {
          handleResolvedLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude, name: 'live GPS' }, true);
        },
        (err) => {
          navigator.geolocation.getCurrentPosition(
            (pos2) => {
              handleResolvedLocation({ lat: pos2.coords.latitude, lng: pos2.coords.longitude, name: 'network GPS' }, true);
            },
            () => {
              handleResolvedLocation(cachedLocation || DEFAULT_LOCATION, false);
            },
            { enableHighAccuracy: false, timeout: 5000 }
          );
        },
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 8000 }
      );
      watchIdRef.current = id;
    } else {
      handleResolvedLocation(cachedLocation || DEFAULT_LOCATION, false);
    }
  };

  useEffect(() => {
    if (locationGranted && location && flares.length === 0 && !loading && !autoScanTriggeredRef.current) {
      autoScanTriggeredRef.current = true;
      calculateFlares();
    }
  }, [locationGranted, location]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const handleCardTouchStart = (e) => {
    touchStartRef.current = e.touches[0].clientX;
  };

  const handleCardTouchEnd = (e) => {
    if (!touchStartRef.current) return;
    const touchEnd = e.changedTouches[0].clientX;
    const diff = touchStartRef.current - touchEnd;

    if (Math.abs(diff) > 40) {
      if (diff > 0) {
        nextSlide();
      } else {
        prevSlide();
      }
    }
    touchStartRef.current = 0;
  };

  const nextSlide = () => {
    if (!flares.length) return;
    setSlideDirection(1);
    setActiveSlide((prev) => (prev + 1) % flares.length);
  };

  const prevSlide = () => {
    if (!flares.length) return;
    setSlideDirection(-1);
    setActiveSlide((prev) => (prev - 1 + flares.length) % flares.length);
  };

  const jumpToSlide = (index) => {
    if (index < 0 || index >= flares.length) return;
    setSlideDirection(index > activeSlide ? 1 : -1);
    setActiveSlide(index);
    setShowEventListModal(false);
  };

  const handleProgressBarClick = (e) => {
    if (!progressBarRef.current || !flares.length) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, clickX / rect.width));
    const targetIdx = Math.floor(pct * flares.length);
    jumpToSlide(Math.min(targetIdx, flares.length - 1));
  };

  const filterHeading = (rawHeading, currentPitch = 25) => {
    if (smoothedHeadingRef.current === null) {
      smoothedHeadingRef.current = rawHeading;
      return rawHeading;
    }

    let target = rawHeading;
    const absPitch = Math.abs(currentPitch);

    // Detect and resolve 180-degree W3C DeviceOrientation flip across pitch 0 horizon boundaries
    const diffWithCurrent = (target - smoothedHeadingRef.current) % 360;
    const normalizedDiff = (diffWithCurrent + 540) % 360 - 180;
    
    if (Math.abs(normalizedDiff) > 135 && absPitch < 25) {
      target = (target + 180) % 360;
    }

    let headingDiff = (target - smoothedHeadingRef.current) % 360;
    if (headingDiff < -180) headingDiff += 360;
    if (headingDiff > 180) headingDiff -= 360;

    const absHeadingDiff = Math.abs(headingDiff);

    // Near pitch 0 horizon (|pitch| < 12°), magnetometer reading is noisy due to gimbal lock:
    // Apply heavy smoothing so pitch 0 doesn't cause sudden heading jumps
    let alpha = 0.35;
    if (absPitch < 12) {
      alpha = 0.08; // Heavy smoothing near horizon
    } else if (absHeadingDiff > 40) {
      alpha = 0.75; // Fast snap for quick body turns
    }

    if (absHeadingDiff < 0.3) return smoothedHeadingRef.current;

    let next = smoothedHeadingRef.current + alpha * headingDiff;
    next = (next % 360 + 360) % 360;
    smoothedHeadingRef.current = next;
    return next;
  };

  const enableCompass = async () => {
    if (compassActive) {
      setCompassActive(false);
      setDeviceHeading(null);
      setDevicePitch(null);
      smoothedHeadingRef.current = null;
      return;
    }

    setSensorStatusMsg('connecting sensors...');

    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const permissionState = await DeviceOrientationEvent.requestPermission();
        if (permissionState === 'granted') {
          bindSingleSensor();
        } else {
          setSensorStatusMsg('Safari motion permission denied.');
        }
      } catch (err) {
        setSensorStatusMsg('permission error.');
      }
      return;
    }

    bindSingleSensor();
  };

  const sensorLogsRef = useRef([]);
  const baselineHeadingRef = useRef(null);
  const driftLogsRef = useRef([]);
  const [baselineHeading, setBaselineHeading] = useState(null);
  const [driftLogsCount, setDriftLogsCount] = useState(0);

  const handleSetBaseline = () => {
    if (deviceHeading !== null) {
      baselineHeadingRef.current = deviceHeading;
      setBaselineHeading(deviceHeading);
      driftLogsRef.current = [];
      setDriftLogsCount(0);
      setSensorStatusMsg(`🎯 Baseline locked at ${deviceHeading}°`);
      setTimeout(() => setSensorStatusMsg(''), 3000);
    }
  };

  const handleCopyDriftLogs = () => {
    if (!driftLogsRef.current.length) {
      setSensorStatusMsg('No drift events logged yet.');
      setTimeout(() => setSensorStatusMsg(''), 2500);
      return;
    }
    const header = `=== DRIFT LOGS (Baseline Direction: ${baselineHeadingRef.current}°) ===\n`;
    const lines = driftLogsRef.current.map(l => 
      `${l.t} | drift:${l.drift > 0 ? '+' : ''}${l.drift}° | base:${l.base}° | finalHead:${l.finalHead}° | rawHead:${l.rawHead}° | pitch:${l.pitch}° | β:${l.b}° γ:${l.g}°`
    ).join('\n');

    try {
      navigator.clipboard.writeText(header + lines);
      setSensorStatusMsg(`✓ ${driftLogsRef.current.length} drift logs copied to clipboard!`);
      setTimeout(() => setSensorStatusMsg(''), 3500);
    } catch (e) {}
  };

  const handleCopyLogs = () => {
    if (!sensorLogsRef.current.length) return;
    const lines = sensorLogsRef.current.map(l => 
      `${l.t} | β:${l.b}° γ:${l.g}° α:${l.a}° webkit:${l.webkit}° pitch:${l.pitch}° rawHead:${l.rawHead}° finalHead:${l.finalHead}°`
    ).join('\n');

    try {
      navigator.clipboard.writeText(lines);
      setSensorStatusMsg('✓ 50 sensor logs copied to clipboard!');
      setTimeout(() => setSensorStatusMsg(''), 3500);
    } catch (e) {}
  };

  const bindSingleSensor = () => {
    setCompassActive(true);
    let readingReceived = false;
    let lastSensorUpdate = 0;

    const handleOrientation = (e) => {
      const now = Date.now();
      if (now - lastSensorUpdate < 50) return; // Throttle to max 20Hz passive updates
      lastSensorUpdate = now;

      let raw = null;

      if (e.webkitCompassHeading !== undefined && e.webkitCompassHeading !== null) {
        raw = e.webkitCompassHeading;
        if (e.gamma !== null && e.gamma !== undefined) {
          // Correct iOS Safari hand-roll gamma crosstalk near vertical orientation
          raw = (raw - e.gamma + 360) % 360;
        }
      } else if (e.alpha !== undefined && e.alpha !== null) {
        raw = (360 - e.alpha) % 360;
      }

      let elevationAngle = 25;
      if (e.beta !== null && e.beta !== undefined) {
        const b = Math.round(e.beta);
        const g = Math.round(e.gamma || 0);
        const a = Math.round(raw !== null ? raw : 0);

        setRawSensors({ beta: b, gamma: g, alpha: a });

        let pitch = e.beta - 90;
        if (pitch > 180) pitch -= 360;
        if (pitch < -180) pitch += 360;
        if (invertPitch) pitch = -pitch;
        elevationAngle = Math.round(Math.max(-90, Math.min(90, pitch)));

        setDevicePitch(elevationAngle);
      }

      if (raw !== null && !isNaN(raw)) {
        readingReceived = true;
        setSensorStatusMsg('');
        const smoothed = filterHeading(raw, elevationAngle);
        const finalHead = Math.round(smoothed);
        setDeviceHeading(finalHead);

        const logEntry = {
          t: new Date().toISOString().substring(11, 19),
          webkit: e.webkitCompassHeading !== undefined ? Math.round(e.webkitCompassHeading) : null,
          a: e.alpha !== null ? Math.round(e.alpha) : null,
          b: e.beta !== null ? Math.round(e.beta) : null,
          g: e.gamma !== null ? Math.round(e.gamma) : null,
          pitch: elevationAngle,
          rawHead: Math.round(raw),
          finalHead: finalHead
        };

        sensorLogsRef.current.push(logEntry);
        if (sensorLogsRef.current.length > 60) {
          sensorLogsRef.current.shift();
        }

        if (baselineHeadingRef.current !== null) {
          let diff = Math.round((((finalHead - baselineHeadingRef.current + 540) % 360) - 180));
          if (Math.abs(diff) >= 1) { // Log when drifted from baseline by 1+ degree
            const driftEntry = {
              t: logEntry.t,
              base: baselineHeadingRef.current,
              finalHead: finalHead,
              rawHead: Math.round(raw),
              drift: diff,
              pitch: elevationAngle,
              b: logEntry.b,
              g: logEntry.g
            };

            const lastLog = driftLogsRef.current[driftLogsRef.current.length - 1];
            if (!lastLog || lastLog.pitch !== elevationAngle || Math.abs(lastLog.drift - diff) >= 1) {
              driftLogsRef.current.push(driftEntry);
              if (driftLogsRef.current.length > 100) driftLogsRef.current.shift();
              setDriftLogsCount(driftLogsRef.current.length);
              console.log('[DRIFT_LOG]', JSON.stringify(driftEntry));
            }
          }
        }
      }
    };

    if ('ondeviceorientationabsolute' in window) {
      window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    } else {
      window.addEventListener('deviceorientation', handleOrientation, true);
    }

    setTimeout(() => {
      if (!readingReceived) {
        setSensorStatusMsg('hardware sensors blocked by browser settings.');
      }
    }, 2000);
  };

  const fetchStaggeredTLEs = async (scope) => {
    let groups = ['visual'];
    if (scope === 'standard') {
      groups = ['visual', 'stations', 'starlink'];
    } else if (scope === 'all') {
      groups = ['visual', 'stations', 'starlink', 'active'];
    }

    const fetchedEntries = [];

    for (const group of groups) {
      setStatus(`[${group}]`);
      const groupData = await fetchSingleGroupTLE(group);
      fetchedEntries.push(...groupData);
      await new Promise(r => setTimeout(r, 150));
    }

    if (fetchedEntries.length === 0) {
      return parseTLEText('');
    }

    const uniqueMap = new Map();
    fetchedEntries.forEach(entry => {
      const normName = normalizeSatName(entry.name);
      entry.name = normName;
      if (entry.noradId && !uniqueMap.has(entry.noradId)) {
        uniqueMap.set(entry.noradId, entry);
      }
    });

    return Array.from(uniqueMap.values());
  };

  const stopPropagation = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    autoScanTriggeredRef.current = true;
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setLoading(false);
    setStatus('propagation stopped by user.');
  };

  const calculateFlares = async () => {
    if (!location) return;
    setLoading(true);
    setProgressPct(0);

    const userLat = location.lat;
    const userLng = location.lng;
    const userLocObj = location;
    const bufferedFlares = [];

    fetchStaggeredTLEs(catalogScope).then((tles) => {
      setStatus(`propagating ${tles.length} satellites...`);

      if (workerRef.current) {
        workerRef.current.terminate();
      }

      const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      workerRef.current = worker;

      let lastStreamBatch = Date.now();

      worker.onmessage = (e) => {
        const { type, percent, count, pass, flares: workerFlares } = e.data;

        if (type === 'PROGRESS') {
          setProgressPct(percent || 0);
          setStatus(`propagating satellites...`);
        } else if (type === 'STREAM_PASS' && pass) {
          setProgressPct(percent || 0);
          setStatus(`propagating satellites...`);
          const cutoff = Date.now() - 15 * 1000;
          if ((pass.endTime || pass.time) > cutoff) {
            bufferedFlares.push(pass);
            const now = Date.now();
            if (now - lastStreamBatch > 1200) {
              lastStreamBatch = now;
              setFlares((prev) => deduplicateFlares([...prev, ...bufferedFlares]).slice(0, 250));
              bufferedFlares.length = 0;
            }
          }
        } else if (type === 'DONE') {
          const stats = e.data.stats;
          if (stats) {
            logDataSource('info', `📊 PROPAGATION DIAGNOSTICS: Total Scanned=${stats.totalSats}, High-Orbit Skipped=${stats.skippedHighOrbit}, Below ${minElevation}° Elevation Skipped=${stats.skippedBelowElevationSteps}, Earth Shadow Eclipsed Skipped=${stats.skippedEclipsedShadowSteps}, Daylight Skipped=${stats.skippedDaylightSteps}, Visible Passes Found=${stats.foundFlaresCount}`);
          }
          const cutoff = Date.now() - 15 * 1000;
          const allRaw = [...bufferedFlares, ...(workerFlares || [])];
          const valid = allRaw.filter(f => (f.endTime || f.time) > cutoff);
          const finalFlares = deduplicateFlares(valid).slice(0, 250);
          setFlares(finalFlares);
          setLoading(false);

          const params = new URLSearchParams(window.location.search);
          const targetSat = params.get('sat');
          if (targetSat && finalFlares.length > 0) {
            const targetIdx = finalFlares.findIndex(f => f.noradId === targetSat || f.name.toLowerCase().includes(targetSat.toLowerCase()));
            if (targetIdx !== -1) {
              setActiveSlide(targetIdx);
            } else {
              setActiveSlide(0);
            }
          } else {
            setActiveSlide(0);
          }

          setCacheTimestamp(new Date());

          try {
            safeStorage.setItem('falsestar_cache', JSON.stringify({
              timestamp: new Date().getTime(),
              location: userLocObj,
              catalogScope,
              hourHorizon,
              minElevation,
              flares: finalFlares
            }));
          } catch (err) {}

          setLoading(false);
          setStatus('');
          worker.terminate();
          workerRef.current = null;
        }
      };

      worker.onerror = () => {
        setLoading(false);
        setStatus('propagation complete.');
        if (workerRef.current) {
          workerRef.current.terminate();
          workerRef.current = null;
        }
      };

      worker.postMessage({
        tles,
        lat: userLat,
        lng: userLng,
        hourHorizon: Math.min(12, hourHorizon),
        minElevation
      });
    });
  };

  const handleShare = async (flare) => {
    const dateObj = new Date(flare.time);
    const dateStr = `${formatDateString(dateObj)} at ${formatTimeString(dateObj)}`;
    const shareUrl = `${window.location.origin}${window.location.pathname}?sat=${encodeURIComponent(flare.noradId || flare.name)}`;
    const text = `spot ${flare.name} on ${dateStr}!\nlook azimuth ${flare.azimuth}° (${getCardinalDirection(Number(flare.azimuth))}, max elevation ${flare.elevation}°)\nvia False Star: ${shareUrl}`;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: `satellite reflection: ${flare.name}`,
          text: text,
          url: shareUrl
        });
      } catch (err) {}
    } else {
      navigator.clipboard.writeText(text);
      alert('copied reflection details to clipboard!');
    }
  };

  if (!locationGranted && !locationAcquiring) {
    return (
      <div className={`relative min-h-screen font-mono flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden ${
        isDark ? 'bg-black text-white' : 'bg-neutral-950 text-white'
      }`}>
        <Background3DOrbits isDark={isDark} />

        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }} 
          animate={{ opacity: 1, scale: 1 }} 
          className={`relative z-10 text-center p-8 rounded-2xl max-w-sm flex flex-col items-center shadow-2xl backdrop-blur-xl border border-white/10 ${
            isDark ? 'bg-neutral-900/90' : 'bg-neutral-900/95'
          }`}
        >
          <div className="w-14 h-14 rounded-full flex items-center justify-center mb-5 bg-sky-500/10 border border-sky-500/20">
            <Sparkles className="w-7 h-7 text-sky-400 animate-pulse" />
          </div>
          
          <h2 className="text-xl font-bold tracking-tight mb-1">False Star</h2>
          <p className="text-xs font-semibold text-sky-400 mb-3">align with the night sky</p>
          
          <p className="text-xs mb-6 leading-relaxed text-neutral-300">
            false star requests your GPS location to calculate overhead passes, and device orientation sensors to guide your sight directly to the satellite flare in the night sky.
          </p>

          <button
            onClick={startLocationTracking}
            className="w-full py-3.5 font-bold text-xs bg-sky-500 hover:bg-sky-400 text-black rounded-xl transition-colors shadow-lg flex items-center justify-center gap-2"
          >
            <Navigation className="w-4 h-4" />
            ✦ start sky tracking
          </button>
        </motion.div>
      </div>
    );
  }

  if (locationAcquiring) {
    return (
      <div className={`relative min-h-screen font-mono flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden ${
        isDark ? 'bg-black text-white' : 'bg-neutral-950 text-white'
      }`}>
        <Background3DOrbits isDark={isDark} />

        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }} 
          animate={{ opacity: 1, scale: 1 }} 
          className="relative z-10 text-center flex flex-col items-center max-w-sm"
        >
          <div className="relative mb-6">
            <div className="w-14 h-14 rounded-full flex items-center justify-center bg-sky-500/10 border border-sky-500/20">
              <Sparkles className="w-6 h-6 text-sky-400 animate-spin" />
            </div>
          </div>
          <h2 className="text-xl font-bold tracking-tight mb-1">False Star</h2>
          <p className="text-xs font-semibold text-sky-400 mb-3">align with the night sky</p>
          <p className="text-xs mb-6 text-neutral-300">
            acquiring live observer coordinates & sensors...
          </p>
          <div className="w-48 bg-neutral-800 h-1.5 rounded-full overflow-hidden">
            <div className="h-full bg-sky-400 animate-pulse w-full"></div>
          </div>
        </motion.div>
      </div>
    );
  }

  const firstPassTime = flares.length > 0 ? new Date(flares[0].time) : null;
  const lastPassTime = flares.length > 0 ? new Date(flares[flares.length - 1].time) : null;
  const isFullScreenActive = isManualFullscreen || isDimmed;

  return (
    <div className={`min-h-screen font-mono p-4 sm:p-6 transition-colors duration-300 ${
      isDark ? 'bg-black text-white selection:bg-white selection:text-black' : 'bg-white text-black selection:bg-black selection:text-white'
    }`}>
      {loading && (
        <div className="fixed top-0 left-0 right-0 z-[1000] px-4 py-2 bg-neutral-950/95 border-b border-sky-500/30 backdrop-blur-md shadow-2xl flex flex-col gap-1.5 font-mono text-xs text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-hidden flex-1">
              <RefreshCw className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
              <span className="font-bold text-sky-300 truncate">{status}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-[11px] font-bold text-emerald-400">
                {flares.length} passes found
              </span>
              <button
                onClick={stopPropagation}
                className="px-2 py-0.5 text-[11px] font-bold bg-red-600 hover:bg-red-500 text-white rounded-lg shrink-0 flex items-center gap-1 shadow-md transition-colors"
              >
                <Square className="w-3 h-3 fill-white" />
                <span>stop</span>
              </button>
            </div>
          </div>

          <div className="relative w-full bg-neutral-800 h-3 rounded-full overflow-hidden flex items-center">
            <div 
              className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-150 rounded-full" 
              style={{ width: `${Math.max(2, progressPct)}%` }}
            ></div>
            <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] pointer-events-none">
              {progressPct}%
            </span>
          </div>
        </div>
      )}

      {isFullScreenActive && flares.length > 0 && (
        <div className="fixed inset-0 z-[900] w-screen h-screen bg-black overflow-hidden flex flex-col items-center justify-center">
          <div className="absolute top-4 left-4 right-16 z-[1000] flex items-center justify-between text-xs font-mono font-bold text-white bg-black/80 px-3.5 py-2 rounded-xl border border-white/15 backdrop-blur-md shadow-lg pointer-events-auto">
            <div className="flex items-center gap-2">
              <span>{formatDateString(new Date((flares[activeSlide] || flares[0]).time))}</span>
              <span className="opacity-40">|</span>
              <span className="text-xs sm:text-sm font-bold text-sky-300">{formatTimeString(new Date((flares[activeSlide] || flares[0]).time))}</span>
            </div>
            <LiveCountdown targetTime={new Date((flares[activeSlide] || flares[0]).time)} isDark={true} />
          </div>

          <div className="absolute top-4 right-4 z-[1000] flex items-center gap-2 pointer-events-auto">
            <button
              onClick={() => {
                setIsManualFullscreen(false);
                isManualFullscreenRef.current = false;
                setIsDimmed(false);
              }}
              className="p-2.5 rounded-xl bg-sky-600/90 hover:bg-sky-500 text-white shadow-2xl ring-2 ring-sky-300 backdrop-blur-md transition-all active:scale-95 cursor-pointer"
              title="Exit full sky view"
            >
              <Minimize2 className="w-5 h-5" />
            </button>
          </div>

          <div className="w-full h-full relative">
            <SkyMap3D 
              flare={flares[activeSlide] || flares[0]} 
              isDark={true} 
              activeHeading={deviceHeading}
              devicePitch={devicePitch}
              categoryTag={getSatCategoryTag((flares[activeSlide] || flares[0])?.name || '')}
              rawSensors={rawSensors}
              isDimmed={true}
              observerLat={location?.lat}
              observerLng={location?.lng}
            />

            <div className="absolute bottom-6 left-4 right-4 z-[1000] flex flex-col items-center gap-2 pointer-events-auto">
              {flares.length > 1 && (
                <div className="flex items-center justify-center gap-3 text-xs font-mono font-bold text-white bg-black/80 px-3.5 py-1.5 rounded-xl border border-white/15 backdrop-blur-md shadow-lg">
                  <button 
                    onClick={() => jumpToSlide(activeSlide - 1)} 
                    disabled={activeSlide === 0}
                    className="p-1 rounded bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span>pass {activeSlide + 1} of {flares.length}</span>
                  <button 
                    onClick={() => jumpToSlide(activeSlide + 1)} 
                    disabled={activeSlide === flares.length - 1}
                    className="p-1 rounded bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <TargetGuidanceOverlay 
                flare={flares[activeSlide] || flares[0]} 
                deviceHeading={compassActive ? deviceHeading : null}
                devicePitch={compassActive ? devicePitch : null}
                rawSensors={compassActive ? rawSensors : null}
                onCopyLogs={handleCopyLogs}
                baselineHeading={baselineHeading}
                onSetBaseline={handleSetBaseline}
                onCopyDriftLogs={handleCopyDriftLogs}
                driftLogsCount={driftLogsCount}
              />
            </div>
          </div>
        </div>
      )}

      <div className="max-w-3xl mx-auto flex flex-col min-h-screen">
        <header className={`sticky top-0 z-50 backdrop-blur-md mb-4 pb-3 pt-2 transition-all duration-700 ${
          isDark ? 'bg-black/90' : 'bg-white/90'
        } ${isFullScreenActive ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
          <div className="flex justify-between items-center px-3.5">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tighter">False Star</h1>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                orbital flare predictor
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowInfo(!showInfo)}
                className={`p-2.5 rounded-lg transition-colors ${
                  isDark ? 'bg-white/10 hover:bg-white/20' : 'bg-black/10 hover:bg-black/20'
                }`}
                title="Physics info"
              >
                <Info className="w-4 h-4" />
              </button>

              <button
                onClick={() => setTheme(isDark ? 'light' : 'dark')}
                className={`p-2.5 rounded-lg transition-colors ${
                  isDark ? 'bg-white/10 hover:bg-white/20' : 'bg-black/10 hover:bg-black/20'
                }`}
                title="Toggle theme"
              >
                {isDark ? <Sun className="w-4 h-4 text-yellow-400" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                onClick={() => {
                  const nextVal = !isManualFullscreen;
                  setIsManualFullscreen(nextVal);
                  isManualFullscreenRef.current = nextVal;
                  setIsDimmed(nextVal);
                }}
                className={`p-2.5 rounded-lg transition-colors flex items-center justify-center ${
                  isManualFullscreen || isDimmed
                    ? 'bg-sky-500 text-white ring-2 ring-sky-300 shadow-lg shadow-sky-500/30' 
                    : isDark 
                      ? 'bg-white/10 hover:bg-white/20 text-white' 
                      : 'bg-black/10 hover:bg-black/20 text-black'
                }`}
                title={isManualFullscreen || isDimmed ? "Exit full sky view" : "Enter full sky view"}
              >
                {isManualFullscreen || isDimmed ? <Minimize2 className="w-4 h-4 text-white" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {sensorStatusMsg && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 mx-3.5 p-3 rounded-xl bg-yellow-500/10 text-yellow-400 text-xs font-bold">
              <span>{sensorStatusMsg}</span>
            </motion.div>
          )}

          {showInfo && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }} 
              animate={{ opacity: 1, height: 'auto' }} 
              className={`mt-4 mx-3.5 p-4.5 rounded-2xl text-xs leading-relaxed flex flex-col gap-3 shadow-xl ${
                isDark ? 'bg-neutral-900/90 text-neutral-200 border border-white/10' : 'bg-white text-neutral-800 border border-black/10'
              }`}
            >
              <div>
                <h4 className="font-extrabold text-sm mb-1 text-sky-400 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  what is a false star?
                </h4>
                <p className="opacity-90">
                  High above Earth in the quiet twilight hours, spent rocket stages (`SL-8 R/B`, `CZ-2D R/B`), booster tubes, and satellite solar arrays tumble through darkness. For a brief, dazzling moment lasting only a few seconds, an inactive metallic body catches direct sunlight and reflects it straight down to your eyes on the ground—igniting a sudden, brilliant "false star" that flares in the night sky before fading back into shadows.
                </p>
              </div>

              <div className="pt-2 border-t border-white/10">
                <h5 className="font-bold mb-1 text-emerald-400">what you can see:</h5>
                <p className="opacity-90">
                  Use the <strong>3D dome</strong> or <strong>2D map</strong> to point your phone into the sky. The trajectory path and golden <strong>`✨ peak flare`</strong> beacon mark the exact patch of sky where the reflection reaches peak brightness. Tumbling rocket boosters often create the most sudden, spectacular glints!
                </p>
              </div>

              <div className="pt-2 border-t border-white/10">
                <h5 className="font-bold mb-1 text-amber-400">a note on luck & reality:</h5>
                <p className="opacity-90">
                  Catching a FalseStar requires the sun, satellite, and your eyes to align perfectly down to a fraction of a degree. Tumbling rocket stages roll unpredictably in 3D space, and thin clouds, light pollution, or slight phone compass drift can mean a flare is faint or missed entirely.
                </p>
                <p className="mt-1.5 font-semibold text-sky-300">
                  It isn't guaranteed—and that is what makes spotting a real FalseStar in the night sky feel so special. Keep looking up! 🌌
                </p>
              </div>
            </motion.div>
          )}
        </header>

        <main className="flex-1 flex flex-col justify-between">
          <div>
            {location && (
              <div className={`mb-4 p-3.5 rounded-xl transition-all duration-700 ${
                isDark ? 'bg-white/[0.04]' : 'bg-black/[0.04]'
              } ${isFullScreenActive ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
                <button 
                  onClick={() => setShowLocationDetails(!showLocationDetails)}
                  className={`w-full flex items-center justify-between text-xs py-1 transition-colors ${
                    isDark ? 'hover:bg-white/5' : 'hover:bg-black/5'
                  }`}
                >
                  <div className="flex items-center gap-2 overflow-hidden text-ellipsis whitespace-nowrap">
                    <Compass className="w-3.5 h-3.5 text-green-400 shrink-0" />
                    <span className="font-bold">observer:</span>
                    <span>{formatCoord(location.lat, true)}, {formatCoord(location.lng, false)}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                      isLiveGPSActive 
                        ? 'bg-green-500/20 text-green-400 animate-pulse' 
                        : 'bg-neutral-500/20 text-neutral-400'
                    }`}>
                      {isLiveGPSActive ? 'GPS live' : 'GPS off'}
                    </span>

                    {weatherData && weatherData.currentCloudCover !== null && (
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold shrink-0 flex items-center gap-1 ${
                        weatherData.currentCloudCover <= 20 
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                          : weatherData.currentCloudCover <= 60 
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' 
                            : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      }`}>
                        ☁️ {weatherData.currentCloudCover}% clouds
                        {weatherData.tempC !== null && <span>• {Math.round(weatherData.tempC)}°C</span>}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {deviceHeading !== null && (
                      <span className="text-[11px] text-green-400 font-bold animate-pulse hidden sm:inline">
                        {((deviceHeading % 360) + 360) % 360}°
                      </span>
                    )}
                    {showLocationDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>

                {showLocationDetails && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-3 pt-3 text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="opacity-70">latitude:</span>
                      <span className="font-bold">{location.lat.toFixed(6)}° N</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="opacity-70">longitude:</span>
                      <span className="font-bold">{location.lng.toFixed(6)}° E</span>
                    </div>
                    {weatherData && (
                      <div className="flex justify-between items-center text-sky-400">
                        <span>live cloud cover:</span>
                        <span className="font-bold font-mono">
                          ☁️ {weatherData.currentCloudCover !== null ? `${weatherData.currentCloudCover}%` : 'N/A'}
                          {weatherData.currentVisibilityKm !== null && ` | vis: ${weatherData.currentVisibilityKm}km`}
                          {weatherData.tempC !== null && ` | ${Math.round(weatherData.tempC)}°C`}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-green-400">
                      <span>hardware sensors:</span>
                      <button 
                        onClick={enableCompass}
                        className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 ${
                          compassActive && deviceHeading !== null
                            ? 'bg-green-500 text-black'
                            : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                        }`}
                      >
                        <Navigation className="w-3 h-3" />
                        {compassActive && deviceHeading !== null ? `sensors on (${((deviceHeading % 360) + 360) % 360}°)` : 'enable sensors'}
                      </button>
                    </div>
                    {devicePitch !== null && (
                      <div className="flex flex-col gap-1 text-emerald-400">
                        <div className="flex justify-between items-center">
                          <span>live pitch/tilt: <strong className="ml-1">{devicePitch}°</strong></span>
                          <button
                            onClick={() => {
                              const next = !invertPitch;
                              setInvertPitch(next);
                              safeStorage.setItem('falsestar_invert_pitch', String(next));
                            }}
                            className={`px-2.5 py-0.5 text-[11px] font-mono font-bold rounded transition-colors ${
                              invertPitch ? 'bg-amber-500 text-black' : 'bg-neutral-800 text-neutral-400 hover:text-white'
                            }`}
                          >
                            {invertPitch ? '✓ pitch inverted' : 'invert pitch'}
                          </button>
                        </div>
                        <div className="text-[10px] font-mono text-neutral-400 px-2 py-1 rounded bg-black/40 border border-white/5 flex flex-wrap gap-2 justify-between">
                          <span>raw β: {rawSensors.beta}°</span>
                          <span>γ: {rawSensors.gamma}°</span>
                          <span>α: {rawSensors.alpha}°</span>
                          <span className="text-sky-300 font-bold">pitch: {devicePitch}°</span>
                        </div>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-2">
                      <span className="opacity-70">GPS tracking:</span>
                      <button 
                        onClick={toggleLocationTracking}
                        className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 ${
                          isLiveGPSActive 
                            ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30' 
                            : 'bg-green-500 text-black hover:bg-green-600'
                        }`}
                      >
                        <Navigation className="w-3 h-3" />
                        {isLiveGPSActive ? 'stop GPS tracking' : 'start GPS tracking'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>
            )}

            <div className={`mb-6 p-3.5 rounded-xl transition-all duration-700 ${
              isDark ? 'bg-white/[0.04]' : 'bg-black/[0.04]'
            } ${isFullScreenActive ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
              <div className="flex flex-col gap-3">
                <button
                  onClick={() => setExpandScanForm(!expandScanForm)}
                  className={`w-full flex items-center justify-between text-xs py-1 transition-colors ${
                    isDark ? 'hover:bg-white/5' : 'hover:bg-black/5'
                  }`}
                >
                  <div className="flex items-center gap-2 overflow-hidden text-ellipsis whitespace-nowrap">
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-bold">catalog scope:</span>
                    <span>
                      {catalogScope === 'visual' ? 'brightest' : catalogScope === 'standard' ? 'standard' : 'deep space'} | horizon: {hourHorizon}h | min: {minElevation}°
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {expandScanForm ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>

                {expandScanForm && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="flex flex-col gap-1">
                      <span className={`text-[11px] ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                        catalog scope:
                      </span>
                      <select
                        value={catalogScope}
                        onChange={(e) => setCatalogScope(e.target.value)}
                        disabled={loading}
                        className={`px-3 py-2 rounded-lg text-xs focus:outline-none ${
                          isDark ? 'bg-black text-white' : 'bg-white text-black'
                        }`}
                      >
                        <option value="visual">brightest (visual top 50)</option>
                        <option value="standard">standard (bright + starlink)</option>
                        <option value="all">deep space (all active 10,000+)</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between items-center">
                        <span className={`text-[11px] ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                          horizon:
                        </span>
                        <span className="text-xs font-bold font-mono text-sky-400">{hourHorizon} hours</span>
                      </div>
                      <input
                        type="range"
                        min="3"
                        max="24"
                        step="1"
                        value={hourHorizon}
                        onChange={(e) => setHourHorizon(Number(e.target.value))}
                        disabled={loading}
                        className="w-full accent-sky-400 cursor-pointer h-2 bg-neutral-800 rounded-lg my-1"
                      />
                      <div className="flex justify-between text-[9px] text-neutral-500 font-mono">
                        <span>3h</span>
                        <span>12h</span>
                        <span>24h</span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className={`text-[11px] ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                        min elevation:
                      </span>
                      <select
                        value={minElevation}
                        onChange={(e) => setMinElevation(Number(e.target.value))}
                        disabled={loading}
                        className={`px-3 py-2 rounded-lg text-xs focus:outline-none ${
                          isDark ? 'bg-black text-white' : 'bg-white text-black'
                        }`}
                      >
                        <option value={10}>10° (all visible passes)</option>
                        <option value={15}>15° (standard horizon)</option>
                        <option value={25}>25° (high overhead only)</option>
                      </select>
                    </div>
                  </motion.div>
                )}

                <div className="flex items-center justify-between pt-1 border-t border-white/5">
                  {cacheTimestamp && !loading ? (
                    <span className="flex items-center gap-1 text-[11px] opacity-60">
                      <Database className="w-3 h-3" /> updated {cacheTimestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                    </span>
                  ) : <div></div>}

                  <div className="flex items-center gap-2">
                    <button
                      onClick={calculateFlares}
                      disabled={loading}
                      className={`px-3.5 py-1.5 font-medium text-xs transition-colors disabled:opacity-50 flex items-center gap-1.5 rounded-lg border ${
                        isDark 
                          ? 'border-white/20 text-neutral-300 hover:bg-white/10' 
                          : 'border-black/20 text-neutral-700 hover:bg-black/10'
                      }`}
                    >
                      {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>{loading ? 'propagating...' : 're-scan satellites'}</span>
                    </button>

                    {loading && (
                      <button
                        onClick={stopPropagation}
                        className="px-3 py-1.5 font-semibold text-xs bg-red-600/80 hover:bg-red-600 text-white transition-colors flex items-center gap-1 rounded-lg shrink-0"
                        title="cancel scan"
                      >
                        <Square className="w-3 h-3 fill-white" />
                        <span>stop</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {loading && (
              <div className={`mb-8 p-6 rounded-xl text-center ${isDark ? 'bg-white/[0.02]' : 'bg-black/[0.02]'}`}>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-mono text-neutral-400">{status}</span>
                  <span className="font-bold font-mono">{progressPct}%</span>
                </div>

                <div className="w-full bg-neutral-800 h-2.5 rounded-full overflow-hidden mb-3">
                  <div 
                    className="h-full bg-green-500 transition-all duration-150" 
                    style={{ width: `${progressPct}%` }}
                  ></div>
                </div>

                <p className="text-xs text-neutral-500">
                  discovered {flares.length} passes so far. discovered passes are rendered live below!
                </p>
              </div>
            )}

            {!loading && !flares.length && (
              <div className={`text-center py-20 rounded-xl flex flex-col items-center justify-center gap-3 ${isDark ? 'bg-white/[0.02]' : 'bg-black/[0.02]'}`}>
                <p className={`text-sm ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>no active upcoming orbital passes found.</p>
                <button
                  onClick={calculateFlares}
                  className="px-4 py-2 text-xs font-bold bg-sky-500 hover:bg-sky-400 text-black rounded-xl transition-colors shadow-lg flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  scan satellites now
                </button>
              </div>
            )}
          </div>

          {flares.length > 0 && (
            <div ref={passSectionRef} className="flex-1 flex flex-col justify-between w-full pt-2">
              <div className="relative flex-1 flex flex-col justify-center w-full">
                <div 
                  className="relative overflow-hidden w-full touch-pan-y"
                  onTouchStart={handleCardTouchStart}
                  onTouchEnd={handleCardTouchEnd}
                >
                  <AnimatePresence mode="wait" custom={slideDirection}>
                    <motion.div
                      key={activeSlide}
                      custom={slideDirection}
                      variants={slideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.22, ease: "easeInOut" }}
                      className="w-full"
                    >
                      <FlareCard 
                        flare={flares[activeSlide]} 
                        isDark={isDark} 
                        deviceHeading={compassActive ? deviceHeading : null} 
                        devicePitch={compassActive ? devicePitch : null}
                        rawSensors={compassActive ? rawSensors : null}
                        handleShare={handleShare} 
                        isDimmed={isFullScreenActive}
                        onCopyLogs={handleCopyLogs}
                        baselineHeading={baselineHeading}
                        onSetBaseline={handleSetBaseline}
                        onCopyDriftLogs={handleCopyDriftLogs}
                        driftLogsCount={driftLogsCount}
                        weatherData={weatherData}
                        observerLat={location?.lat}
                        observerLng={location?.lng}
                      />
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>

              <div className={`my-4 flex flex-col items-center gap-2 w-full shrink-0 transition-opacity duration-700 ${
                isFullScreenActive ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}>
                <button
                  onClick={() => setShowEventListModal(true)}
                  className={`w-full flex items-center justify-between text-xs font-mono font-bold px-3.5 py-2.5 rounded-xl transition-colors ${
                    isDark ? 'bg-white/5 hover:bg-white/10 text-white' : 'bg-black/5 hover:bg-black/10 text-black'
                  }`}
                >
                  <span>{firstPassTime ? formatShortTime(firstPassTime) : ''}</span>
                  <span className="flex items-center gap-1.5 text-sky-400">
                    <ListFilter className="w-4 h-4" />
                    pass {activeSlide + 1} of {flares.length}
                    <ChevronUp className="w-4 h-4" />
                  </span>
                  <span>{lastPassTime ? formatShortTime(lastPassTime) : ''}</span>
                </button>

                <div className="w-full flex items-center gap-2">
                  <button
                    onClick={prevSlide}
                    className={`p-2.5 rounded-xl transition-colors shrink-0 ${
                      isDark ? 'bg-white/10 hover:bg-white/20 text-white' : 'bg-black/10 hover:bg-black/20 text-black'
                    }`}
                    title="previous pass"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <div 
                    ref={progressBarRef}
                    onClick={handleProgressBarClick}
                    className="flex-1 bg-neutral-800/80 hover:bg-neutral-700 h-3.5 rounded-full overflow-hidden cursor-pointer transition-colors shadow-md relative"
                    title="click anywhere to jump to pass position"
                  >
                    <div 
                      className={`h-full transition-all duration-200 ${isDark ? 'bg-gradient-to-r from-sky-400 to-green-400' : 'bg-black'}`}
                      style={{ width: `${((activeSlide + 1) / flares.length) * 100}%` }}
                    ></div>
                  </div>

                  <button
                    onClick={nextSlide}
                    className={`p-2.5 rounded-xl transition-colors shrink-0 ${
                      isDark ? 'bg-white/10 hover:bg-white/20 text-white' : 'bg-black/10 hover:bg-black/20 text-black'
                    }`}
                    title="next pass"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {showEventListModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className={`w-full max-w-lg max-h-[80vh] rounded-2xl p-6 flex flex-col shadow-2xl ${
                  isDark ? 'bg-neutral-900 text-white' : 'bg-white text-black'
                }`}
              >
                <div className="flex justify-between items-center mb-4 pb-3">
                  <div className="flex items-center gap-2">
                    <ListFilter className="w-5 h-5 text-sky-400" />
                    <h3 className="text-base font-bold">select orbital pass</h3>
                  </div>
                  <button 
                    onClick={() => setShowEventListModal(false)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="overflow-y-auto space-y-2 pr-1 flex-1">
                  {flares.map((flare, idx) => {
                    const prob = getVisibilityProbability(flare);
                    return (
                      <button
                        key={idx}
                        onClick={() => jumpToSlide(idx)}
                        className={`w-full text-left p-3 rounded-xl transition-colors flex items-center justify-between ${
                          idx === activeSlide
                            ? 'bg-green-500/20 text-green-300 font-bold'
                            : isDark ? 'bg-white/5 hover:bg-white/10' : 'bg-black/5 hover:bg-black/10'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-semibold">{flare.name}</div>
                          <div className="text-[11px] opacity-70">{formatDateString(new Date(flare.time))}</div>
                        </div>

                        <div className="text-right">
                          <div className="text-xs font-mono">{formatTimeString(new Date(flare.time))}</div>
                          <div className={`text-[11px] font-bold ${
                            prob.pct >= 85 ? 'text-green-400' : prob.pct >= 65 ? 'text-sky-400' : 'text-yellow-400'
                          }`}>
                            {prob.pct}% possibility
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {}

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-black text-white p-6 flex flex-col items-center justify-center text-center gap-4">
          <h2 className="text-lg font-bold text-sky-400">FALSESTAR application recovered</h2>
          <p className="text-xs text-neutral-400">a mobile browser graphics glitch occurred. tap below to reload seamlessly.</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-sky-500 text-black font-bold text-xs rounded-xl shadow-lg hover:bg-sky-400"
          >
            reload application
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function AppWithErrorBoundary() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
