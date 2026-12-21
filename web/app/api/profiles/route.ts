import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ configured: false, data: [] });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { configured: true, error: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ configured: true, data: data ?? [] });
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
    const rawPhone =
      typeof body?.whatsapp_phone === "string" ? body.whatsapp_phone : "";
    const cleanedPhone = rawPhone.replace(/\D/g, "");

    if (cleanedPhone.length < 10 || cleanedPhone.length > 15) {
      return NextResponse.json(
        {
          error:
            "Geçerli bir WhatsApp numarası girin (Örn: 905321234567).",
        },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .insert({ id: randomUUID(), whatsapp_phone: cleanedPhone })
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
