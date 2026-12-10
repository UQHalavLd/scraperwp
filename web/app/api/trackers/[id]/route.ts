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
const ALLOWED_INTERVALS: CheckInterval[] = [5, 15, 30, 60];

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const body = await request.json();
    const updates: {
      is_active?: boolean;
      keyword?: string;
      max_price?: number | null;
      sources?: DealSource[];
      interval_minutes?: CheckInterval;
      user_id?: string | null;
    } = {};

    if (Object.hasOwn(body, "is_active")) {
      if (typeof body.is_active !== "boolean") {
        return NextResponse.json(
          { error: "is_active boolean değeri zorunludur." },
          { status: 400 }
        );
      }
      updates.is_active = body.is_active;
    }

    if (Object.hasOwn(body, "keyword")) {
      const keyword = typeof body.keyword === "string" ? body.keyword.trim() : "";
      if (!keyword) {
        return NextResponse.json(
          { error: "Ürün veya anahtar kelime zorunludur." },
          { status: 400 }
        );
      }
      updates.keyword = keyword;
    }

    if (Object.hasOwn(body, "max_price")) {
      const rawMaxPrice = body.max_price;
      const maxPrice =
        rawMaxPrice === null ||
        (typeof rawMaxPrice === "string" && rawMaxPrice.trim() === "")
          ? null
          : Number(rawMaxPrice);
      if (maxPrice !== null && (!Number.isFinite(maxPrice) || maxPrice <= 0)) {
        return NextResponse.json(
          { error: "Maksimum fiyat boş bırakılmalı veya sıfırdan büyük olmalıdır." },
          { status: 400 }
        );
      }
      updates.max_price = maxPrice;
    }

    if (Object.hasOwn(body, "sources")) {
      if (!Array.isArray(body.sources)) {
        return NextResponse.json(
          { error: "Kaynak listesi geçersiz." },
          { status: 400 }
        );
      }
      const sources = body.sources.filter(
        (source: unknown): source is DealSource =>
          ALLOWED_SOURCES.includes(source as DealSource)
      );
      if (sources.length === 0 || sources.length !== body.sources.length) {
        return NextResponse.json(
          { error: "En az bir geçerli kaynak seçmelisiniz." },
          { status: 400 }
        );
      }
      updates.sources = sources;
    }

    if (Object.hasOwn(body, "interval_minutes")) {
      if (!ALLOWED_INTERVALS.includes(body.interval_minutes)) {
        return NextResponse.json(
          { error: "Kontrol sıklığı 5, 15, 30 veya 60 dakika olmalıdır." },
          { status: 400 }
        );
      }
      updates.interval_minutes = body.interval_minutes;
    }

    if (Object.hasOwn(body, "user_id")) {
      if (body.user_id !== null && typeof body.user_id !== "string") {
        return NextResponse.json(
          { error: "Bildirim profili geçersiz." },
          { status: 400 }
        );
      }
      updates.user_id = body.user_id || null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "Güncellenecek bir alan bulunamadı." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("trackers")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ data });
  } catch {
    return NextResponse.json(
      { error: "Geçersiz istek gövdesi." },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { configured: false, error: "Supabase bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const supabase = await createClient();
  const { error } = await supabase.from("trackers").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
