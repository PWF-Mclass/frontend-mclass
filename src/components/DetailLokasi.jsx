import { useCallback, useEffect, useMemo, useState } from "react";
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

  const [formState, setFormState] = useState({
    name: "",
    latitude: "",
    longitude: "",
    radius_m: "100",
  });
  const [formError, setFormError] = useState("");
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
    "Titik Presensi Kustom";
  const activeLocationSubtitle =
    activePreset?.subtitle ||
    `Koordinat tersimpan di server (${centerLat.toFixed(6)}, ${centerLng.toFixed(6)})`;

  const dynamicMapEmbedUrl = `https://maps.google.com/maps?q=${centerLat},${centerLng}&z=17&t=${mapLayer}&output=embed`;
  const dynamicMapExternalUrl = `https://www.google.com/maps/search/?api=1&query=${centerLat},${centerLng}`;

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
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        setFormState((prev) => ({
          ...prev,
          name: prev.name.trim() ? prev.name : "Lokasi GPS Perangkat Saya",
          latitude: String(lat),
          longitude: String(lng),
        }));
        setToast({
          open: true,
          title: "Koordinat GPS Diperoleh",
          message: `Lokasi terdeteksi pada ${lat}, ${lng}. Anda dapat menyimpannya ke daftar.`,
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

  const handleAddLocation = async ({ activateImmediately }) => {
    setFormError("");
    const trimmedName = formState.name.trim();
    const parsedLat = Number(formState.latitude);
    const parsedLng = Number(formState.longitude);
    const parsedRadius = Number.parseInt(formState.radius_m, 10);

    if (!trimmedName || trimmedName.length < 3) {
      setFormError("Nama lokasi wajib diisi minimal 3 karakter.");
      return;
    }
    if (
      !Number.isFinite(parsedLat) ||
      formState.latitude.trim() === "" ||
      parsedLat < -90 ||
      parsedLat > 90
    ) {
      setFormError("Latitude wajib berupa angka desimal antara -90 hingga 90.");
      return;
    }
    if (
      !Number.isFinite(parsedLng) ||
      formState.longitude.trim() === "" ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setFormError("Longitude wajib berupa angka desimal antara -180 hingga 180.");
      return;
    }
    if (!Number.isSafeInteger(parsedRadius) || parsedRadius < 1 || parsedRadius > 5000) {
      setFormError("Radius geofence harus berupa bilangan bulat 1–5000 meter.");
      return;
    }

    const newPreset = {
      id: `custom-${Date.now()}`,
      name: trimmedName,
      subtitle: "Lokasi kustom tersimpan di browser",
      latitude: Number(parsedLat.toFixed(6)),
      longitude: Number(parsedLng.toFixed(6)),
      radius_m: parsedRadius,
      isDefault: false,
    };

    const nextCustom = [...customLocations, newPreset];
    setCustomLocations(nextCustom);
    saveCustomLocations(nextCustom);
    setFormState({ name: "", latitude: "", longitude: "", radius_m: "100" });

    if (activateImmediately) {
      await handleActivateLocation(newPreset);
    } else {
      setToast({
        open: true,
        title: "Lokasi Ditambahkan ke Daftar",
        message: `"${newPreset.name}" berhasil disimpan ke daftar preset lokasi.`,
        type: "success",
      });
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
                Pilih lokasi preset, ambil koordinat GPS saat ini, atau kembalikan ke titik utama MTs Al-Ma'arif 02 Singosari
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

        {/* PANEL 2 KOLOM: KIRI PENYESUAIAN LOKASI (ARRAY + GPS FORM), KANAN INFO & PETA */}
        <section className="animate-item delay-200 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm md:p-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* KOLOM KIRI: Daftar Preset Lokasi & Form Penyesuaian */}
            <div className="flex flex-col gap-5 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold text-gray-900">
                    Pengaturan Lokasi Geofence
                  </h3>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    {locations.length} Preset
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-gray-500">
                  Klik <strong>Gunakan Lokasi Ini</strong> untuk langsung memperbarui titik presensi di database & aplikasi mobile siswa.
                </p>
              </div>

              {/* Array Daftar Preset Lokasi */}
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
                                isActive ? "bg-emerald-600 animate-pulse" : "bg-gray-300"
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
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10px] text-gray-600">
                            <span className="rounded bg-white px-1.5 py-0.5 border border-gray-200">
                              {Number(loc.latitude).toFixed(4)}, {Number(loc.longitude).toFixed(4)}
                            </span>
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 font-sans font-semibold text-blue-700">
                              Radius {loc.radius_m}m
                            </span>
                          </div>
                        </div>

                        {!loc.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomLocation(loc.id, loc.name)}
                            title="Hapus preset kustom"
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

              {/* Form Tambah / Ambil GPS Sekarang */}
              <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-gray-800">
                    Tambah Lokasi Baru / Uji Coba
                  </span>
                  <button
                    type="button"
                    onClick={handleGrabCurrentGps}
                    disabled={isLocatingGps}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-60"
                  >
                    {icons.gps}
                    {isLocatingGps ? "Mengambil GPS..." : "Ambil GPS Saya Sekarang"}
                  </button>
                </div>

                {formError && (
                  <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700">
                    {formError}
                  </div>
                )}

                <div className="space-y-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-gray-700">
                      Nama Lokasi
                    </label>
                    <input
                      type="text"
                      value={formState.name}
                      onChange={(e) => {
                        setFormState((p) => ({ ...p, name: e.target.value }));
                        if (formError) setFormError("");
                      }}
                      placeholder="Contoh: Gedung Vokasi UB Dieng Ruang 2"
                      className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 placeholder-gray-400 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-gray-700">
                        Latitude
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={formState.latitude}
                        onChange={(e) => {
                          setFormState((p) => ({ ...p, latitude: e.target.value }));
                          if (formError) setFormError("");
                        }}
                        placeholder="-7.9685"
                        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 font-mono text-xs text-gray-800 placeholder-gray-400 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-gray-700">
                        Longitude
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={formState.longitude}
                        onChange={(e) => {
                          setFormState((p) => ({ ...p, longitude: e.target.value }));
                          if (formError) setFormError("");
                        }}
                        placeholder="112.6115"
                        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 font-mono text-xs text-gray-800 placeholder-gray-400 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-gray-700">
                      Radius Geofence (meter)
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

                  <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => handleAddLocation({ activateImmediately: false })}
                      className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-xs font-bold text-gray-700 transition hover:bg-gray-100"
                    >
                      + Tambah ke Daftar
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(updatingLocationId) || !isAdmin}
                      onClick={() => handleAddLocation({ activateImmediately: true })}
                      className="rounded-lg bg-emerald-700 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Simpan & Aktifkan
                    </button>
                  </div>

                  {!isAdmin && (
                    <p className="text-[10px] font-medium text-amber-700">
                      * Mode lihat saja: hanya akun Admin yang dapat mengubah titik geofence di server.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* KOLOM KANAN: Info Bar 3 Kolom + Peta Dinamis */}
            <div className="flex flex-col gap-4 lg:col-span-7">
              {/* Info Strip 3 Kolom di Atas Peta (mengikuti referensi gambar) */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 sm:grid-cols-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                    Lokasi Aktif
                  </p>
                  <p className="mt-1 text-xs font-extrabold text-gray-900">
                    {activeLocationName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-700 font-semibold">
                    ● Sinkron dengan Mobile
                  </p>
                </div>

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                    Koordinat Pusat
                  </p>
                  <p className="mt-1 font-mono text-xs font-bold text-gray-900">
                    {centerLat.toFixed(6)}, {centerLng.toFixed(6)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-gray-500">
                    Titik pusat validasi GPS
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

              {/* Map Canvas dengan Floating Card Lokasi */}
              <div className="relative flex-1 min-h-[420px] overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
                <iframe
                  key={`${centerLat}-${centerLng}-${mapLayer}`}
                  title={`Peta ${activeLocationName}`}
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
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-700">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" />
                        Titik Presensi Aktif
                      </span>
                      <p className="mt-1 text-xs font-extrabold text-gray-900">
                        {activeLocationName}
                      </p>
                      <p className="mt-0.5 text-[10px] text-gray-500">
                        {activeLocationSubtitle}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-2 text-[10px]">
                    <span className="font-mono font-semibold text-gray-600">
                      Radius: {radiusM}m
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
                  <th className="px-4 py-3 text-left">Koordinat Terdeteksi</th>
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
                      <td className="px-4 py-3 font-mono text-gray-600">
                        {s.latitude !== null && s.longitude !== null
                          ? `${s.latitude}, ${s.longitude}`
                          : "—"}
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
