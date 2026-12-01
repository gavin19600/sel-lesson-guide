// 버셀 서버 함수: 브라우저가 보낸 프롬프트를 Anthropic API로 넘기고, 글자를 받는 대로 흘려보낸다.
// 필요한 환경변수: ANTHROPIC_API_KEY (필수), SITE_CODE (선택, 참여 코드),
//                 ANTHROPIC_MODEL / ANTHROPIC_MODEL_QUICK (선택, 모델 바꾸기)
const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
const MODEL_QUICK = process.env.ANTHROPIC_MODEL_QUICK || "claude-haiku-5-5";
const MAX_PROMPT = 400000;   // 글자 수
const MAX_IMAGES = 6;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

function codeOk(request) {
  const want = (process.env.SITE_CODE || "").trim();
  if (!want) return true;
  return (request.headers.get("x-site-code") || "").trim() === encodeURIComponent(want);
}

// 다른 누리집이 이 주소를 빌려 쓰지 못하게, 같은 누리집에서 온 요청만 받는다.
function sameSite(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).host === request.headers.get("host"); } catch { return false; }
}

export function GET() {
  return json(200, { ready: !!process.env.ANTHROPIC_API_KEY, needsCode: !!(process.env.SITE_CODE || "").trim() });
}

export async function POST(request) {
  if (!sameSite(request)) return json(403, { code: "forbidden" });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return json(503, { code: "no_key" });
  if (!codeOk(request)) return json(401, { code: "code_required" });

  let body;
  try { body = await request.json(); } catch { return json(400, { code: "bad_request" }); }
  const prompt = typeof body?.prompt === "string" ? body.prompt : "";
  if (!prompt.trim()) return json(400, { code: "bad_request" });
  if (prompt.length > MAX_PROMPT) return json(413, { code: "prompt_too_large" });
  const images = Array.isArray(body.images) ? body.images.slice(0, MAX_IMAGES) : [];
  const content = [];
  for (const im of images) {
    if (!im || !IMAGE_TYPES.has(im.type) || typeof im.data !== "string") return json(400, { code: "image_rejected" });
    content.push({ type: "image", source: { type: "base64", media_type: im.type, data: im.data } });
  }
  content.push({ type: "text", text: prompt });

  let up;
  try {
    up = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: request.signal,
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: body.tier === "quick" ? MODEL_QUICK : MODEL,
        max_tokens: body.tier === "quick" ? 1024 : 16000,
        stream: true,
        messages: [{ role: "user", content }]
      })
    });
  } catch { return json(502, { code: "upstream" }); }

  if (!up.ok || !up.body) {
    const s = up.status;
    let detail = ""; try { detail = (await up.json())?.error?.message || ""; } catch {}
    console.error("anthropic error", s, detail);
    if (s === 429 || s === 529) return json(429, { code: "rate_limited" });
    if (s === 413 || /too long|too large/i.test(detail)) return json(413, { code: "prompt_too_large" });
    if (s === 401 || s === 403) return json(503, { code: "bad_key" });
    if (s === 400 && /credit|billing/i.test(detail)) return json(503, { code: "no_credit" });
    if (s === 400 && /image/i.test(detail)) return json(400, { code: "image_rejected" });
    return json(502, { code: "upstream" });
  }

  // Anthropic의 SSE에서 글자 조각만 골라 그대로 흘려보낸다.
  const dec = new TextDecoder(), enc = new TextEncoder();
  const reader = up.body.getReader();
  let buf = "";
  const stream = new ReadableStream({
    async pull(ctl) {
      // 글자를 하나라도 내보내거나 끝날 때까지 읽는다(아무것도 내보내지 않고 돌아가면 흐름이 멈춘다).
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return ctl.close();
          buf += dec.decode(value, { stream: true });
          let i, sent = false;
          while ((i = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
            if (!line.startsWith("data:")) continue;
            let ev; try { ev = JSON.parse(line.slice(5)); } catch { continue; }
            if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") { ctl.enqueue(enc.encode(ev.delta.text)); sent = true; }
            else if (ev.type === "message_delta" && ev.delta?.stop_reason === "refusal") { ctl.enqueue(enc.encode("\u0000refused")); sent = true; }
            else if (ev.type === "error") { console.error("anthropic stream error", ev.error); return ctl.close(); }
          }
          if (sent) return;
        }
      } catch { try { ctl.close(); } catch {} }
    },
    cancel() { reader.cancel().catch(() => {}); }
  });
  return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" } });
}
