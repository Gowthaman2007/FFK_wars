import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

async function getAdminUser() {
  const cookieStore = cookies();
  const res = NextResponse.next();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) { return cookieStore.get(name)?.value; },
        set(name: string, value: string, options: any) { res.cookies.set({ name, value, ...options }); },
        remove(name: string, options: any) { res.cookies.set({ name, value: "", ...options }); }
      }
    }
  );

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return { user: null, supabase: null };

  const { data: admin, error: adminError } = await supabase
    .from("admins")
    .select("id")
    .eq("auth_id", user.id)
    .maybeSingle();

  if (adminError || !admin) return { user: null, supabase: null };
  return { user, supabase };
}

function adminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

export async function POST(req: Request) {
  try {
    const { user } = await getAdminUser();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const tournamentId = String(body.tournament_id ?? "");
    const matchNumber = Number(body.match_number);
    const map = String(body.map ?? "").trim();

    if (!tournamentId) return NextResponse.json({ ok: false, error: "Select a tournament first." }, { status: 400 });
    if (!Number.isInteger(matchNumber) || matchNumber < 1) {
      return NextResponse.json({ ok: false, error: "Match number must be a positive whole number." }, { status: 400 });
    }

    const supabase = adminClient();
    const { data, error } = await supabase
      .from("matches")
      .insert({ tournament_id: tournamentId, match_number: matchNumber, map: map || null, status: "upcoming" })
      .select()
      .single();

    if (error) {
      const message = error.code === "23505"
        ? `Match ${matchNumber} already exists for this tournament.`
        : error.message;
      return NextResponse.json({ ok: false, error: message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, match: data });
  } catch (error) {
    console.error("Create match error:", error);
    return NextResponse.json({ ok: false, error: "Unable to create match. Check the Vercel logs for details." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { user } = await getAdminUser();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const id = String(body.id ?? "");
    const status = String(body.status ?? "");
    const tournamentId = String(body.tournament_id ?? "");
    const matchNumber = Number(body.match_number);

    if (!id || !["upcoming", "live", "completed"].includes(status)) {
      return NextResponse.json({ ok: false, error: "Invalid match update." }, { status: 400 });
    }

    const patch: Record<string, unknown> = { status };
    if (status === "live") patch.start_time = new Date().toISOString();
    if (status === "completed") patch.end_time = new Date().toISOString();

    const supabase = adminClient();
    const { error } = await supabase.from("matches").update(patch).eq("id", id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

    if (status === "live" && tournamentId && Number.isInteger(matchNumber)) {
      const { error: tournamentError } = await supabase
        .from("tournaments")
        .update({ current_match: matchNumber, status: "live" })
        .eq("id", tournamentId);
      if (tournamentError) return NextResponse.json({ ok: false, error: tournamentError.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Update match error:", error);
    return NextResponse.json({ ok: false, error: "Unable to update match." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { user } = await getAdminUser();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const id = String(body.id ?? "");
    if (!id) return NextResponse.json({ ok: false, error: "Match ID is required." }, { status: 400 });

    const supabase = adminClient();
    const { error } = await supabase.from("matches").delete().eq("id", id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete match error:", error);
    return NextResponse.json({ ok: false, error: "Unable to delete match." }, { status: 500 });
  }
}
