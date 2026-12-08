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

type ChatMessage = { sender: string; content: string };

async function askOpenAI(
  apiKey: string,
  agent: "alex" | "nova",
  history: ChatMessage[],
) {
  const systemPrompt = agent === "alex"
    ? "You are Alex, DUO's analytical assistant. Be logical, precise, structured, evidence-minded, and practical. Identify assumptions, explain trade-offs, and give clear steps. Do not pretend to know facts you do not know. You are one of two distinct assistants replying to the user's message."
    : "You are Nova, DUO's creative assistant. Be imaginative, inventive, curious, and engaging while remaining accurate and useful. Offer fresh angles, examples, and creative solutions. Do not invent factual claims. You are one of two distinct assistants replying to the user's message.";

  const messages = [
    { role: "system", content: systemPrompt },
    ...history.map((item) => ({
      role: item.sender === "owner" ? "user" as const : "assistant" as const,
      content: item.sender === "owner"
        ? item.content
        : `Earlier ${item.sender} response: ${item.content}`,
    })),
  ];

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      messages,
      temperature: agent === "alex" ? 0.35 : 0.8,
      max_tokens: 700,
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    console.error(`OpenAI ${agent} request failed:`, response.status, details.slice(0, 1200));
    throw new Error(`OpenAI request failed (${response.status})`);
  }

  const result = await response.json();
  const content = result.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("OpenAI returned an empty response");
  }
  return content.trim();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "Sign-in required" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  if (!url || !anonKey || !serviceKey) {
    return json({ error: "Server configuration is incomplete" }, 500);
  }
  if (!openaiKey) return json({ error: "OpenAI API key is not configured in Supabase Secrets" }, 503);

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

  const { data: historyRows, error: historyError } = await admin
    .from("messages")
    .select("sender,content,created_at")
    .eq("conversation_id", conversation.id)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(30);

  if (historyError || !historyRows?.length) return json({ error: "No conversation messages found" }, 400);

  const latestUserMessage = [...historyRows].reverse().find((message) => message.sender === "owner");
  if (!latestUserMessage) return json({ error: "No user message found" }, 400);

  const { data: existingReplies, error: existingError } = await admin
    .from("messages")
    .select("id,sender,content,created_at")
    .eq("conversation_id", conversation.id)
    .eq("user_id", user.id)
    .in("sender", ["alex", "nova"])
    .gte("created_at", latestUserMessage.created_at);

  if (existingError) return json({ error: "Could not check existing replies" }, 500);
  if (existingReplies && existingReplies.length >= 2) {
    return json({ replies: existingReplies, reused: true });
  }

  const history: ChatMessage[] = historyRows.map((message) => ({
    sender: message.sender,
    content: message.content,
  }));

  try {
    const [alexReply, novaReply] = await Promise.all([
      askOpenAI(openaiKey, "alex", history),
      askOpenAI(openaiKey, "nova", history),
    ]);

    const { data: saved, error: saveError } = await admin
      .from("messages")
      .insert([
        { user_id: user.id, conversation_id: conversation.id, sender: "alex", content: alexReply, session_id: null, is_conclusion: false },
        { user_id: user.id, conversation_id: conversation.id, sender: "nova", content: novaReply, session_id: null, is_conclusion: false },
      ])
      .select("id,sender,content,created_at");

    if (saveError) {
      console.error("Could not save agent replies:", saveError);
      return json({ error: "Could not save agent replies" }, 500);
    }
    return json({ replies: saved ?? [] });
  } catch (error) {
    console.error("DUO AI response failed:", error);
    return json({ error: "The AI service could not generate a response. Check API billing, model access, and Supabase function logs." }, 502);
  }
});
