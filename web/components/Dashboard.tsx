"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Bell,
  Check,
  Clock,
  ExternalLink,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import type { CheckInterval, DealSource, FoundDeal, Profile, Tracker } from "@/lib/types";

const SOURCE_OPTIONS: DealSource[] = [
  "akakce",
  "donanimarsivi",
  "donanimhaber",
  "amazon",
  "trendyol",
  "hepsiburada",
  "n11",
];

const SOURCE_LABELS: Record<DealSource, string> = {
  akakce: "Akakçe",
  donanimarsivi: "Donanım Arşivi",
  donanimhaber: "DonanımHaber",
  amazon: "Amazon TR",
  trendyol: "Trendyol",
  hepsiburada: "Hepsiburada",
  n11: "N11",
};

const INTERVAL_OPTIONS: CheckInterval[] = [15, 30, 60];
const AUTO_REFRESH_SECONDS = 900; // 15 dakika

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatPriceTRY(value: number): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatRelativeDate(iso?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatSourceBadge(source?: string | null): string {
  if (!source) return "Kaynak";
  if (source in SOURCE_LABELS) {
    return SOURCE_LABELS[source as DealSource];
  }
  return source;
}

function formatWarranty(warrantyType?: string | null): string {
  switch (warrantyType) {
    case "official_distributor":
      return "Distribütör garantisi doğrulandı";
    case "importer":
      return "İthalatçı garantili";
    case "none":
      return "Garanti yok";
    default:
      return "Garanti bilgisi teyit edilemedi";
  }
}

export default function Dashboard() {
  const router = useRouter();

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [trackers, setTrackers] = useState<Tracker[]>([]);
  const [deals, setDeals] = useState<FoundDeal[]>([]);
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean>(true);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // 1) WhatsApp Phone Form State
  const [phoneInput, setPhoneInput] = useState("");
  const [savingPhone, setSavingPhone] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [editingPhoneValue, setEditingPhoneValue] = useState("");
  const [savingProfileEdit, setSavingProfileEdit] = useState(false);

  // 2) Tracker Form State
  const [keyword, setKeyword] = useState("");
  const [selectedSources, setSelectedSources] = useState<DealSource[]>([
    "akakce",
    "donanimarsivi",
  ]);
  const [maxPrice, setMaxPrice] = useState("");
  const [checkInterval, setCheckInterval] = useState<CheckInterval>(15);
  const [selectedProfileId, setSelectedProfileId] = useState<string>("");
  const [savingTracker, setSavingTracker] = useState(false);

  // 3) Tracker List Filter State
  const [trackerFilter, setTrackerFilter] = useState<"all" | "active" | "paused">("all");
  const [profileFilter, setProfileFilter] = useState<string>("all");
  const [trackerSearch, setTrackerSearch] = useState("");
  const [nextRefreshSeconds, setNextRefreshSeconds] = useState(AUTO_REFRESH_SECONDS);
  const [dealSearch, setDealSearch] = useState("");
  const [dealSourceFilter, setDealSourceFilter] = useState("all");
  const [deletingDeals, setDeletingDeals] = useState(false);

  // Tracker Inline Edit State
  const [editingTrackerId, setEditingTrackerId] = useState<string | null>(null);
  const [editKeyword, setEditKeyword] = useState("");
  const [editMaxPrice, setEditMaxPrice] = useState("");
  const [editSources, setEditSources] = useState<DealSource[]>([]);
  const [editInterval, setEditInterval] = useState<CheckInterval>(15);
  const [editUserId, setEditUserId] = useState<string>("");
  const [savingTrackerEdit, setSavingTrackerEdit] = useState(false);

  const showToast = useCallback(
    (type: "success" | "error", message: string) => {
      setToast({ type, message });
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 4000);
    },
    []
  );

  const fetchAllData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [profilesRes, trackersRes, dealsRes] = await Promise.all([
        fetch("/api/profiles"),
        fetch("/api/trackers"),
        fetch("/api/deals"),
      ]);

      if (
        profilesRes.status === 401 ||
        trackersRes.status === 401 ||
        dealsRes.status === 401
      ) {
        router.refresh();
        return;
      }

      const [profilesJson, trackersJson, dealsJson] = await Promise.all([
        profilesRes.json(),
        trackersRes.json(),
        dealsRes.json(),
      ]);

      const configured =
        profilesJson.configured !== false &&
        trackersJson.configured !== false &&
        dealsJson.configured !== false;
      setSupabaseConfigured(configured);

      if (Array.isArray(profilesJson.data)) {
        setProfiles(profilesJson.data);
        setSelectedProfileId((prev) =>
          prev || (profilesJson.data[0]?.id ?? "")
        );
      }
      if (Array.isArray(trackersJson.data)) setTrackers(trackersJson.data);
      if (Array.isArray(dealsJson.data)) setDeals(dealsJson.data);
      setNextRefreshSeconds(AUTO_REFRESH_SECONDS);

      const firstError =
        profilesJson.error || trackersJson.error || dealsJson.error;
      if (firstError && configured) {
        showToast("error", firstError);
      }
    } catch {
      showToast("error", "Veriler yüklenirken bağlantı hatası oluştu.");
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, [router, showToast]);

  useEffect(() => {
    fetchAllData(false);
  }, [fetchAllData]);

  // 15 dakikada bir otomatik yenileme ve geri sayım
  useEffect(() => {
    const timer = setInterval(() => {
      setNextRefreshSeconds((prev) => {
        if (prev <= 1) {
          fetchAllData(false);
          return AUTO_REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [fetchAllData]);

  // 1) Add WhatsApp Phone
  async function handleAddPhone(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = phoneInput.replace(/\D/g, "");
    if (cleaned.length < 10) {
      showToast("error", "Geçerli bir WhatsApp numarası girin (Örn: 905321234567).");
      return;
    }

    setSavingPhone(true);
    try {
      const res = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ whatsapp_phone: cleaned }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("error", json.error || "Numara eklenemedi.");
        return;
      }
      setProfiles((prev) => [json.data, ...prev]);
      setPhoneInput("");
      showToast("success", `${cleaned} WhatsApp listesine eklendi.`);
    } catch {
      showToast("error", "Numara kaydedilirken hata oluştu.");
    } finally {
      setSavingPhone(false);
    }
  }

  async function handleDeletePhone(id: string) {
    const previous = profiles;
    setProfiles((prev) => prev.filter((p) => p.id !== id));
    try {
      const res = await fetch(`/api/profiles/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json();
        setProfiles(previous);
        showToast("error", json.error || "Numara silinemedi.");
        return;
      }
      showToast("success", "Numara kaldırıldı.");
    } catch {
      setProfiles(previous);
      showToast("error", "Numara silinirken hata oluştu.");
    }
  }

  function handleStartEditPhone(profile: Profile) {
    setEditingProfileId(profile.id);
    setEditingPhoneValue(profile.whatsapp_phone);
  }

  async function handleSaveEditPhone(id: string) {
    const cleaned = editingPhoneValue.replace(/\D/g, "");
    if (cleaned.length < 10) {
      showToast("error", "Geçerli bir WhatsApp numarası girin (Örn: 905321234567).");
      return;
    }
    setSavingProfileEdit(true);
    try {
      const res = await fetch(`/api/profiles/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ whatsapp_phone: cleaned }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("error", json.error || "Numara güncellenemedi.");
        return;
      }
      setProfiles((prev) => prev.map((p) => (p.id === id ? json.data : p)));
      setEditingProfileId(null);
      setEditingPhoneValue("");
      showToast("success", "WhatsApp numarası güncellendi.");
    } catch {
      showToast("error", "Numara güncellenirken hata oluştu.");
    } finally {
      setSavingProfileEdit(false);
    }
  }

  // 2) Add Tracker Rule
  function toggleSourceSelection(source: DealSource) {
    setSelectedSources((prev) =>
      prev.includes(source) ? prev.filter((s) => s !== source) : [...prev, source]
    );
  }

  async function handleAddTracker(e: React.FormEvent) {
    e.preventDefault();
    if (!keyword.trim()) {
      showToast("error", "Lütfen bir ürün veya anahtar kelime girin.");
      return;
    }
    if (selectedSources.length === 0) {
      showToast("error", "En az bir kaynak seçmelisiniz.");
      return;
    }
    const parsedPrice = maxPrice.trim() ? Number(maxPrice) : null;
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      showToast("error", "Maksimum fiyat boş bırakılmalı veya sıfırdan büyük olmalıdır.");
      return;
    }

    setSavingTracker(true);
    try {
      const res = await fetch("/api/trackers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keyword: keyword.trim(),
          sources: selectedSources,
          max_price: parsedPrice,
          interval_minutes: checkInterval,
          user_id: selectedProfileId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("error", json.error || "Kural eklenemedi.");
        return;
      }
      setTrackers((prev) => [json.data, ...prev]);
      setKeyword("");
      setMaxPrice("");
      showToast("success", `"${json.data.keyword}" takip kuralı oluşturuldu.`);
    } catch {
      showToast("error", "Kural eklenirken hata oluştu.");
    } finally {
      setSavingTracker(false);
    }
  }

  // 3) Toggle & Delete Tracker
  async function handleToggleTracker(tracker: Tracker) {
    const nextActive = !tracker.is_active;
    setTrackers((prev) =>
      prev.map((t) => (t.id === tracker.id ? { ...t, is_active: nextActive } : t))
    );

    try {
      const res = await fetch(`/api/trackers/${tracker.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: nextActive }),
      });
      if (!res.ok) {
        const json = await res.json();
        setTrackers((prev) =>
          prev.map((t) =>
            t.id === tracker.id ? { ...t, is_active: tracker.is_active } : t
          )
        );
        showToast("error", json.error || "Durum güncellenemedi.");
        return;
      }
      showToast(
        "success",
        nextActive
          ? `"${tracker.keyword}" aktifleştirildi.`
          : `"${tracker.keyword}" duraklatıldı.`
      );
    } catch {
      setTrackers((prev) =>
        prev.map((t) =>
          t.id === tracker.id ? { ...t, is_active: tracker.is_active } : t
        )
      );
      showToast("error", "Durum güncellenirken hata oluştu.");
    }
  }

  async function handleDeleteTracker(id: string) {
    const previous = trackers;
    setTrackers((prev) => prev.filter((t) => t.id !== id));
    try {
      const res = await fetch(`/api/trackers/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json();
        setTrackers(previous);
        showToast("error", json.error || "Kural silinemedi.");
        return;
      }
      showToast("success", "Takip kuralı silindi.");
    } catch {
      setTrackers(previous);
      showToast("error", "Kural silinirken hata oluştu.");
    }
  }

  async function handleDeleteDeal(id: string) {
    try {
      const res = await fetch(`/api/deals/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        showToast("error", json.error || "Fırsat silinemedi.");
        return;
      }
      setDeals((prev) => prev.filter((deal) => deal.id !== id));
      showToast("success", "Fırsat silindi.");
    } catch {
      showToast("error", "Fırsat silinirken hata oluştu.");
    }
  }

  async function handleDeleteAllDeals() {
    if (!window.confirm("Kayıtlı tüm fırsatları silmek istediğinize emin misiniz?")) {
      return;
    }

    setDeletingDeals(true);
    try {
      const res = await fetch("/api/deals", { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        showToast("error", json.error || "Fırsatlar silinemedi.");
        return;
      }
      setDeals([]);
      showToast("success", "Tüm fırsatlar silindi.");
    } catch {
      showToast("error", "Fırsatlar silinirken hata oluştu.");
    } finally {
      setDeletingDeals(false);
    }
  }

  function handleStartEditTracker(tracker: Tracker) {
    setEditingTrackerId(tracker.id);
    setEditKeyword(tracker.keyword);
    setEditMaxPrice(tracker.max_price == null ? "" : String(tracker.max_price));
    setEditSources(tracker.sources ?? ["akakce"]);
    setEditInterval(
      INTERVAL_OPTIONS.includes(tracker.interval_minutes)
        ? tracker.interval_minutes
        : 15
    );
    setEditUserId(tracker.user_id ?? "");
  }

  function toggleEditSource(src: DealSource) {
    setEditSources((prev) =>
      prev.includes(src) ? prev.filter((s) => s !== src) : [...prev, src]
    );
  }

  async function handleSaveEditTracker(id: string) {
    if (!editKeyword.trim()) {
      showToast("error", "Ürün veya anahtar kelime boş olamaz.");
      return;
    }
    if (editSources.length === 0) {
      showToast("error", "En az bir kaynak seçmelisiniz.");
      return;
    }
    const parsedPrice = editMaxPrice.trim() ? Number(editMaxPrice) : null;
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      showToast("error", "Maksimum fiyat boş bırakılmalı veya sıfırdan büyük olmalıdır.");
      return;
    }

    setSavingTrackerEdit(true);
    try {
      const res = await fetch(`/api/trackers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keyword: editKeyword.trim(),
          max_price: parsedPrice,
          sources: editSources,
          interval_minutes: editInterval,
          user_id: editUserId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("error", json.error || "Kural güncellenemedi.");
        return;
      }
      setTrackers((prev) => prev.map((t) => (t.id === id ? json.data : t)));
      setEditingTrackerId(null);
      showToast("success", `"${json.data.keyword}" kuralı güncellendi.`);
    } catch {
      showToast("error", "Kural güncellenirken hata oluştu.");
    } finally {
      setSavingTrackerEdit(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.refresh();
  }

  const activeTrackerCount = useMemo(
    () => trackers.filter((t) => t.is_active).length,
    [trackers]
  );

  const profilePhoneMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of profiles) {
      map.set(p.id, p.whatsapp_phone);
    }
    return map;
  }, [profiles]);

  const trackerCountByProfile = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of trackers) {
      if (t.user_id) {
        counts.set(t.user_id, (counts.get(t.user_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [trackers]);

  const filteredTrackers = useMemo(() => {
    return trackers.filter((t) => {
      if (trackerFilter === "active" && !t.is_active) return false;
      if (trackerFilter === "paused" && t.is_active) return false;
      if (profileFilter !== "all" && t.user_id !== profileFilter) return false;
      if (
        trackerSearch.trim() &&
        !t.keyword.toLowerCase().includes(trackerSearch.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [trackers, trackerFilter, profileFilter, trackerSearch]);

  const filteredDeals = useMemo(() => {
    const query = dealSearch.trim().toLocaleLowerCase("tr-TR");
    return deals.filter((deal) => {
      if (dealSourceFilter !== "all" && deal.source !== dealSourceFilter) {
        return false;
      }
      if (!query) return true;
      return `${deal.title ?? ""} ${deal.keyword ?? ""}`
        .toLocaleLowerCase("tr-TR")
        .includes(query);
    });
  }, [deals, dealSearch, dealSourceFilter]);

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      {/* Subtle Top Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-indigo-500/[0.06] to-transparent"
      />

      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090b]/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04]">
              <Radar className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-semibold tracking-tight text-zinc-100">
                Fırsat Paneli
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium text-zinc-400">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    supabaseConfigured ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {supabaseConfigured ? "Supabase Bağlı" : "Kurulum Gerekli"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-[11px] font-mono text-zinc-400">
              <Clock className="h-3 w-3 text-indigo-400" />
              Oto-yenileme: {formatCountdown(nextRefreshSeconds)}
            </span>
            <button
              type="button"
              onClick={() => fetchAllData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.07] hover:text-white disabled:opacity-50 transition cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Yenile</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-400 hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Çıkış</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm animate-in fade-in slide-in-from-bottom-2">
          <div
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl backdrop-blur-xl ${
              toast.type === "success"
                ? "border-emerald-500/25 bg-[#0f1714]/95 text-emerald-200"
                : "border-red-500/25 bg-[#191012]/95 text-red-200"
            }`}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                toast.type === "success" ? "bg-emerald-400" : "bg-red-400"
              }`}
            />
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      <main className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {/* Supabase Setup Warning Banner if env vars missing */}
        {!supabaseConfigured && (
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-200/90 space-y-1">
              <p className="font-semibold text-amber-200">
                Supabase bağlantısı henüz yapılandırılmamış
              </p>
              <p className="text-amber-200/75">
                Proje kökünde <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-amber-100">.env.local</code> dosyası oluşturup{" "}
                <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-amber-100">NEXT_PUBLIC_SUPABASE_URL</code> ve{" "}
                <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-amber-100">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> değerlerini ekleyin. Tablolar için{" "}
                <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-amber-100">supabase/schema.sql</code> dosyasını kullanabilirsiniz.
              </p>
            </div>
          </div>
        )}

        {/* Overview Metrics */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-white/[0.08] bg-[#111113] p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Aktif Kural</span>
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold tracking-tight font-mono text-zinc-100">
                {activeTrackerCount}
              </span>
              <span className="text-xs text-zinc-500 font-mono">
                / {trackers.length}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#111113] p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>WhatsApp Numarası</span>
              <MessageCircle className="h-3.5 w-3.5 text-indigo-400" />
            </div>
            <div className="mt-2">
              <span className="text-2xl font-semibold tracking-tight font-mono text-zinc-100">
                {profiles.length}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#111113] p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Yakalanan Fırsat</span>
              <Sparkles className="h-3.5 w-3.5 text-violet-400" />
            </div>
            <div className="mt-2">
              <span className="text-2xl font-semibold tracking-tight font-mono text-zinc-100">
                {deals.length}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#111113] p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Kaynaklar</span>
              <Bell className="h-3.5 w-3.5 text-zinc-400" />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {SOURCE_OPTIONS.map((src) => (
                <span
                  key={src}
                  className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-zinc-300"
                >
                  {SOURCE_LABELS[src]}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Forms Grid: 1) WhatsApp Profiles + 2) New Tracker */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* 1) WhatsApp Numaraları (profiles) */}
          <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#111113] p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                  <MessageCircle className="h-4 w-4 text-emerald-400" />
                  WhatsApp Bildirim Numaraları
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Fırsat yakalandığında mesaj gönderilecek numaralar (birden fazla eklenebilir)
                </p>
              </div>
            </div>

            <form onSubmit={handleAddPhone} className="flex gap-2">
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="905321234567"
                className="flex-1 rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 text-sm font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
              />
              <button
                type="submit"
                disabled={savingPhone || !phoneInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-950 hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                {savingPhone ? "Ekleniyor..." : "Ekle"}
              </button>
            </form>

            <div className="mt-4 flex-1 space-y-2 max-h-60 overflow-y-auto pr-1">
              {initialLoading ? (
                <div className="py-6 text-center text-xs text-zinc-500">
                  Numaralar yükleniyor...
                </div>
              ) : profiles.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/[0.08] bg-[#09090b]/50 py-6 text-center text-xs text-zinc-500">
                  Henüz kayıtlı WhatsApp numarası yok.
                </div>
              ) : (
                profiles.map((profile) => {
                  const isEditing = editingProfileId === profile.id;
                  return (
                    <div
                      key={profile.id}
                      className="group flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#09090b]/70 px-3 py-2.5 hover:border-white/[0.12] transition"
                    >
                      {isEditing ? (
                        <div className="flex flex-1 items-center gap-2">
                          <input
                            type="tel"
                            value={editingPhoneValue}
                            onChange={(e) => setEditingPhoneValue(e.target.value)}
                            placeholder="905321234567"
                            className="flex-1 rounded-md border border-indigo-500/40 bg-[#111113] px-2.5 py-1 text-xs font-mono text-zinc-100 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={savingProfileEdit}
                            onClick={() => handleSaveEditPhone(profile.id)}
                            aria-label="Numarayı kaydet"
                            className="rounded-md bg-emerald-500/20 p-1.5 text-emerald-300 hover:bg-emerald-500/30 transition cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingProfileId(null)}
                            aria-label="İptal"
                            className="rounded-md p-1.5 text-zinc-400 hover:bg-white/[0.08] transition cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setProfileFilter((prev) =>
                                prev === profile.id ? "all" : profile.id
                              )
                            }
                            className="flex items-center gap-2.5 text-left cursor-pointer"
                            title="Bu numaraya ait kuralları filtrele"
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                profileFilter === profile.id
                                  ? "bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.7)]"
                                  : "bg-emerald-400/80"
                              }`}
                            />
                            <span className="text-sm font-mono text-zinc-200">
                              +{profile.whatsapp_phone}
                            </span>
                            <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
                              {trackerCountByProfile.get(profile.id) ?? 0} kural
                            </span>
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartEditPhone(profile)}
                              aria-label="Numarayı düzenle"
                              className="rounded-md p-1.5 text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-200 transition cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePhone(profile.id)}
                              aria-label="Numarayı sil"
                              className="rounded-md p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400 transition cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 2) Yeni Takip Kuralı (trackers) */}
          <div className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#111113] p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                  <Tag className="h-4 w-4 text-indigo-400" />
                  Yeni Takip Kuralı Oluştur
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Anahtar kelime, kaynak ve kontrol sıklığı belirleyin; fiyat sınırı isteğe bağlıdır
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setKeyword("Sıcak Fırsatlar");
                  setSelectedSources(["donanimarsivi"]);
                  setMaxPrice("");
                  setCheckInterval(15);
                  showToast("success", "Donanım Arşivi tüm yeni konular şablonu dolduruldu.");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20 transition cursor-pointer"
              >
                🔥 DA Tüm Yeni Konular
              </button>
            </div>

            <form onSubmit={handleAddTracker} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="tracker-keyword"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    Ürün / Anahtar Kelime
                  </label>
                  <input
                    id="tracker-keyword"
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="Örn: RTX 4070 Super, MacBook Air M3"
                    className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="tracker-max-price"
                    className="block text-xs font-medium text-zinc-300"
                  >
                    Maksimum Fiyat (₺) — isteğe bağlı
                  </label>
                  <input
                    id="tracker-max-price"
                    type="number"
                    min="1"
                    step="1"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    placeholder="Boş bırakırsanız fiyat sınırı olmaz"
                    className="w-full rounded-lg border border-white/[0.09] bg-[#09090b] px-3 py-2 text-sm font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Kaynaklar */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-zinc-300">
                    Kaynaklar
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {SOURCE_OPTIONS.map((src) => {
                      const active = selectedSources.includes(src);
                      return (
                        <button
                          key={src}
                          type="button"
                          onClick={() => toggleSourceSelection(src)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                            active
                              ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-200"
                              : "border-white/[0.08] bg-[#09090b] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200"
                          }`}
                        >
                          <span
                            className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${
                              active
                                ? "border-indigo-400 bg-indigo-500 text-white"
                                : "border-zinc-600"
                            }`}
                          >
                            {active && <Check className="h-2.5 w-2.5" />}
                          </span>
                          {SOURCE_LABELS[src]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Kontrol Sıklığı */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-zinc-300">
                    Kontrol Sıklığı
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-white/[0.08] bg-[#09090b] p-1">
                    {INTERVAL_OPTIONS.map((mins) => {
                      const active = checkInterval === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setCheckInterval(mins)}
                          className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium font-mono transition cursor-pointer ${
                            active
                              ? "bg-zinc-100 text-zinc-950 shadow-sm"
                              : "text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {mins} dk
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Numaraya Özel Bildirim Seçimi */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-300">
                  Bildirim Gönderilecek WhatsApp Numarası
                </span>
                {profiles.length === 0 ? (
                  <p className="text-xs text-amber-300/80">
                    Önce sol taraftan en az bir WhatsApp numarası ekleyin.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {profiles.map((p) => {
                      const active = selectedProfileId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedProfileId(p.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition cursor-pointer ${
                            active
                              ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                              : "border-white/[0.08] bg-[#09090b] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200"
                          }`}
                        >
                          <MessageCircle className="h-3 w-3" />
                          +{p.whatsapp_phone}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingTracker}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-950 hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {savingTracker ? "Kaydediliyor..." : "Takip Kuralını Başlat"}
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* 3) Takip Kuralları Listesi (Aç/Kapat & Sil) */}
        <section className="rounded-xl border border-white/[0.08] bg-[#111113] overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-white/[0.08] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Takip Kuralları
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Kuralları anlık olarak aktif/pasif yapabilir veya silebilirsiniz
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="text"
                  value={trackerSearch}
                  onChange={(e) => setTrackerSearch(e.target.value)}
                  placeholder="Kural ara..."
                  className="w-40 rounded-lg border border-white/[0.08] bg-[#09090b] pl-8 pr-3 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
                />
              </div>

              {profiles.length > 0 && (
                <select
                  value={profileFilter}
                  onChange={(e) => setProfileFilter(e.target.value)}
                  aria-label="Numaraya göre filtrele"
                  className="rounded-lg border border-white/[0.08] bg-[#09090b] px-2.5 py-1.5 text-xs font-mono text-zinc-300 focus:border-indigo-500/50 focus:outline-none cursor-pointer"
                >
                  <option value="all">Tüm Numaralar</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      +{p.whatsapp_phone}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex rounded-lg border border-white/[0.08] bg-[#09090b] p-0.5 text-xs">
                {(
                  [
                    { key: "all", label: "Tümü" },
                    { key: "active", label: "Aktif" },
                    { key: "paused", label: "Pasif" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTrackerFilter(tab.key)}
                    className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                      trackerFilter === tab.key
                        ? "bg-white/[0.1] text-zinc-100"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {initialLoading ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                Kurallar yükleniyor...
              </div>
            ) : filteredTrackers.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                {trackers.length === 0
                  ? "Henüz takip kuralı eklenmemiş. Yukarıdaki formdan ilk kuralınızı oluşturun."
                  : "Filtreye uygun takip kuralı bulunamadı."}
              </div>
            ) : (
              filteredTrackers.map((tracker) => {
                const isEditingTracker = editingTrackerId === tracker.id;
                if (isEditingTracker) {
                  return (
                    <div key={tracker.id} className="p-5 bg-white/[0.02] space-y-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          value={editKeyword}
                          onChange={(e) => setEditKeyword(e.target.value)}
                          placeholder="Ürün / Anahtar Kelime"
                          className="rounded-lg border border-indigo-500/40 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 focus:outline-none"
                        />
                        <input
                          type="number"
                          min="1"
                          value={editMaxPrice}
                          onChange={(e) => setEditMaxPrice(e.target.value)}
                          placeholder="Maksimum Fiyat (₺) — isteğe bağlı"
                          className="rounded-lg border border-indigo-500/40 bg-[#09090b] px-3 py-2 text-xs font-mono text-zinc-100 focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {SOURCE_OPTIONS.map((src) => {
                          const active = editSources.includes(src);
                          return (
                            <button
                              key={src}
                              type="button"
                              onClick={() => toggleEditSource(src)}
                              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                                active
                                  ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-200"
                                  : "border-white/[0.08] bg-[#09090b] text-zinc-400"
                              }`}
                            >
                              {SOURCE_LABELS[src]}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex rounded-lg border border-white/[0.08] bg-[#09090b] p-0.5">
                            {INTERVAL_OPTIONS.map((mins) => (
                              <button
                                key={mins}
                                type="button"
                                onClick={() => setEditInterval(mins)}
                                className={`rounded-md px-2.5 py-1 text-[11px] font-mono transition cursor-pointer ${
                                  editInterval === mins
                                    ? "bg-zinc-100 text-zinc-950 font-medium"
                                    : "text-zinc-400 hover:text-zinc-200"
                                }`}
                              >
                                {mins} dk
                              </button>
                            ))}
                          </div>

                          {profiles.length > 0 && (
                            <select
                              value={editUserId}
                              onChange={(e) => setEditUserId(e.target.value)}
                              className="rounded-lg border border-white/[0.08] bg-[#09090b] px-2.5 py-1.5 text-[11px] font-mono text-zinc-300 focus:outline-none"
                            >
                              {profiles.map((p) => (
                                <option key={p.id} value={p.id}>
                                  +{p.whatsapp_phone}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingTrackerId(null)}
                            className="rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
                          >
                            İptal
                          </button>
                          <button
                            type="button"
                            disabled={savingTrackerEdit}
                            onClick={() => handleSaveEditTracker(tracker.id)}
                            className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-white disabled:opacity-50 transition cursor-pointer"
                          >
                            {savingTrackerEdit ? "Kaydediliyor..." : "Kaydet"}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                <div
                  key={tracker.id}
                  className="flex flex-col gap-3 px-5 py-3.5 hover:bg-white/[0.02] transition sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <span
                      className={`mt-1.5 sm:mt-0 h-2 w-2 shrink-0 rounded-full ${
                        tracker.is_active
                          ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]"
                          : "bg-zinc-600"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-sm font-medium truncate ${
                            tracker.is_active ? "text-zinc-100" : "text-zinc-500 line-through"
                          }`}
                        >
                          {tracker.keyword}
                        </span>
                        <div className="flex items-center gap-1">
                          {(tracker.sources ?? []).map((src) => (
                            <span
                              key={src}
                              className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-zinc-300"
                            >
                              {formatSourceBadge(src)}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-zinc-500 font-mono">
                        <span>
                          {tracker.max_price == null
                            ? "Fiyat sınırı yok"
                            : `Maks: ${formatPriceTRY(tracker.max_price)}`}
                        </span>
                        <span>•</span>
                        <span>Her {Math.max(15, tracker.interval_minutes || 15)} dk</span>
                        {tracker.user_id && profilePhoneMap.get(tracker.user_id) && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1 text-emerald-400/90">
                              <MessageCircle className="h-3 w-3" />
                              +{profilePhoneMap.get(tracker.user_id)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0">
                    {/* Toggle Switch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={tracker.is_active}
                      aria-label={
                        tracker.is_active ? "Kuralı duraklat" : "Kuralı aktifleştir"
                      }
                      onClick={() => handleToggleTracker(tracker)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                        tracker.is_active
                          ? "border-emerald-500/40 bg-emerald-500/30"
                          : "border-white/[0.1] bg-zinc-800"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                          tracker.is_active
                            ? "translate-x-4 bg-emerald-400"
                            : "translate-x-1 bg-zinc-400"
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleStartEditTracker(tracker)}
                      aria-label="Kuralı düzenle"
                      className="rounded-lg border border-transparent p-1.5 text-zinc-500 hover:border-white/[0.1] hover:bg-white/[0.06] hover:text-zinc-200 transition cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteTracker(tracker.id)}
                      aria-label="Kuralı sil"
                      className="rounded-lg border border-transparent p-1.5 text-zinc-500 hover:border-red-500/20 hover:bg-red-500/10 hover:text-red-400 transition cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                );
              })
            )}
          </div>
        </section>

        {/* 4) Yakalanan Fırsatlar (found_deals) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-400" />
                Yakalanan Fırsatlar
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Hedef fiyatınızın altında tespit edilen fırsatlar ve AI değerlendirmeleri
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-zinc-500">
                {filteredDeals.length} / {deals.length} kayıt
              </span>
              {deals.length > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteAllDeals}
                  disabled={deletingDeals}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/20 px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-500/10 disabled:opacity-50 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {deletingDeals ? "Siliniyor..." : "Tümünü temizle"}
                </button>
              )}
            </div>
          </div>

          {deals.length > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="search"
                  value={dealSearch}
                  onChange={(event) => setDealSearch(event.target.value)}
                  placeholder="Fırsat veya anahtar kelime ara..."
                  className="w-full rounded-lg border border-white/[0.08] bg-[#111113] py-2 pl-9 pr-3 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
                />
              </div>
              <select
                value={dealSourceFilter}
                onChange={(event) => setDealSourceFilter(event.target.value)}
                className="rounded-lg border border-white/[0.08] bg-[#111113] px-3 py-2 text-xs text-zinc-300 focus:outline-none"
                aria-label="Fırsat kaynağına göre filtrele"
              >
                <option value="all">Tüm kaynaklar</option>
                {[...new Set(deals.map((deal) => deal.source).filter(Boolean))].map(
                  (source) => (
                    <option key={source} value={source!}>
                      {formatSourceBadge(source)}
                    </option>
                  )
                )}
              </select>
            </div>
          )}

          {initialLoading ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111113] p-10 text-center text-xs text-zinc-500">
              Fırsatlar yükleniyor...
            </div>
          ) : deals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#111113]/60 p-10 text-center">
              <Sparkles className="mx-auto h-6 w-6 text-zinc-600 mb-2" />
              <p className="text-sm font-medium text-zinc-300">
                Henüz yakalanan fırsat yok
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Aktif takip kurallarınız hedef fiyatın altında ürün bulduğunda burada kart olarak listelenecektir.
              </p>
            </div>
          ) : filteredDeals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#111113]/60 p-8 text-center text-xs text-zinc-500">
              Aramanızla eşleşen fırsat bulunamadı.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredDeals.map((deal) => {
                const dealUrl = deal.product_url || deal.url || deal.link;
                const dealAiNote = deal.ai_reason || deal.ai_note;
                return (
                  <article
                    key={deal.id}
                    className="group flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#111113] p-5 hover:border-white/[0.16] transition"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                          {formatSourceBadge(deal.source)}
                        </span>
                        {deal.created_at && (
                          <span className="text-[11px] font-mono text-zinc-500">
                            {formatRelativeDate(deal.created_at)}
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold text-zinc-100 line-clamp-2 leading-snug">
                          {deal.title || deal.keyword || "Yakalanan Fırsat"}
                        </h3>
                        <div className="mt-2 inline-flex items-baseline gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1">
                          <span className="text-base font-semibold font-mono text-emerald-400">
                            {formatPriceTRY(Number(deal.price) || 0)}
                          </span>
                        </div>
                      </div>

                      {deal.seller && (
                        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-emerald-200">
                              Satıcı: {deal.seller}
                            </span>
                            {deal.seller_reputation_score != null && (
                              <span className="shrink-0 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-mono text-emerald-300">
                                İtibar {deal.seller_reputation_score}/100
                              </span>
                            )}
                          </div>
                          {deal.seller_reputation_summary && (
                            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                              {deal.seller_reputation_summary}
                            </p>
                          )}
                          {!!deal.seller_research_sources?.length && (
                            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                              {deal.seller_research_sources.slice(0, 3).map((source) => (
                                <a
                                  key={source.url}
                                  href={source.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-indigo-300 hover:text-indigo-200"
                                >
                                  {source.title}
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {deal.warranty_type && (
                        <div
                          className={`rounded-lg border p-3 ${
                            deal.warranty_type === "unknown"
                              ? "border-amber-500/25 bg-amber-500/[0.06]"
                              : "border-white/[0.08] bg-white/[0.03]"
                          }`}
                        >
                          <p
                            className={`text-xs font-medium ${
                              deal.warranty_type === "unknown"
                                ? "text-amber-200"
                                : "text-zinc-200"
                            }`}
                          >
                            Garanti: {formatWarranty(deal.warranty_type)}
                          </p>
                          {deal.warranty_summary && (
                            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                              {deal.warranty_summary}
                            </p>
                          )}
                        </div>
                      )}

                      {deal.listing_details && (
                        <details className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2">
                          <summary className="cursor-pointer text-xs text-zinc-400 hover:text-zinc-200">
                            İncelenen ilan açıklaması
                          </summary>
                          <p className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-zinc-400">
                            {deal.listing_details}
                          </p>
                        </details>
                      )}

                      {dealAiNote && (
                        <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/[0.07] p-3">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-indigo-300 mb-1">
                            <Sparkles className="h-3 w-3" />
                            <span>AI Değerlendirmesi</span>
                          </div>
                          <p className="text-xs leading-relaxed text-zinc-300">
                            {dealAiNote}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
                      <span className="text-[11px] text-zinc-500 font-mono truncate max-w-[140px]">
                        {deal.keyword ? `#${deal.keyword}` : ""}
                      </span>
                      <div className="flex items-center gap-2">
                        {dealUrl ? (
                          <a
                            href={dealUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-white transition"
                          >
                            <span>Fırsata Git</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-xs text-zinc-600">Link yok</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteDeal(deal.id)}
                          aria-label="Fırsatı sil"
                          title="Fırsatı sil"
                          className="rounded-lg border border-white/[0.08] p-1.5 text-zinc-500 hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300 transition cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
