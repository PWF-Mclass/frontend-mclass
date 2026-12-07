import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "./dashboard/DashboardLayout";
import Toast from "./Toast";
import { useAuth } from "../context/AuthContext";
import {
  getRecapLocation,
  getSchoolConfig,
  updateSchoolGeofence,
} from "../services/dashboardService";

const CUSTOM_LOCATIONS_STORAGE_KEY = "mclass_geofence_presets_v1";

const DEFAULT_LOCATIONS = [
  {
    id: "mts-singosari",
    name: "MTs Al-Ma'arif 02 Singosari (Lokasi Asli)",
    subtitle: "Jl. Sidomulyo No.98, Panggung, Kec. Singosari, Kab. Malang",
    latitude: -7.8898,
    longitude: 112.6632,
    radius_m: 100,
    isDefault: true,
  },
  {
    id: "vokasi-ub-dieng",
    name: "Gedung Vokasi UB Dieng (Uji Coba)",
    subtitle: "Kampus Vokasi Universitas Brawijaya, Dieng, Kota Malang",
    latitude: -7.9685,
    longitude: 112.6115,
    radius_m: 150,
    isDefault: true,
  },
];

// ============ ICON MAP ============
const icons = {
  pin: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  ),
  search: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  ),
  user: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  ),
  warning: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <line x1="12" x2="12" y1="9" y2="13" />
      <line x1="12" x2="12.01" y1="17" y2="17" />
    </svg>
  ),
  external: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" x2="21" y1="14" y2="3" />
    </svg>
  ),
  gps: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      <circle cx="12" cy="12" r="7" />
    </svg>
  ),
  check: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  ),
  trash: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  ),
  plus: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
};

function loadSavedCustomLocations() {
  try {
    const raw = localStorage.getItem(CUSTOM_LOCATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        Number.isFinite(Number(item.latitude)) &&
        Number.isFinite(Number(item.longitude))
    );
  } catch {
    return [];
  }
}

function saveCustomLocations(customItems) {
  try {
    localStorage.setItem(CUSTOM_LOCATIONS_STORAGE_KEY, JSON.stringify(customItems));
  } catch {
    // Abaikan jika storage dibatasi browser
  }
}

function isSameCoordinates(aLat, aLng, bLat, bLng) {
  return (
    Math.abs(Number(aLat) - Number(bLat)) < 0.00025 &&
    Math.abs(Number(aLng) - Number(bLng)) < 0.00025
  );
}

function formatAttemptTime(isoStr) {
  if (!isoStr) return "—";
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;
  return (
    parsed.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta",
    }) + " WIB"
  );
}

function formatPhotonSubtitle(props = {}) {
  return [props.street, props.district, props.city || props.county, props.state]
    .filter(Boolean)
    .join(", ");
}

async function searchPlacesByName(query) {
  const trimmed = String(query || "").trim();
  if (trimmed.length < 2) return [];

  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(
      trimmed
    )}&lat=-7.96&lon=112.63&limit=6`;
    const res = await fetch(photonUrl);
    if (res.ok) {
      const json = await res.json();
      const features = Array.isArray(json?.features) ? json.features : [];
      if (features.length > 0) {
        return features
          .map((feature, idx) => {
            const coords = feature?.geometry?.coordinates;
            const props = feature?.properties || {};
            if (!Array.isArray(coords) || coords.length < 2) return null;
            const lng = Number(coords[0]);
            const lat = Number(coords[1]);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const name =
              props.name ||
              props.street ||
              props.city ||
              props.county ||
              trimmed;
            const subtitle = formatPhotonSubtitle(props) || "Indonesia";
            return {
              id: `photon-${props.osm_id || idx}-${lat.toFixed(4)}`,
              name,
              subtitle,
              latitude: Number(lat.toFixed(6)),
              longitude: Number(lng.toFixed(6)),
            };
          })
          .filter(Boolean);
      }
    }
  } catch {
    // Fallback ke Nominatim
  }

  try {
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
      trimmed
    )}&countrycodes=id&limit=5`;
    const res = await fetch(nominatimUrl);
    if (res.ok) {
      const rows = await res.json();
      if (Array.isArray(rows)) {
        return rows
          .map((row, idx) => {
            const lat = Number(row.lat);
            const lng = Number(row.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const parts = String(row.display_name || "").split(",");
            const name = parts[0]?.trim() || trimmed;
            const subtitle = parts.slice(1, 4).join(",").trim() || "Indonesia";
            return {
              id: `nom-${row.place_id || idx}`,
              name,
              subtitle,
              latitude: Number(lat.toFixed(6)),
              longitude: Number(lng.toFixed(6)),
            };
          })
          .filter(Boolean);
      }
    }
  } catch {
    // Abaikan error jaringan pencarian peta
  }

  return [];
}

async function reverseGeocodeName(lat, lng) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};
    const shortTitle =
      data?.name ||
      addr.building ||
      addr.amenity ||
      addr.road ||
      addr.suburb ||
      addr.village;
    const area = [addr.road, addr.suburb || addr.village, addr.city || addr.county]
      .filter(Boolean)
      .join(", ");
    return {
      name: shortTitle || "Lokasi GPS Perangkat Saya",
      subtitle: area || data?.display_name || "Lokasi GPS terdeteksi",
    };
  } catch {
    return null;
  }
}

export default function DetailLokasi() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [locData, setLocData] = useState(null);
  const [schoolConfig, setSchoolConfig] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const [customLocations, setCustomLocations] = useState(() =>
    loadSavedCustomLocations()
  );
  const [mapLayer, setMapLayer] = useState("m"); // 'm' = peta jalan, 'k' = satelit
  const [updatingLocationId, setUpdatingLocationId] = useState(null);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [isSavingNew, setIsSavingNew] = useState(false);

  // Form Lokasi Baru (tanpa input manual latitude & longitude)
  const [formState, setFormState] = useState({
    name: "",
    subtitle: "",
    radius_m: "100",
    resolvedLat: null,
    resolvedLng: null,
    sourceLabel: "",
  });
  const [formError, setFormError] = useState("");

  // Search bar di bagian Map
  const [mapSearchQuery, setMapSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearchingMap, setIsSearchingMap] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [mapPreviewPlace, setMapPreviewPlace] = useState(null);
  const searchBoxRef = useRef(null);

  const [toast, setToast] = useState({
    open: false,
    title: "",
    message: "",
    type: "success",
  });

  const locations = useMemo(
    () => [...DEFAULT_LOCATIONS, ...customLocations],
    [customLocations]
  );

  const fetchLocationState = useCallback(async () => {
    setIsLoading(true);
    try {
      const [recapRes, configRes] = await Promise.all([
        getRecapLocation().catch(() => null),
        getSchoolConfig().catch(() => null),
      ]);
      if (recapRes) setLocData(recapRes);
      if (configRes) setSchoolConfig(configRes);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLocationState();
  }, [fetchLocationState]);

  // Tutup dropdown saat klik di luar area search bar peta
  useEffect(() => {
    function handleClickOutside(e) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSearchDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced search untuk search bar pada bagian peta
  useEffect(() => {
    const trimmed = mapSearchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setIsSearchingMap(false);
      return;
    }

    let cancelled = false;
    setIsSearchingMap(true);
    const timer = setTimeout(async () => {
      const results = await searchPlacesByName(trimmed);
      if (!cancelled) {
        setSearchResults(results);
        setIsSearchingMap(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mapSearchQuery]);

  const monitoredStudents = locData?.monitored_students ?? 0;
  const outsideStudents = Array.isArray(locData?.outside) ? locData.outside : [];
  const radiusM =
    schoolConfig?.geofence?.radius_m ?? locData?.radius_m ?? 100;
  const centerLat = Number(
    schoolConfig?.geofence?.latitude ?? locData?.center?.latitude ?? -7.8898
  );
  const centerLng = Number(
    schoolConfig?.geofence?.longitude ?? locData?.center?.longitude ?? 112.6632
  );

  const activePreset = useMemo(() => {
    const exactMatch = locations.find(
      (loc) =>
        isSameCoordinates(loc.latitude, loc.longitude, centerLat, centerLng) &&
        Number(loc.radius_m) === Number(radiusM)
    );
    if (exactMatch) return exactMatch;
    return locations.find((loc) =>
      isSameCoordinates(loc.latitude, loc.longitude, centerLat, centerLng)
    );
  }, [locations, centerLat, centerLng, radiusM]);

  const activeLocationName =
    activePreset?.name ||
    schoolConfig?.school_name ||
    "Titik Presensi Aktif";
  const activeLocationSubtitle =
    activePreset?.subtitle || "Lokasi aktif tersimpan di database server";

  // Sumber peta: tampilkan preview hasil pencarian jika sedang memilih/mencari, atau lokasi aktif
  const isPreviewMode = Boolean(mapPreviewPlace);
  const dynamicMapEmbedUrl = mapPreviewPlace
    ? mapPreviewPlace.latitude !== null && mapPreviewPlace.longitude !== null
      ? `https://maps.google.com/maps?q=${mapPreviewPlace.latitude},${mapPreviewPlace.longitude}&z=17&t=${mapLayer}&output=embed`
      : `https://maps.google.com/maps?q=${encodeURIComponent(
          mapPreviewPlace.queryText || mapPreviewPlace.name
        )}&z=17&t=${mapLayer}&output=embed`
    : `https://maps.google.com/maps?q=${centerLat},${centerLng}&z=17&t=${mapLayer}&output=embed`;

  const dynamicMapExternalUrl = mapPreviewPlace
    ? mapPreviewPlace.latitude !== null && mapPreviewPlace.longitude !== null
      ? `https://www.google.com/maps/search/?api=1&query=${mapPreviewPlace.latitude},${mapPreviewPlace.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          mapPreviewPlace.queryText || mapPreviewPlace.name
        )}`
    : `https://www.google.com/maps/search/?api=1&query=${centerLat},${centerLng}`;

  const handleActivateLocation = async (loc) => {
    if (!isAdmin) {
      setToast({
        open: true,
        title: "Akses Terbatas",
        message: "Hanya akun Admin yang dapat mengubah titik geofence presensi.",
        type: "warning",
      });
      return;
    }

    setUpdatingLocationId(loc.id);
    try {
      const updatedConfig = await updateSchoolGeofence({
        latitude: Number(loc.latitude),
        longitude: Number(loc.longitude),
        radius_m: Number(loc.radius_m),
      });
      setSchoolConfig(updatedConfig);
      setMapPreviewPlace(null);
      const refreshedRecap = await getRecapLocation().catch(() => null);
      if (refreshedRecap) setLocData(refreshedRecap);

      setToast({
        open: true,
        title: "Lokasi Presensi Diperbarui",
        message: `Titik aktif sekarang dipindahkan ke "${loc.name}" (radius ${loc.radius_m}m).`,
        type: "success",
      });
    } catch (error) {
      setToast({
        open: true,
        title: "Gagal Mengubah Lokasi",
        message:
          error?.message || "Terjadi kesalahan saat menyimpan konfigurasi geofence.",
        type: "error",
      });
    } finally {
      setUpdatingLocationId(null);
    }
  };

  const handleGrabCurrentGps = () => {
    setFormError("");
    if (!navigator.geolocation) {
      setFormError("Browser Anda tidak mendukung fitur GPS / Geolocation.");
      return;
    }

    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const geoInfo = await reverseGeocodeName(lat, lng);

        setFormState((prev) => ({
          ...prev,
          name: prev.name.trim()
            ? prev.name
            : geoInfo?.name || "Lokasi GPS Perangkat Saya",
          subtitle: prev.subtitle.trim()
            ? prev.subtitle
            : geoInfo?.subtitle || "Terdeteksi otomatis dari GPS perangkat",
          resolvedLat: lat,
          resolvedLng: lng,
          sourceLabel: "GPS Perangkat Saat Ini",
        }));

        setMapPreviewPlace({
          name: formState.name.trim() || geoInfo?.name || "Lokasi GPS Perangkat Saya",
          subtitle: geoInfo?.subtitle || "Titik GPS perangkat Anda",
          latitude: lat,
          longitude: lng,
        });

        setToast({
          open: true,
          title: "Lokasi GPS Siap Digunakan",
          message: `Posisi perangkat berhasil dideteksi (${geoInfo?.name || "GPS Saat Ini"}). Klik Simpan untuk menyimpan.`,
          type: "info",
        });
        setIsLocatingGps(false);
      },
      (geoError) => {
        const msg =
          geoError.code === 1
            ? "Izin lokasi browser ditolak. Mohon izinkan akses lokasi pada browser."
            : "Gagal mengambil lokasi GPS perangkat saat ini. Pastikan GPS aktif.";
        setFormError(msg);
        setIsLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleMapSearchSubmit = async (e) => {
    e.preventDefault();
    const trimmed = mapSearchQuery.trim();
    if (!trimmed) return;

    setIsSearchingMap(true);
    const results = await searchPlacesByName(trimmed);
    setSearchResults(results);
    setIsSearchingMap(false);

    if (results.length > 0) {
      setShowSearchDropdown(true);
      setMapPreviewPlace(results[0]);
    } else {
      setShowSearchDropdown(false);
      setMapPreviewPlace({
        name: trimmed,
        subtitle: "Preview pencarian di Google Maps",
        latitude: null,
        longitude: null,
        queryText: trimmed,
      });
    }
  };

  const handleSelectSearchResult = (item) => {
    setMapSearchQuery(item.name);
    setShowSearchDropdown(false);
    setMapPreviewPlace(item);
  };

  const handleInsertPreviewToForm = (place = mapPreviewPlace) => {
    if (!place) return;
    setFormError("");
    setFormState((prev) => ({
      ...prev,
      name: place.name || prev.name,
      subtitle: place.subtitle || "",
      resolvedLat: place.latitude ?? null,
      resolvedLng: place.longitude ?? null,
      sourceLabel:
        place.latitude !== null && place.longitude !== null
          ? `Dari pencarian peta: ${place.name}`
          : "",
    }));
    setToast({
      open: true,
      title: "Dimasukkan ke Lokasi Baru",
      message: `"${place.name}" siap disimpan ke daftar lokasi presensi.`,
      type: "info",
    });
  };

  const handleAddLocation = async ({ activateImmediately }) => {
    setFormError("");
    const trimmedName = formState.name.trim();
    const trimmedSubtitle = formState.subtitle.trim();
    const parsedRadius = Number.parseInt(formState.radius_m, 10);

    if (!trimmedName || trimmedName.length < 3) {
      setFormError("Nama lokasi wajib diisi minimal 3 karakter.");
      return;
    }
    if (!Number.isSafeInteger(parsedRadius) || parsedRadius < 1 || parsedRadius > 5000) {
      setFormError("Radius geofence harus berupa bilangan bulat 1–5000 meter.");
      return;
    }

    setIsSavingNew(true);
    try {
      let targetLat = formState.resolvedLat;
      let targetLng = formState.resolvedLng;
      let resolvedSubtitle = trimmedSubtitle;

      // Jika belum punya titik dari search bar atau GPS, cari otomatis berdasarkan nama/alamat
      if (targetLat === null || targetLng === null) {
        const searchQuery = [trimmedName, trimmedSubtitle].filter(Boolean).join(", ");
        const matches = await searchPlacesByName(searchQuery);
        if (matches.length > 0) {
          targetLat = matches[0].latitude;
          targetLng = matches[0].longitude;
          if (!resolvedSubtitle) {
            resolvedSubtitle = matches[0].subtitle;
          }
        }
      }

      if (targetLat === null || targetLng === null) {
        setFormError(
          `Lokasi "${trimmedName}" tidak ditemukan otomatis di peta. Silakan cari area terdekat lewat Search Bar di atas Peta lalu klik "Masukkan ke Lokasi Baru", atau klik "Ambil GPS Saya Sekarang".`
        );
        return;
      }

      const newPreset = {
        id: `custom-${Date.now()}`,
        name: trimmedName,
        subtitle: resolvedSubtitle || "Lokasi kustom tersimpan di browser",
        latitude: Number(Number(targetLat).toFixed(6)),
        longitude: Number(Number(targetLng).toFixed(6)),
        radius_m: parsedRadius,
        isDefault: false,
      };

      const nextCustom = [...customLocations, newPreset];
      setCustomLocations(nextCustom);
      saveCustomLocations(nextCustom);
      setFormState({
        name: "",
        subtitle: "",
        radius_m: "100",
        resolvedLat: null,
        resolvedLng: null,
        sourceLabel: "",
      });

      if (activateImmediately) {
        await handleActivateLocation(newPreset);
      } else {
        setToast({
          open: true,
          title: "Lokasi Ditambahkan ke Daftar",
          message: `"${newPreset.name}" berhasil disimpan ke daftar pilihan di bawah.`,
          type: "success",
        });
      }
    } finally {
      setIsSavingNew(false);
    }
  };

  const handleRemoveCustomLocation = (id, name) => {
    const nextCustom = customLocations.filter((item) => item.id !== id);
    setCustomLocations(nextCustom);
    saveCustomLocations(nextCustom);
    setToast({
      open: true,
      title: "Preset Dihapus",
      message: `"${name}" dihapus dari daftar preset tersimpan.`,
      type: "info",
    });
  };

  return (
    <DashboardLayout>
      <main className="flex-1 overflow-y-auto p-4 md:p-6">
        {/* Header - Animasi Masuk */}
        <div className="animate-item delay-100 mt-2 mb-5 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Link
              to="/rekap-kelas"
              className="mt-1 flex h-7 w-7 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-50"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m12 19-7-7 7-7M19 12H5" />
              </svg>
            </Link>
            <div>
              <h2 className="text-xl font-extrabold text-gray-900">
                Detail & Penyesuaian Titik Lokasi Presensi
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Cari lokasi di peta, tambahkan lokasi baru di atas, atau pilih preset di bawah untuk mengaktifkan lokasi absensi
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activePreset?.id !== "mts-singosari" && (
              <button
                type="button"
                disabled={updatingLocationId === "mts-singosari" || !isAdmin}
                onClick={() => handleActivateLocation(DEFAULT_LOCATIONS[0])}
                className="flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-60"
              >
                ↺ Kembalikan ke Lokasi Asli
              </button>
            )}
            <a
              href={dynamicMapExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-800"
            >
              {icons.external}
              Buka di Google Maps
            </a>
          </div>
        </div>

        {/* PANEL 2 KOLOM: KIRI (ATAS = LOKASI BARU, BAWAH = PILIHAN), KANAN (INFO + SEARCH BAR + PETA) */}
        <section className="animate-item delay-200 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm md:p-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* KOLOM KIRI */}
            <div className="flex flex-col gap-5 lg:col-span-5">
              {/* 1. BAGIAN ATAS: Tambah Lokasi Baru / Uji Coba (tanpa input Latitude & Longitude) */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-gray-900">
                      Tambah Lokasi Baru / Uji Coba
                    </h3>
                    <p className="text-[11px] text-gray-500">
                      Cari tempat lewat peta di sebelah kanan atau pakai GPS perangkat
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGrabCurrentGps}
                    disabled={isLocatingGps}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-60"
                  >
                    {icons.gps}
                    {isLocatingGps ? "Mengambil GPS..." : "Ambil GPS Saya Sekarang"}
                  </button>
                </div>

                {formState.sourceLabel && (
                  <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                    <span className="truncate">📍 {formState.sourceLabel}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setFormState((p) => ({
                          ...p,
                          resolvedLat: null,
                          resolvedLng: null,
                          sourceLabel: "",
                        }))
                      }
                      className="shrink-0 text-[10px] font-bold text-emerald-700 hover:underline"
                    >
                      Reset
                    </button>
                  </div>
                )}

                {formError && (
                  <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700">
                    {formError}
                  </div>
                )}

                <div className="space-y-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-gray-700">
                      Nama Lokasi <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formState.name}
                      onChange={(e) => {
                        setFormState((p) => ({
                          ...p,
                          name: e.target.value,
                          // Reset resolved coords hanya jika user mengetik nama baru secara manual tanpa sumber peta/GPS
                          ...(p.sourceLabel ? {} : { resolvedLat: null, resolvedLng: null }),
                        }));
                        if (formError) setFormError("");
                      }}
                      placeholder="Contoh: Gedung Vokasi UB Dieng atau Kopi Kampus Malang"
                      className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 placeholder-gray-400 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold text-gray-700">
                        Alamat / Keterangan Area
                      </label>
                      <input
                        type="text"
                        value={formState.subtitle}
                        onChange={(e) => {
                          setFormState((p) => ({ ...p, subtitle: e.target.value }));
                          if (formError) setFormError("");
                        }}
                        placeholder="Contoh: Dieng, Kota Malang"
                        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 placeholder-gray-400 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-gray-700">
                        Radius (meter)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        value={formState.radius_m}
                        onChange={(e) => {
                          setFormState((p) => ({ ...p, radius_m: e.target.value }));
                          if (formError) setFormError("");
                        }}
                        placeholder="100"
                        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 placeholder-gray-400 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={isSavingNew}
                      onClick={() => handleAddLocation({ activateImmediately: false })}
                      className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-xs font-bold text-gray-700 transition hover:bg-gray-100 disabled:opacity-50"
                    >
                      {isSavingNew ? "Memproses..." : "+ Tambah ke Daftar"}
                    </button>
                    <button
                      type="button"
                      disabled={isSavingNew || Boolean(updatingLocationId) || !isAdmin}
                      onClick={() => handleAddLocation({ activateImmediately: true })}
                      className="rounded-lg bg-emerald-700 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSavingNew ? "Menyimpan..." : "Simpan & Aktifkan"}
                    </button>
                  </div>

                  {!isAdmin && (
                    <p className="text-[10px] font-medium text-amber-700">
                      * Mode lihat saja: hanya akun Admin yang dapat mengubah titik geofence di server.
                    </p>
                  )}
                </div>
              </div>

              {/* 2. BAGIAN BAWAH: Daftar Pilihan Lokasi Presensi */}
              <div>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-gray-900">
                      Daftar Pilihan Lokasi Presensi
                    </h3>
                    <p className="text-[11px] text-gray-500">
                      Pilih salah satu lokasi di bawah untuk mengaktifkan absensi di titik tersebut.
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    {locations.length} Pilihan
                  </span>
                </div>

                <div className="space-y-2.5">
                  {locations.map((loc) => {
                    const isActive =
                      activePreset?.id === loc.id ||
                      (!activePreset &&
                        isSameCoordinates(loc.latitude, loc.longitude, centerLat, centerLng));
                    const isBusy = updatingLocationId === loc.id;

                    return (
                      <div
                        key={loc.id}
                        className={`rounded-xl border p-3.5 transition-all ${
                          isActive
                            ? "border-emerald-500 bg-emerald-50/60 shadow-sm"
                            : "border-gray-200 bg-gray-50/40 hover:border-gray-300 hover:bg-white"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  isActive ? "animate-pulse bg-emerald-600" : "bg-gray-300"
                                }`}
                              />
                              <h4 className="text-xs font-bold text-gray-900">
                                {loc.name}
                              </h4>
                              {isActive && (
                                <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[9px] font-bold text-white">
                                  Sedang Aktif
                                </span>
                              )}
                            </div>
                            {loc.subtitle && (
                              <p className="mt-1 text-[11px] text-gray-500">
                                {loc.subtitle}
                              </p>
                            )}
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px]">
                              <span className="rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
                                Radius {loc.radius_m}m
                              </span>
                            </div>
                          </div>

                          {!loc.isDefault && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomLocation(loc.id, loc.name)}
                              title="Hapus lokasi dari daftar"
                              className="rounded-md p-1 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                            >
                              {icons.trash}
                            </button>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-end">
                          <button
                            type="button"
                            disabled={isActive || isBusy || !isAdmin}
                            onClick={() => handleActivateLocation(loc)}
                            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                              isActive
                                ? "cursor-default border border-emerald-300 bg-white text-emerald-700"
                                : "bg-emerald-700 text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                            }`}
                          >
                            {isActive ? (
                              <>
                                {icons.check}
                                Lokasi Sedang Digunakan
                              </>
                            ) : isBusy ? (
                              "Menerapkan Lokasi..."
                            ) : (
                              "Gunakan Lokasi Ini"
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* KOLOM KANAN: Info Strip + Search Bar Peta + Peta Dinamis */}
            <div className="flex flex-col gap-3.5 lg:col-span-7">
              {/* Info Strip 3 Kolom di Atas Peta */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 sm:grid-cols-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                    Lokasi Aktif Saat Ini
                  </p>
                  <p className="mt-1 text-xs font-extrabold text-gray-900">
                    {activeLocationName}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                    ● Sinkron dengan Mobile
                  </p>
                </div>

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                    Alamat / Wilayah
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs font-semibold text-gray-800">
                    {activeLocationSubtitle}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                    Radius & Mode Peta
                  </p>
                  <p className="mt-1 text-xs font-extrabold text-blue-700">
                    Radius {radiusM} Meter
                  </p>
                  <div className="mt-1 inline-flex rounded-md border border-gray-200 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setMapLayer("m")}
                      className={`rounded px-2 py-0.5 text-[10px] font-bold transition ${
                        mapLayer === "m"
                          ? "bg-emerald-700 text-white"
                          : "text-gray-600 hover:bg-gray-100"
                      }`}
                    >
                      Peta
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapLayer("k")}
                      className={`rounded px-2 py-0.5 text-[10px] font-bold transition ${
                        mapLayer === "k"
                          ? "bg-emerald-700 text-white"
                          : "text-gray-600 hover:bg-gray-100"
                      }`}
                    >
                      Satelit
                    </button>
                  </div>
                </div>
              </div>

              {/* Search Bar pada Bagian Peta agar bisa langsung dimasukkan ke Lokasi Baru */}
              <div ref={searchBoxRef} className="relative z-20">
                <form
                  onSubmit={handleMapSearchSubmit}
                  className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-2.5 shadow-sm sm:flex-row sm:items-center"
                >
                  <div className="relative flex-1">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                      {icons.search}
                    </span>
                    <input
                      type="text"
                      value={mapSearchQuery}
                      onFocus={() => {
                        if (searchResults.length > 0) setShowSearchDropdown(true);
                      }}
                      onChange={(e) => {
                        setMapSearchQuery(e.target.value);
                        setShowSearchDropdown(true);
                      }}
                      placeholder="Cari nama tempat, gedung, sekolah, atau alamat di peta..."
                      className="w-full rounded-lg border border-gray-200 bg-gray-50 py-2 pl-9 pr-3 text-xs text-gray-800 placeholder-gray-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSearchingMap}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {isSearchingMap ? "Mencari..." : "Cari di Peta"}
                  </button>
                </form>

                {/* Dropdown Hasil Pencarian Tempat */}
                {showSearchDropdown && mapSearchQuery.trim().length >= 2 && (
                  <div className="absolute left-0 right-0 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl">
                    {isSearchingMap ? (
                      <p className="px-3 py-2.5 text-xs text-gray-400">
                        Mencari lokasi di peta...
                      </p>
                    ) : searchResults.length === 0 ? (
                      <div className="px-3 py-2.5 text-xs text-gray-500">
                        <p>
                          Tidak ada hasil persis di peta publik untuk{" "}
                          <strong>"{mapSearchQuery.trim()}"</strong>.
                        </p>
                        <p className="mt-1 text-[11px] text-gray-400">
                          Tekan <strong>Cari di Peta</strong> untuk preview di Google Maps, atau gunakan{" "}
                          <strong>Ambil GPS Saya Sekarang</strong> jika sedang berada di lokasi tersebut.
                        </p>
                      </div>
                    ) : (
                      searchResults.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 transition hover:bg-emerald-50/70"
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectSearchResult(item)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="truncate text-xs font-bold text-gray-900">
                              {item.name}
                            </p>
                            <p className="truncate text-[11px] text-gray-500">
                              {item.subtitle}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectSearchResult(item);
                              handleInsertPreviewToForm(item);
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-600 bg-white px-2.5 py-1 text-[10px] font-bold text-emerald-700 transition hover:bg-emerald-700 hover:text-white"
                          >
                            {icons.plus}
                            Masukkan ke Lokasi Baru
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Banner Preview Lokasi Hasil Pencarian + Tombol Masukkan ke Lokasi Baru */}
                {mapPreviewPlace && (
                  <div className="mt-2 flex flex-col items-start justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                        Hasil Pencarian Peta
                      </p>
                      <p className="truncate text-xs font-extrabold text-gray-900">
                        {mapPreviewPlace.name}
                      </p>
                      <p className="truncate text-[11px] text-gray-600">
                        {mapPreviewPlace.subtitle}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleInsertPreviewToForm(mapPreviewPlace)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-800"
                      >
                        {icons.plus}
                        Masukkan ke Lokasi Baru
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapPreviewPlace(null)}
                        className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-gray-600 hover:bg-gray-100"
                      >
                        Tutup Preview
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Map Canvas dengan Floating Card Lokasi */}
              <div className="relative min-h-[430px] flex-1 overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
                <iframe
                  key={dynamicMapEmbedUrl}
                  title={`Peta ${isPreviewMode ? mapPreviewPlace.name : activeLocationName}`}
                  src={dynamicMapEmbedUrl}
                  className="absolute inset-0 h-full w-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />

                {/* Kartu Info Mengambang di Pojok Bawah Kiri */}
                <div className="pointer-events-auto absolute bottom-3 left-3 z-10 max-w-xs rounded-xl border border-gray-200 bg-white/95 p-3 shadow-lg backdrop-blur-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold ${
                          isPreviewMode
                            ? "bg-blue-100 text-blue-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 animate-pulse rounded-full ${
                            isPreviewMode ? "bg-blue-600" : "bg-emerald-600"
                          }`}
                        />
                        {isPreviewMode ? "Preview Pencarian Peta" : "Titik Presensi Aktif"}
                      </span>
                      <p className="mt-1 text-xs font-extrabold text-gray-900">
                        {isPreviewMode ? mapPreviewPlace.name : activeLocationName}
                      </p>
                      <p className="mt-0.5 text-[10px] text-gray-500">
                        {isPreviewMode ? mapPreviewPlace.subtitle : activeLocationSubtitle}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-2 text-[10px]">
                    <span className="font-semibold text-gray-600">
                      Radius aktif: {radiusM}m
                    </span>
                    <a
                      href={dynamicMapExternalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-emerald-700 hover:underline"
                    >
                      Lihat peta lebih besar →
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2 STAT CARDS - Animasi Masuk */}
        <div className="animate-item delay-300 mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-gray-200 border-l-4 border-l-blue-500 bg-white p-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold tracking-wide text-gray-600">
                  Siswa Terpantau Dalam Radius
                </p>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-gray-900">
                    {monitoredStudents}
                  </span>
                  <span className="text-xs font-semibold text-gray-500">Siswa</span>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Dalam radius geofence ({radiusM} meter)
                </p>
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                {icons.user}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 border-l-4 border-l-red-500 bg-white p-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold tracking-wide text-gray-600">
                  Di Luar Radius
                </p>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-red-600">
                    {outsideStudents.length}
                  </span>
                  <span className="text-xs font-semibold text-gray-500">Siswa</span>
                </div>
                <p className="mt-1 text-xs text-red-600">
                  {outsideStudents.length > 0
                    ? "Perlu tindak lanjut"
                    : "Tidak ada pelanggaran radius hari ini"}
                </p>
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600">
                {icons.warning}
              </div>
            </div>
          </div>
        </div>

        {/* TABEL SISWA DI LUAR RADIUS - Animasi Masuk */}
        <section className="animate-item delay-400 mt-4 rounded-xl border border-gray-200 bg-white transition-all duration-300 hover:shadow-md">
          <div className="flex flex-col items-start justify-between gap-3 border-b border-gray-100 p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 text-red-500">{icons.warning}</span>
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Siswa Terdeteksi di Luar Radius
                </h3>
                <p className="mt-0.5 text-[10px] text-gray-500">
                  Daftar siswa yang mencoba melakukan presensi di luar radius geofence hari ini
                </p>
              </div>
            </div>
            <span className="rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-bold text-red-700">
              {outsideStudents.length} Siswa
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="px-4 py-3 text-left">Nama Siswa</th>
                  <th className="px-4 py-3 text-center">Kelas</th>
                  <th className="px-4 py-3 text-center">Jarak</th>
                  <th className="px-4 py-3 text-center">Waktu</th>
                  <th className="px-4 py-3 text-left">Lokasi Terdeteksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-xs text-gray-400">
                      Memuat data geolokasi dari database...
                    </td>
                  </tr>
                ) : outsideStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-xs text-gray-400">
                      Tidak ada siswa yang terdeteksi melakukan presensi di luar radius hari ini.
                    </td>
                  </tr>
                ) : (
                  outsideStudents.map((s) => (
                    <tr key={s.attempt_id} className="transition-colors hover:bg-gray-50/50">
                      <td className="px-4 py-3 font-semibold text-gray-900">
                        <Link
                          to={`/validasi-wajah/${s.attempt_id}`}
                          className="hover:text-emerald-700 hover:underline"
                        >
                          {s.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          {s.class?.name || "-"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-red-600">
                        {s.distance_m !== null && s.distance_m !== undefined
                          ? `${Math.round(s.distance_m)} m dari pusat`
                          : "Di luar radius"}
                      </td>
                      <td className="px-4 py-3 text-center text-gray-700">
                        {formatAttemptTime(s.attempted_at)}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {s.latitude !== null && s.longitude !== null ? (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${s.latitude},${s.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                          >
                            Lihat titik di Maps {icons.external}
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <Toast
          isOpen={toast.open}
          onClose={() => setToast({ ...toast, open: false })}
          title={toast.title}
          message={toast.message}
          type={toast.type}
        />
      </main>
    </DashboardLayout>
  );
}
