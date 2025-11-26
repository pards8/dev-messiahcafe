import { useState, useEffect, useCallback, useRef } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet-routing-machine/dist/leaflet-routing-machine.css';
import 'leaflet-routing-machine';
import { api } from '../lib/api';
import '../delivery-address.css';

// Fix default marker icons (Leaflet issue with bundlers)
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import messiahLocationIcon from '../../img/messiah-location.png';

const DefaultIcon = L.icon({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25,41],
  iconAnchor: [12,41],
  popupAnchor: [1,-34],
  tooltipAnchor: [16,-28],
  shadowSize: [41,41]
});
L.Marker.prototype.options.icon = DefaultIcon;

// Cafe coordinates
const CAFE_COORDS = { lat: 13.940311389221543, lng: 120.81131008879649 };

// Custom cafe marker icon using messiah-location.png
const CafeIcon = L.icon({
  iconUrl: messiahLocationIcon,
  iconSize: [50, 50],
  iconAnchor: [25, 50],
  popupAnchor: [0, -50],
  tooltipAnchor: [25, -25],
  className: 'cafe-marker'
});

// Custom customer marker icon (blue pin)
const CustomerIcon = L.divIcon({
  className: 'customer-marker',
  html: `<div style="
    width: 40px;
    height: 40px;
    background: #2563eb;
    border: 3px solid white;
    border-radius: 50% 50% 50% 0;
    transform: rotate(-45deg);
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    position: relative;
  ">
    <div style="
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(45deg);
      width: 20px;
      height: 20px;
      background: white;
      border-radius: 50%;
    "></div>
  </div>`,
  iconSize: [40, 40],
  iconAnchor: [20, 40],
  popupAnchor: [0, -40],
  tooltipAnchor: [20, -20]
});

// Component to capture map clicks
function LocationPicker({ onSelect }) {
  useMapEvents({
    click(e) {
      onSelect(e.latlng);
    }
  });
  return null;
}

// Component to handle routing
function RoutingControl({ customerLat, customerLng, map }) {
  const routingControlRef = useRef(null);
  const cafeMarkerRef = useRef(null);
  const customerMarkerRef = useRef(null);

  useEffect(() => {
    if (!map) return;

    // Always show cafe marker (only create once)
    if (!cafeMarkerRef.current) {
      cafeMarkerRef.current = L.marker([CAFE_COORDS.lat, CAFE_COORDS.lng], { icon: CafeIcon })
        .addTo(map)
        .bindPopup('☕ Messiah Café');
    }

    // Remove existing customer marker if any
    if (customerMarkerRef.current) {
      map.removeLayer(customerMarkerRef.current);
      customerMarkerRef.current = null;
    }

    // Only show route if customer location is valid and different from cafe
    const isCustomerLocationValid = typeof customerLat === 'number' && typeof customerLng === 'number';
    const isDifferentFromCafe = isCustomerLocationValid && 
      (Math.abs(customerLat - CAFE_COORDS.lat) > 0.0001 || Math.abs(customerLng - CAFE_COORDS.lng) > 0.0001);

    // Remove existing routing control if any
    if (routingControlRef.current) {
      map.removeControl(routingControlRef.current);
      routingControlRef.current = null;
    }

    if (isDifferentFromCafe) {
      // Create new routing control with route
      const routingControl = L.Routing.control({
        waypoints: [
          L.latLng(CAFE_COORDS.lat, CAFE_COORDS.lng), // Cafe (start)
          L.latLng(customerLat, customerLng) // Customer (destination)
        ],
        routeWhileDragging: false,
        addWaypoints: false,
        draggableWaypoints: false,
        fitSelectedRoutes: true,
        showAlternatives: false,
        lineOptions: {
          styles: [
            {
              color: '#2563eb', // Blue color
              weight: 5,
              opacity: 0.8
            }
          ]
        },
        createMarker: function(i, waypoint, n) {
          // Skip cafe marker (already shown), only create customer marker
          if (i === 0) {
            return null; // Don't create cafe marker, we already have it
          }
          // Custom marker for customer (blue)
          const marker = L.marker(waypoint.latLng, { icon: CustomerIcon });
          marker.bindPopup('📍 Delivery Location');
          customerMarkerRef.current = marker;
          return marker;
        }
      }).addTo(map);

      routingControlRef.current = routingControl;

      // Fit map to show both points and route
      routingControl.on('routesfound', function(e) {
        const routes = e.routes;
        if (routes && routes.length > 0) {
          const bounds = L.latLngBounds([
            [CAFE_COORDS.lat, CAFE_COORDS.lng],
            [customerLat, customerLng]
          ]);
          // Expand bounds slightly for better view
          bounds.extend([CAFE_COORDS.lat - 0.01, CAFE_COORDS.lng - 0.01]);
          bounds.extend([customerLat + 0.01, customerLng + 0.01]);
          map.fitBounds(bounds, { padding: [50, 50] });
        }
      });
    } else if (isCustomerLocationValid) {
      // Customer location same as cafe - just show customer marker
      customerMarkerRef.current = L.marker([customerLat, customerLng], { icon: CustomerIcon })
        .addTo(map)
        .bindPopup('📍 Delivery Location');
      
      // Fit to show both markers
      const bounds = L.latLngBounds([
        [CAFE_COORDS.lat, CAFE_COORDS.lng],
        [customerLat, customerLng]
      ]);
      map.fitBounds(bounds, { padding: [50, 50] });
    }

    return () => {
      if (routingControlRef.current && map) {
        map.removeControl(routingControlRef.current);
        routingControlRef.current = null;
      }
      if (customerMarkerRef.current && map) {
        map.removeLayer(customerMarkerRef.current);
        customerMarkerRef.current = null;
      }
    };
  }, [map, customerLat, customerLng]);

  return null;
}

// Component to get map instance
function MapContent({ customerLat, customerLng, onMapSelect }) {
  const map = useMap();

  return (
    <>
      <LocationPicker onSelect={onMapSelect} />
      <RoutingControl customerLat={customerLat} customerLng={customerLng} map={map} />
    </>
  );
}

export default function DeliveryAddressForm({
  initialValue,
  onSaved,
  saveEndpoint = '/customers/address',
  height = 320,
  title = 'Pin Your Delivery Location',
  onCancel
}) {
  // Use cafe coordinates as center, customer location for routing
  const [latlng, setLatlng] = useState(initialValue?.coords || CAFE_COORDS);
  const [loadingAddr, setLoadingAddr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [houseNumber, setHouseNumber] = useState(initialValue?.houseNumber || '');
  const [street, setStreet] = useState(initialValue?.street || '');
  const [barangay, setBarangay] = useState(initialValue?.barangay || '');
  const [city, setCity] = useState(initialValue?.city || '');
  const [province, setProvince] = useState(initialValue?.province || '');
  const [country, setCountry] = useState(initialValue?.country || 'Philippines');
  const lastFetchRef = useRef(0);

  const reverseGeocode = useCallback(async (ll) => {
    const now = Date.now();
    if (now - lastFetchRef.current < 800) return; // simple rate limit
    lastFetchRef.current = now;
    setLoadingAddr(true); setError('');
    try {
      // First try public Nominatim (avoid calling app API which may redirect on 401)
      const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(ll.lat)}&lon=${encodeURIComponent(ll.lng)}`;
      let addr = null;
      try {
        const r = await fetch(nomUrl, { headers: { 'Accept': 'application/json' } });
        if (r.ok) {
          const d = await r.json();
          addr = d.address || null;
        }
      } catch (e) {
        // swallow and fallback to server-side endpoint below
        addr = null;
      }

      if (!addr) {
        // Fallback to internal API reverse geocode (server-side). This is used only if public lookup fails.
        try {
          const data = await api(`/geo/reverse?lat=${ll.lat}&lng=${ll.lng}`);
          addr = data.address || null;
        } catch (e2) {
          // don't rethrow — show friendly message instead of allowing a redirect
          setError(e2?.message || 'Lookup error');
          addr = null;
        }
      }

      if (addr) {
        setStreet(addr.road || addr.residential || addr.neighbourhood || street);
        setBarangay(addr.suburb || addr.village || addr.hamlet || barangay);
        setCity(addr.city || addr.town || addr.municipality || addr.county || city);
        setProvince(addr.state || province);
        setCountry(addr.country || country);
      }
    } catch (e) {
      setError(e.message || 'Lookup error');
    } finally {
      setLoadingAddr(false);
    }
  }, [street, barangay, city, province, country]);

  const onMapSelect = (ll) => {
    setLatlng(ll);
    reverseGeocode(ll);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      if(!street.trim() || !barangay.trim() || !city.trim()){
        setError('Please fill Street, Barangay, and City.');
        setSaving(false);
        return;
      }
      const payload = {
        houseNumber: houseNumber.trim(),
        street: street.trim(),
        barangay: barangay.trim(),
        city: city.trim(),
        province: province.trim(),
        country: country.trim(),
        coords: { lat: latlng.lat, lng: latlng.lng }
      };
      const res = await api(saveEndpoint, { method: 'POST', auth: true, body: payload });
      if(onSaved) onSaved(res?.deliveryAddress || payload);
    } catch (e2) {
      const msg = e2?.message || 'Save failed';
      setError(msg);
    } finally { setSaving(false); }
  };

  return (
    <form className="addr-form addr-animate" onSubmit={submit}>
      <div className="addr-header">
        <h4 className="addr-title">{title}</h4>
        <p className="addr-sub">Tap the map to drop a pin. Edit any field below before saving.</p>
      </div>
      <div className="addr-map-wrapper" style={{height}}>
        <MapContainer 
          center={[(CAFE_COORDS.lat + latlng.lat) / 2, (CAFE_COORDS.lng + latlng.lng) / 2]} 
          zoom={13} 
          scrollWheelZoom 
          className="addr-map"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapContent 
            customerLat={latlng.lat} 
            customerLng={latlng.lng} 
            onMapSelect={onMapSelect} 
          />
        </MapContainer>
        {loadingAddr && <div className="addr-loading">Looking up address...</div>}
      </div>
      <div className="addr-fields-grid addr-stagger">
        <div className="addr-field">
          <label>House No. <span style={{color:'#6b7280', fontWeight:400}}>(optional)</span></label>
          <input value={houseNumber} onChange={e=>setHouseNumber(e.target.value)} placeholder="123" />
        </div>
        <div className="addr-field">
          <label>Street</label>
          <input value={street} onChange={e=>setStreet(e.target.value)} placeholder="Street" required />
        </div>
        <div className="addr-field">
          <label>Barangay</label>
          <input value={barangay} onChange={e=>setBarangay(e.target.value)} placeholder="Barangay" required />
        </div>
        <div className="addr-field">
          <label>City / Municipality</label>
          <input value={city} onChange={e=>setCity(e.target.value)} placeholder="City" required />
        </div>
        <div className="addr-field">
          <label>Province</label>
          <input value={province} onChange={e=>setProvince(e.target.value)} placeholder="Province" required />
        </div>
        <div className="addr-field">
          <label>Country</label>
          <input value={country} onChange={e=>setCountry(e.target.value)} placeholder="Country" required />
        </div>
      </div>
      {error && <div className="addr-error">{error}</div>}
      <div className="addr-actions">
        {onCancel && (
          <button
            type="button"
            className="addr-cancel-btn"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </button>
        )}
        <button type="submit" disabled={saving} className="addr-save-btn">
          {saving? 'Saving...' : 'Save Address'}
        </button>
      </div>
    </form>
  );
}
