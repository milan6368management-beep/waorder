import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export async function POST(request: NextRequest) {
  try {
    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { error: "Missing Supabase credentials" },
        { status: 500 }
      );
    }

    const body = await request.json();
    const { tenant_id, user_phone } = body;

    if (!tenant_id || !user_phone) {
      return NextResponse.json(
        { error: "Missing required fields: tenant_id, user_phone" },
        { status: 400 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    // Check if session exists
    const { data: existing } = await supabase
      .from("sessions")
      .select("id")
      .eq("tenant_id", tenant_id)
      .eq("user_phone", user_phone)
      .single();

    if (existing) {
      return NextResponse.json({ session: existing });
    }

    // Create new session
    const { data: session, error } = await supabase
      .from("sessions")
      .insert([
        {
          tenant_id,
          user_phone,
          conversation_state: { step: "start" },
        },
      ])
      .select();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ session: session?.[0] }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
