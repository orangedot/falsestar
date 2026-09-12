function filterSatNOGSByGroup(jsonList, group) {
  if (!Array.isArray(jsonList)) return [];
  if (group === 'all') return jsonList;

  return jsonList.filter(item => {
    if (!item.tle1 || !item.tle2) return false;
    const name = (item.tle0 ? item.tle0.replace(/^0\s+/, '') : '').toUpperCase();
    const noradIdStr = String(item.norad_cat_id || item.tle1.substring(2, 7).trim());
    const noradNum = Number(noradIdStr);

    const isStarlink = name.includes('STARLINK') || (noradNum >= 44000 && noradNum <= 65000 && item.tle1.includes('U'));

    if (group === 'stations') {
      return noradIdStr === '25544' || noradIdStr === '48274' || name.includes('ISS') || name.includes('TIANGONG') || name.includes('STATION');
    }
    if (group === 'starlink') {
      return isStarlink;
    }
    if (group === 'visual') {
      const isStationOrPayload = noradIdStr === '25544' || noradIdStr === '48274' || noradIdStr === '20580' || noradIdStr === '27386' || noradIdStr === '25994' || name.includes('ISS') || name.includes('HST') || name.includes('ROCKET') || name.includes('R/B');
      return !isStarlink || isStationOrPayload;
    }
    return true;
  });
}

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const group = url.searchParams.get('group') || 'visual';

  const celestrakUrl = group === 'starlink'
    ? 'https://celestrak.org/NORAD/elements/supplemental/sup-gp.php?FILE=starlink&FORMAT=tle'
    : `https://celestrak.org/NORAD/elements/gp.php?GROUP=${group}&FORMAT=tle`;

  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'public, max-age=1800'
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers });
  }

  // 1. Try CelesTrak with 2.5s timeout
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(celestrakUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': '*/*'
      }
    });
    clearTimeout(timeout);

    if (res.ok) {
      const text = await res.text();
      if (text && text.includes('1 ')) {
        return new Response(text, { headers, status: 200 });
      }
    }
  } catch (err) {}

  // 2. Try SatNOGS API with group filtering
  try {
    const controller2 = new AbortController();
    const timeout2 = setTimeout(() => controller2.abort(), 3000);
    const res2 = await fetch('https://db.satnogs.org/api/tle/', {
      signal: controller2.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
      }
    });
    clearTimeout(timeout2);

    if (res2.ok) {
      const json = await res2.json();
      const filtered = filterSatNOGSByGroup(json, group);
      return new Response(JSON.stringify(filtered), {
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=1800'
        },
        status: 200
      });
    }
  } catch (err2) {}

  return new Response('Error fetching TLE', { headers, status: 502 });
}
