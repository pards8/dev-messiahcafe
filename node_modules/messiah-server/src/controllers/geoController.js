export async function reverseGeocode(req, res) {
  const { lat, lng } = req.query || {};
  if (lat == null || lng == null) return res.status(400).json({ message: 'lat and lng required' });
  try {
    const ua = process.env.NOMINATIM_USER_AGENT || 'Messiah-Cafe/1.0 (contact: admin@example.com)';
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', String(lat));
    url.searchParams.set('lon', String(lng));
    url.searchParams.set('addressdetails', '1');
    const fetchFn = globalThis.fetch || (await import('node-fetch')).default;
    const resp = await fetchFn(url.toString(), {
      headers: {
        'User-Agent': ua,
        'Accept-Language': 'en',
        'Referer': process.env.CLIENT_URL || 'http://localhost:5173'
      }
    });
    if (!resp.ok) {
      const text = await resp.text();
      return res.status(resp.status).json({ message: 'Upstream error', upstream: text.slice(0, 300) });
    }
    const data = await resp.json();
    res.json(data);
  } catch (e) {
    res.status(500).json({ message: 'Reverse geocode failed', error: String(e?.message || e) });
  }
}
