import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "Sign-in required" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Server configuration is incomplete" }, 500);

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return json({ error: "Invalid session" }, 401);

  let body: { conversationId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request body" }, 400);
  }
  if (!body.conversationId || typeof body.conversationId !== "string") {
    return json({ error: "conversationId is required" }, 400);
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: conversation, error: conversationError } = await admin
    .from("conversations")
    .select("id,user_id,kind")
    .eq("id", body.conversationId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (conversationError || !conversation) return json({ error: "Conversation not found" }, 404);

  const { data: latestMessage, error: messageError } = await admin
    .from("messages")
    .select("content,created_at")
    .eq("conversation_id", conversation.id)
    .eq("user_id", user.id)
    .eq("sender", "owner")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (messageError || !latestMessage) return json({ error: "No user message found" }, 400);

  const { data: existingReplies, error: existingError } = await admin
    .from("messages")
    .select("id,sender,content,created_at")
    .eq("conversation_id", conversation.id)
    .eq("user_id", user.id)
    .in("sender", ["alex", "nova"])
    .gte("created_at", latestMessage.created_at);

  if (existingError) return json({ error: "Could not check existing replies" }, 500);
  if (existingReplies && existingReplies.length > 0) return json({ replies: existingReplies, reused: true });

  const alexReply = "DEMO MODE: Alex received your message. The real analytical assistant will be enabled when the OpenAI connection is configured.";
  const novaReply = "DEMO MODE: Nova received your message. The real creative assistant will be enabled when the OpenAI connection is configured.";

  const { data: saved, error: saveError } = await admin
    .from("messages")
    .insert([
      { user_id: user.id, conversation_id: conversation.id, sender: "alex", content: alexReply, session_id: null, is_conclusion: false },
      { user_id: user.id, conversation_id: conversation.id, sender: "nova", content: novaReply, session_id: null, is_conclusion: false },
    ])
    .select("id,sender,content,created_at");

  if (saveError) return json({ error: "Could not save agent replies" }, 500);
  return json({ replies: saved ?? [] });
});
