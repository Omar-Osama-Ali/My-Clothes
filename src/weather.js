// Open-Meteo: free, no API key. Location is requested only when the user asks.
const describe = code =>
  code === 0 ? 'Clear' : code <= 2 ? 'Partly cloudy' : code === 3 ? 'Overcast' : code <= 48 ? 'Fog'
  : code <= 67 ? 'Rain' : code <= 77 ? 'Snow' : code <= 82 ? 'Rain showers' : code <= 86 ? 'Snow showers' : 'Thunderstorm';

export function fromApi(data) {
  const c = data.current;
  const code = c.weather_code;
  return {
    temp: c.apparent_temperature ?? c.temperature_2m,
    air: c.temperature_2m,
    rainy: (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95,
    windy: c.wind_speed_10m >= 25,
    label: describe(code),
    auto: true, at: Date.now(),
  };
}

export async function fetchWeather() {
  const pos = await new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('This browser has no location support.'));
    navigator.geolocation.getCurrentPosition(res, () => rej(new Error('Location is off or was not allowed. Set the weather by hand below.')), { timeout: 10000, maximumAge: 600000 });
  });
  // Two decimals (about 1 km) is plenty for weather.
  const q = `latitude=${pos.coords.latitude.toFixed(2)}&longitude=${pos.coords.longitude.toFixed(2)}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto`;
  let r;
  try { r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: AbortSignal.timeout(10000) }); }
  catch { throw new Error('Could not reach the weather service. Set it by hand below.'); }
  if (!r.ok) throw new Error('The weather service returned an error. Set it by hand below.');
  return fromApi(await r.json());
}
