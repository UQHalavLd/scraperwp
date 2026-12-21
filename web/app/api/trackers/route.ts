import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { CheckInterval, DealSource } from "@/lib/types";

const ALLOWED_SOURCES: DealSource[] = [
  "akakce",
  "donanimarsivi",
  "donanimhaber",
  "amazon",
  "trendyol",
  "hepsiburada",
  "n11",
];
const ALLOWED_INTERVALS: CheckInterval[] = [15, 30, 60];

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ configured: false, data: [] });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trackers")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { configured: true, error: error.message },
      { status: 500 }
    );
  }

  const normalized = (data ?? []).map((tracker) => ({
    ...tracker,
    interval_minutes: ALLOWED_INTERVALS.includes(tracker.interval_minutes)
      ? tracker.interval_minutes
      : 15,
  }));

  return NextResponse.json({ configured: true, data: normalized });
}

export async function POST(request: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { configured: false, error: "Supabase bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const keyword =
      typeof body?.keyword === "string" ? body.keyword.trim() : "";
    const sourcesRaw = Array.isArray(body?.sources) ? body.sources : [];
    const sources = sourcesRaw.filter((s: unknown): s is DealSource =>
      ALLOWED_SOURCES.includes(s as DealSource)
    );
    const rawMaxPrice = body?.max_price;
    const maxPrice =
      rawMaxPrice === null ||
      rawMaxPrice === undefined ||
      (typeof rawMaxPrice === "string" && rawMaxPrice.trim() === "")
        ? null
        : Number(rawMaxPrice);
    const intervalMinutes = Number(
      body?.interval_minutes ?? body?.check_interval
    ) as CheckInterval;

    if (!keyword) {
      return NextResponse.json(
        { error: "Ürün veya anahtar kelime zorunludur." },
        { status: 400 }
      );
    }

    if (sources.length === 0) {
      return NextResponse.json(
        { error: "En az bir kaynak seçmelisiniz." },
        { status: 400 }
      );
    }

    if (maxPrice !== null && (!Number.isFinite(maxPrice) || maxPrice <= 0)) {
      return NextResponse.json(
        { error: "Maksimum fiyat boş bırakılmalı veya sıfırdan büyük olmalıdır." },
        { status: 400 }
      );
    }

    if (!ALLOWED_INTERVALS.includes(intervalMinutes)) {
      return NextResponse.json(
        { error: "Kontrol sıklığı 15, 30 veya 60 dakika olmalıdır." },
        { status: 400 }
      );
    }

    const requestedUserId =
      typeof body?.user_id === "string" && body.user_id.trim()
        ? body.user_id.trim()
        : null;

    const supabase = await createClient();
    let userId = requestedUserId;
    if (!userId) {
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("id")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      userId = existingProfile?.id ?? null;
    }

    const { data, error } = await supabase
      .from("trackers")
      .insert({
        id: randomUUID(),
        user_id: userId,
        keyword,
        sources,
        max_price: maxPrice,
        interval_minutes: intervalMinutes,
        is_active: true,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ data }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Geçersiz istek gövdesi." },
      { status: 400 }
    );
  }
}
