import * as satellite from 'satellite.js';
import * as SunCalc from 'suncalc';

self.onmessage = async (e) => {
  const { tles, lat, lng, hourHorizon, dayHorizon, minElevation } = e.data;
  const foundFlares = [];
  const nowTime = Date.now();
  const now = new Date();

  // Strictly limit calculation horizon to 12 hours max from now
  const hoursLimit = Math.min(12, hourHorizon || (dayHorizon ? dayHorizon * 24 : 12));
  const endTime = new Date(now.getTime() + hoursLimit * 60 * 60 * 1000);
  const totalSats = tles.length;

  // Pre-calculate observer twilight/night flag for all 2-minute steps
  // Observer is in darkness when Sun is below local horizon (altitude < 0 rad)
  const timeSteps = [];
  for (let d = new Date(now); d <= endTime; d.setMinutes(d.getMinutes() + 2)) {
    const sunPos = SunCalc.getPosition(d, lat, lng);
    timeSteps.push({
      date: new Date(d),
      isNight: sunPos.altitude < 0.0 // Sun below horizon (sunset / twilight / night)
    });
  }

  const observerGd = {
    longitude: satellite.degreesToRadians(lng),
    latitude: satellite.degreesToRadians(lat),
    height: 0
  };

  const MAX_FLARES_LIMIT = 250;

  const stats = {
    totalSats,
    skippedHighOrbit: 0,
    skippedDaylightSteps: 0,
    skippedBelowElevationSteps: 0,
    skippedEclipsedShadowSteps: 0,
    foundFlaresCount: 0
  };

  for (let i = 0; i < totalSats; i++) {
    try {
      const sat = tles[i];
      if (!sat || !sat.line1 || !sat.line2) continue;

      let satrec;
      try {
        satrec = satellite.twoline2satrec(sat.line1, sat.line2);
      } catch (err) {
        continue;
      }

      if (!satrec) continue;

      // Fix A: Filter out High-Orbit Satellites (HEO/GEO, Mean Motion < 11.0 revs/day)
      // LEO satellites have mean motion > 11.0 revs/day (period < 130 mins, altitude < 2,000 km)
      // In satellite.js v5+, mean motion is stored in satrec.no (rad/min)
      const rawNo = (satrec.no !== undefined && !isNaN(satrec.no)) ? satrec.no : satrec.no_kozai;
      const meanMotionRevsPerDay = (rawNo !== undefined && !isNaN(rawNo)) ? rawNo * (720 / Math.PI) : 15.0;

      if (meanMotionRevsPerDay < 11.0) {
        stats.skippedHighOrbit++;
        continue;
      }

      if (i % 25 === 0 || i === totalSats - 1) {
        const pct = Math.round(((i + 1) / totalSats) * 100);
        try {
          self.postMessage({ type: 'PROGRESS', percent: pct, count: foundFlares.length });
        } catch (err) {}
      }

      for (let tIdx = 0; tIdx < timeSteps.length; tIdx++) {
        const step = timeSteps[tIdx];
        if (!step.isNight) {
          stats.skippedDaylightSteps++;
          continue;
        }

        const d = step.date;
        const positionAndVelocity = satellite.propagate(satrec, d);

        if (positionAndVelocity && positionAndVelocity.position && typeof positionAndVelocity.position !== 'boolean') {
          const gmst = satellite.gstime(d);
          const positionGd = satellite.eciToGeodetic(positionAndVelocity.position, gmst);

          const positionEcf = satellite.eciToEcf(positionAndVelocity.position, gmst);
          const lookAngles = satellite.ecfToLookAngles(observerGd, positionEcf);
          const elevationDeg = lookAngles.elevation * (180 / Math.PI);

          if (elevationDeg >= minElevation) {
            const satLat = satellite.degreesLat(positionGd.latitude);
            const satLng = satellite.degreesLong(positionGd.longitude);
            const satSunPos = SunCalc.getPosition(d, satLat, satLng);

            // Satellite is illuminated by sunlight (not eclipsed in deep Earth shadow)
            if (satSunPos && satSunPos.altitude > -0.08) {
              let maxEl = elevationDeg;
              let maxAz = lookAngles.azimuth * (180 / Math.PI);
              let peakTime = new Date(d);

              const searchStart = new Date(d.getTime() - 3 * 60 * 1000);
              const searchEnd = new Date(d.getTime() + 3 * 60 * 1000);

              for (let fine = new Date(searchStart); fine <= searchEnd; fine.setSeconds(fine.getSeconds() + 15)) {
                const finePv = satellite.propagate(satrec, fine);
                if (finePv && finePv.position && typeof finePv.position !== 'boolean') {
                  const fineGmst = satellite.gstime(fine);
                  const fineEcf = satellite.eciToEcf(finePv.position, fineGmst);
                  const fineLook = satellite.ecfToLookAngles(observerGd, fineEcf);
                  const fineElDeg = fineLook.elevation * (180 / Math.PI);

                  if (fineElDeg > maxEl) {
                    maxEl = fineElDeg;
                    maxAz = fineLook.azimuth * (180 / Math.PI);
                    peakTime = new Date(fine);
                  }
                }
              }

              const pathPoints = [];
              const passStart = new Date(peakTime.getTime() - 4 * 60 * 1000);
              const passEnd = new Date(peakTime.getTime() + 4 * 60 * 1000);
              let actualPassEndTime = peakTime.getTime() + 2 * 60 * 1000;

              for (let pTime = new Date(passStart); pTime <= passEnd; pTime.setSeconds(pTime.getSeconds() + 25)) {
                const pPv = satellite.propagate(satrec, pTime);
                if (pPv && pPv.position && typeof pPv.position !== 'boolean') {
                  const pGmst = satellite.gstime(pTime);
                  const pEcf = satellite.eciToEcf(pPv.position, pGmst);
                  const pLook = satellite.ecfToLookAngles(observerGd, pEcf);
                  const pElDeg = pLook.elevation * (180 / Math.PI);

                  if (pElDeg > 5) {
                    pathPoints.push({
                      azimuth: Math.round(pLook.azimuth * (180 / Math.PI) * 10) / 10,
                      elevation: Math.round(pElDeg * 10) / 10,
                      timeOffsetSec: Math.round((pTime.getTime() - peakTime.getTime()) / 1000)
                    });
                    if (pTime.getTime() > actualPassEndTime) {
                      actualPassEndTime = pTime.getTime();
                    }
                  }
                }
              }

              if (actualPassEndTime > nowTime - 15000) {
                const flareObj = {
                  name: sat.name,
                  noradId: sat.noradId,
                  time: peakTime.getTime(),
                  endTime: actualPassEndTime,
                  elevation: Math.round(maxEl * 10) / 10,
                  azimuth: Math.round(maxAz * 10) / 10,
                  pathPoints: pathPoints
                };

                foundFlares.push(flareObj);

                try {
                  self.postMessage({
                    type: 'STREAM_PASS',
                    pass: flareObj,
                    count: foundFlares.length,
                    percent: Math.round(((i + 1) / totalSats) * 100)
                  });
                } catch (err) {}
              }

              // Skip forward 30 minutes in search step index
              tIdx += 15;
            } else {
              stats.skippedEclipsedShadowSteps++;
            }
          } else {
            stats.skippedBelowElevationSteps++;
          }
        }
      }
    } catch (satErr) {}
  }

  stats.foundFlaresCount = foundFlares.length;

  try {
    self.postMessage({ type: 'DONE', flares: foundFlares, stats });
  } catch (err) {
    self.postMessage({ type: 'DONE', flares: [] });
  }
};
