/**
 * Internet tools. Free public APIs, no key, no account. Each one receives only
 * a place name or a topic, never the user's message, name, notes or memory.
 */
export const OTHER_LINKS = Object.freeze(['www.lenskart.com']); // opened by the user only, never fetched
export const LIVE_HOSTS = Object.freeze([
  'geocoding-api.open-meteo.com',
  'api.open-meteo.com',
  'air-quality-api.open-meteo.com',
  'en.wikipedia.org',
]);

async function getJson(url, { fetchImpl, timeoutMs = 7000, calls }) {
  const u = new URL(url);
  if (!LIVE_HOSTS.includes(u.hostname)) throw new Error('HOST_NOT_ALLOWED');
  let lastErr;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const t0 = Date.now();
    try {
      const res = await fetchImpl(url, { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      calls.push({ host: u.hostname, attempt, ok: Boolean(res.ok), ms: Date.now() - t0 });
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      return await res.json();
    } catch (err) {
      if (!calls.length || calls[calls.length - 1].attempt !== attempt || calls[calls.length - 1].host !== u.hostname) {
        calls.push({ host: u.hostname, attempt, ok: false, ms: Date.now() - t0 });
      }
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

async function findPlace(place, ctx) {
  const j = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=${encodeURIComponent(place)}`, ctx);
  const p = j?.results?.[0];
  return p ? { name: p.name, country: p.country || '', latitude: p.latitude, longitude: p.longitude } : null;
}

const SKY = (code) => (code === 0 ? 'clear' : code <= 3 ? 'partly cloudy' : code <= 48 ? 'foggy' : code <= 67 ? 'rainy' : code <= 77 ? 'snowy' : code <= 82 ? 'showery' : 'stormy');

export async function getWeather({ place }, ctx) {
  const p = await findPlace(place, ctx);
  if (!p) return { found: false, place };
  const j = await getJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,apparent_temperature,weather_code,uv_index&daily=precipitation_probability_max,uv_index_max&forecast_days=1&timezone=auto`,
    ctx
  );
  return {
    found: true,
    place: p.name,
    tempC: Math.round(j.current.temperature_2m),
    feelsC: Math.round(j.current.apparent_temperature),
    sky: SKY(j.current.weather_code),
    rainPct: j.daily?.precipitation_probability_max?.[0] ?? null,
    uv: Number.isFinite(j.current?.uv_index) ? Math.round(j.current.uv_index) : null,
    uvMax: Number.isFinite(j.daily?.uv_index_max?.[0]) ? Math.round(j.daily.uv_index_max[0]) : null,
    source: 'Open-Meteo',
  };
}

/** WHO UV index bands. Eye protection is advised from 3 (moderate) upward. */
export function uvBand(uv) {
  return uv <= 2 ? 'low' : uv <= 5 ? 'moderate' : uv <= 7 ? 'high' : uv <= 10 ? 'very high' : 'extreme';
}

export function aqiBand(aqi) {
  return aqi <= 50 ? 'good' : aqi <= 100 ? 'moderate' : aqi <= 150 ? 'unhealthy for sensitive groups' : aqi <= 200 ? 'unhealthy' : aqi <= 300 ? 'very unhealthy' : 'hazardous';
}

export async function getAirQuality({ place }, ctx) {
  const p = await findPlace(place, ctx);
  if (!p) return { found: false, place };
  const j = await getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${p.latitude}&longitude=${p.longitude}&current=us_aqi,pm2_5&timezone=auto`, ctx);
  const aqi = Math.round(j.current.us_aqi);
  return { found: Number.isFinite(aqi), place: p.name, usAqi: aqi, band: aqiBand(aqi), source: 'Open-Meteo (model estimate, US AQI scale)' };
}

export async function lookUpTopic({ topic }, ctx) {
  const s = await getJson(`https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=1&srsearch=${encodeURIComponent(topic)}`, ctx);
  const title = s?.query?.search?.[0]?.title || topic;
  const j = await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, ctx);
  const extract = String(j.extract || '');
  // First sentence only, as a short lookup with its source named.
  const first = (extract.match(/^.{20,260}?[.!?](?=\s|$)/) || [extract.slice(0, 220)])[0];
  return { found: Boolean(first), title: j.title || title, summary: first, url: j.content_urls?.desktop?.page || '', source: 'Wikipedia' };
}
