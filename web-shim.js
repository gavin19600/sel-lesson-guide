// Claude 밖(버셀 등 일반 누리집)에서 이 페이지를 열었을 때, Claude 아티팩트가 주던 기능을 대신한다.
// - AI 쓰기: /api/ai 서버 함수를 부른다
// - 파일 받기: 브라우저 내려받기
// - 내 자료: 이 브라우저(localStorage)에만 저장 (본문 코드가 알아서 처리)
// Claude 안에서 열면 window.claude가 이미 있으므로 아무것도 하지 않는다.
(() => {
  "use strict";
  if (window.claude && window.claude.use) return;
  const CODE_KEY = "sel-site-code";
  const getCode = () => { try { return localStorage.getItem(CODE_KEY) || ""; } catch { return ""; } };
  const setCode = v => { try { v ? localStorage.setItem(CODE_KEY, v) : localStorage.removeItem(CODE_KEY); } catch {} };
  let memCode = getCode();

  function askCode(wrong) {
    return new Promise(done => {
      const d = document.createElement("dialog");
      d.style.cssText = "width:min(420px,92vw);border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--ink);padding:20px";
      const t = document.createElement("b"); t.textContent = "참여 코드를 넣어 주세요";
      const p = document.createElement("p"); p.className = "hint"; p.style.margin = "6px 0 12px";
      p.textContent = wrong ? "코드가 맞지 않습니다. 다시 확인해 주세요." : "이 누리집의 AI 기능은 참여 코드를 받은 선생님만 쓸 수 있습니다.";
      const f = document.createElement("form"); f.method = "dialog"; f.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
      const i = document.createElement("input"); i.type = "password"; i.autocomplete = "off"; i.setAttribute("aria-label", "참여 코드");
      i.style.cssText = "flex:1;min-width:160px;border:1px solid var(--line);border-radius:8px;padding:10px 12px;background:var(--surface)";
      const ok = document.createElement("button"); ok.className = "btn"; ok.textContent = "확인"; ok.value = "ok";
      const no = document.createElement("button"); no.className = "btn ghost"; no.textContent = "취소"; no.value = "no"; no.type = "button";
      no.addEventListener("click", () => d.close("no"));
      f.append(i, ok, no); d.append(t, p, f); document.body.append(d);
      d.addEventListener("close", () => { const v = d.returnValue === "ok" ? i.value.trim() : ""; d.remove(); done(v); });
      d.showModal(); i.focus();
    });
  }

  const b64 = blob => new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes(String(r.result).split(",")[1] || ""); r.onerror = no; r.readAsDataURL(blob); });
  function parseJson(text) {
    let t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a < 0 || b <= a) throw { code:"invalid_json" };
    try { return JSON.parse(t.slice(a, b + 1)); } catch { throw { code:"invalid_json" }; }
  }
  const MAP = { rate_limited:"rate_limited", prompt_too_large:"prompt_too_large", image_rejected:"image_rejected", no_key:"sampling_disabled", bad_key:"sampling_disabled", no_credit:"sampling_disabled", daily_limit:"sampling_disabled", forbidden:"sampling_disabled" };
  // 이 누리집의 AI(API 키)를 쓸 수 없을 때는 Claude 아티팩트로 안내한다. 거기서는 쓰는 사람 본인의 Claude 계정(무료 회원 포함) 사용량으로 만든다.
  const CLAUDE_URL = "https://claude.ai/artifact/Je7rAu9Lpjhd7gvPRZ3Wah";
  const TO_CLAUDE = " 위 'Claude에서 열기'를 누르면 본인 Claude 계정(무료 회원도 가능)으로 쓸 수 있습니다.";
  const WHY = { no_key:"이 누리집에서는 AI를 바로 쓸 수 없습니다." + TO_CLAUDE, bad_key:"이 누리집의 AI 연결에 문제가 있습니다." + TO_CLAUDE, no_credit:"이 누리집의 AI 사용 한도를 다 썼습니다." + TO_CLAUDE, daily_limit:"오늘 이 누리집에서 쓸 수 있는 AI 횟수를 다 썼습니다. 내일 다시 눌러 주세요." + TO_CLAUDE };
  function claudeNotice(text) {
    let box = document.getElementById("claudeNotice");
    if (!box) {
      const maker = document.getElementById("maker"); if (!maker) return;
      box = document.createElement("section"); box.id = "claudeNotice"; box.className = "card";
      box.style.cssText = "display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;border-left:6px solid var(--gold)";
      const p = document.createElement("p"); p.style.cssText = "flex:1;min-width:240px";
      const a = document.createElement("a"); a.className = "btn"; a.href = CLAUDE_URL; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Claude에서 열기"; a.style.textDecoration = "none";
      const k = document.createElement("button"); k.type = "button"; k.className = "btn ghost"; k.textContent = "내 키로 이어 쓰기";
      k.addEventListener("click", () => keyDialog());
      box.append(p, a, k); maker.before(box);
    }
    box.firstChild.textContent = text;
  }
  const NOTICE_OFF = "과 찾기와 자료 만들기는 Claude에서 열어 쓰는 방식입니다. Claude 계정이 있으면 무료 회원도 본인 사용량 안에서 쓸 수 있습니다. 수업 재료와 사용 안내는 이 누리집에서 바로 볼 수 있습니다.";
  const NOTICE_OUT = "이 누리집의 AI 사용 한도를 다 썼습니다. Claude에서 열면 본인 Claude 계정(무료 회원도 가능)으로 이어서 쓸 수 있습니다.";
  fetch("/api/ai").then(r => r.json()).then(j => { if (!j.ready) { serverOff = true; if (!getKey()) claudeNotice(NOTICE_OFF + " 구글 AI 스튜디오 키가 있으면 '내 키로 이어 쓰기'로 이 누리집에서 바로 쓸 수도 있습니다."); } }).catch(() => {});

  // ---- 내 키로 이어 쓰기: 이 누리집의 AI를 쓸 수 없을 때, 쓰는 사람이 넣어 둔 구글 AI 스튜디오 키로 이어서 만든다.
  // 키는 이 브라우저에만 두고, 요청은 브라우저에서 구글로 바로 간다(이 누리집 서버를 거치지 않는다).
  const GKEY = "sel-gemini-key";
  const GMODELS = ["gemini-flash-latest", "gemini-flash-lite-latest"];
  const getKey = () => { try { return localStorage.getItem(GKEY) || ""; } catch { return ""; } };
  const setKey = v => { try { v ? localStorage.setItem(GKEY, v) : localStorage.removeItem(GKEY); } catch {} drawKeyState(); };
  let serverOff = false;
  const gUrl = (model, how) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:${how}`;

  async function checkKey(key) {
    let res;
    try { res = await fetch(gUrl(GMODELS[0], "generateContent"), { method:"POST", headers:{ "content-type":"application/json", "x-goog-api-key":key }, body:JSON.stringify({ contents:[{ parts:[{ text:"확인" }] }], generationConfig:{ maxOutputTokens:8 } }) }); }
    catch { return "network"; }
    if (res.ok || res.status === 429) return "ok";
    return res.status === 400 || res.status === 401 || res.status === 403 ? "bad" : "ok";
  }

  async function callGemini(prompt, opts, at = 0) {
    const o = opts || {}, key = getKey();
    const parts = [];
    for (const im of o.images || []) parts.push({ inline_data:{ mime_type:im.type || "image/jpeg", data:await b64(im) } });
    parts.push({ text:prompt });
    let res;
    try {
      res = await fetch(gUrl(GMODELS[at], "streamGenerateContent") + "?alt=sse", { method:"POST", signal:o.signal, headers:{ "content-type":"application/json", "x-goog-api-key":key }, body:JSON.stringify({ contents:[{ role:"user", parts }], generationConfig:{ responseMimeType:"application/json" } }) });
    } catch (e) { throw { code: o.signal && o.signal.aborted ? "cancelled" : "network" }; }
    if (!res.ok) {
      if ((res.status === 404 || res.status === 429 || res.status === 503) && at + 1 < GMODELS.length) return callGemini(prompt, opts, at + 1);
      if (res.status === 429) { try { ERR.rate_limited = "구글 AI 스튜디오 키의 무료 사용량을 다 썼습니다. 잠시 뒤나 내일 다시 눌러 주세요."; } catch {} throw { code:"rate_limited" }; }
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        let why = ""; try { why = JSON.stringify(await res.json()); } catch {}
        if (res.status !== 400 || /API_KEY|API key/i.test(why)) { try { ERR.sampling_disabled = "넣어 둔 구글 AI 스튜디오 키가 맞지 않습니다. '내 키로 이어 쓰기'에서 키를 다시 넣어 주세요."; } catch {} keyDialog(true); throw { code:"sampling_disabled" }; }
        throw { code:"prompt_too_large" };
      }
      throw { code:"upstream" };
    }
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = "", text = "", blocked = false;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream:true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line.startsWith("data:")) continue;
          let j; try { j = JSON.parse(line.slice(5)); } catch { continue; }
          if (j.promptFeedback && j.promptFeedback.blockReason) blocked = true;
          for (const p of (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []) if (typeof p.text === "string" && !p.thought) text += p.text;
          if (o.onText) try { o.onText({ text }); } catch {}
        }
      }
    } catch (e) { throw { code: o.signal && o.signal.aborted ? "cancelled" : "invalid_json" }; }
    if (blocked && !text) throw { code:"refused" };
    return parseJson(text);
  }

  function keyDialog(wrong) {
    if (document.getElementById("keyDialog")) return;
    const mk = (tag, text, css) => { const n = document.createElement(tag); if (text) n.textContent = text; if (css) n.style.cssText = css; return n; };
    const d = mk("dialog", "", "width:min(520px,94vw);max-height:88vh;overflow:auto;border:1px solid var(--line);border-radius:14px;background:var(--surface);color:var(--ink);padding:22px");
    d.id = "keyDialog";
    const head = mk("div", "", "display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px");
    const x = mk("button", "×", "border:0;background:transparent;font-size:1.6rem;line-height:1;cursor:pointer;color:var(--muted);min-width:44px;min-height:44px"); x.type = "button"; x.setAttribute("aria-label", "닫기");
    head.append(mk("b", "내 키로 이어 쓰기", "font-size:1.2rem"), x);
    const intro = mk("p", "이 누리집의 AI를 쓸 수 없을 때, 선생님이 직접 받은 구글 AI 스튜디오 키로 과 찾기와 자료 만들기를 이어서 합니다. 키는 신용카드 없이 무료로 받을 수 있습니다.", "margin:0 0 12px");
    const how = mk("div", "", "background:var(--indigo-soft);border-radius:10px;padding:14px 16px;display:flex;flex-direction:column;gap:8px");
    const l1 = mk("p", "1. ", "margin:0"); const a = mk("a", "aistudio.google.com/apikey"); a.href = "https://aistudio.google.com/apikey"; a.target = "_blank"; a.rel = "noopener"; l1.append(a, " 에 들어가 개인 구글 계정으로 로그인합니다.");
    const l2 = mk("p", "2. 'API 키 만들기'를 누르고, 나온 키를 통째로 복사해 아래 칸에 붙여 넣습니다.", "margin:0");
    const warn = mk("p", "학교·교육청 계정은 관리자가 이 기능을 막아 둔 경우가 많습니다. 키 만들기 단추가 없거나 오류가 나면 개인 지메일 계정으로 받아 주세요.", "margin:0;font-size:.9rem;color:var(--muted)");
    how.append(l1, l2, warn);
    const f = mk("form", "", "display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"); f.addEventListener("submit", e => e.preventDefault());
    const i = mk("input", "", "flex:1;min-width:200px;border:1px solid var(--line);border-radius:8px;padding:12px;background:var(--surface);color:var(--ink);font:inherit");
    i.type = "password"; i.autocomplete = "off"; i.spellcheck = false; i.placeholder = "구글 AI 스튜디오 키 붙여 넣기"; i.setAttribute("aria-label", "구글 AI 스튜디오 키");
    const ok = mk("button", "연결"); ok.className = "btn"; ok.type = "submit";
    f.append(i, ok);
    const msg = mk("p", wrong ? "넣어 둔 키가 맞지 않습니다. 다시 넣어 주세요." : getKey() ? "지금 키가 연결되어 있습니다. 새 키를 넣으면 바뀝니다." : "", "margin:10px 0 0;font-weight:600;min-height:1.4em"); msg.setAttribute("aria-live", "polite");
    const del = mk("button", "연결한 키 지우기"); del.className = "btn small ghost"; del.type = "button"; del.hidden = !getKey(); del.style.marginTop = "8px";
    const note = mk("p", "키는 지금 쓰는 이 브라우저에만 저장되고 이 누리집 서버로는 보내지 않습니다. 이어 쓰는 동안 교과서 내용은 구글 AI로 전달되며, 사용량은 선생님 구글 계정의 무료 한도에서 빠집니다. 함께 쓰는 컴퓨터에서는 다 쓴 뒤 키를 지워 주세요.", "margin:14px 0 0;font-size:.85rem;color:var(--muted)");
    d.append(head, intro, how, f, msg, del, note); document.body.append(d);
    const close = () => { d.close(); d.remove(); };
    x.addEventListener("click", close); d.addEventListener("cancel", e => { e.preventDefault(); close(); });
    del.addEventListener("click", () => { setKey(""); del.hidden = true; msg.textContent = "키를 지웠습니다."; });
    f.addEventListener("submit", async () => {
      const v = i.value.trim().replace(/\s+/g, "");
      if (v.length < 20) { msg.textContent = "키를 통째로 붙여 넣어 주세요."; return; }
      ok.disabled = true; msg.textContent = "키를 확인하는 중…";
      const r = await checkKey(v); ok.disabled = false;
      if (r === "bad") { msg.textContent = "이 키로는 연결되지 않습니다. 키를 다시 복사해 붙여 넣어 주세요."; return; }
      if (r === "network") { msg.textContent = "구글에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요."; return; }
      setKey(v); i.value = ""; del.hidden = false; msg.textContent = "연결했습니다. 창을 닫고 다시 '과 찾기'나 '자료 만들기'를 눌러 주세요.";
    });
    d.showModal(); i.focus();
  }
  // 과 찾기 단추 아래에 여는 곳을 둔다.
  function drawKeyState() {
    const go = document.querySelector("#maker .go"); if (!go) return;
    let b = document.getElementById("keyOpen");
    if (!b) {
      b = document.createElement("button"); b.id = "keyOpen"; b.type = "button";
      b.style.cssText = "border:0;background:transparent;color:var(--indigo);font:inherit;font-size:.9rem;text-decoration:underline;cursor:pointer;padding:10px 4px;min-height:44px;text-align:left";
      b.addEventListener("click", () => keyDialog());
      go.after(b);
    }
    b.textContent = getKey() ? "구글 키 연결됨 · 내 키로 이어 쓰기 설정" : "AI가 안 될 때 · 내 키로 이어 쓰기";
  }
  drawKeyState();

  async function call(prompt, opts, wrong) {
    if (serverOff && getKey()) return callGemini(prompt, opts);
    const o = opts || {};
    const images = [];
    for (const im of o.images || []) images.push({ type:im.type || "image/jpeg", data:await b64(im) });
    let res;
    try {
      res = await fetch("/api/ai", { method:"POST", signal:o.signal, headers:{ "content-type":"application/json", "x-site-code":encodeURIComponent(memCode) }, body:JSON.stringify({ prompt, tier:o.modelTier === "quick" ? "quick" : "main", images }) });
    } catch (e) { throw { code: o.signal && o.signal.aborted ? "cancelled" : "network" }; }
    if (res.status === 401) {
      const v = await askCode(wrong || !!memCode);
      if (!v) throw { code:"not_granted" };
      memCode = v; setCode(v);
      return call(prompt, opts, true);
    }
    if (!res.ok) {
      let c = ""; try { c = (await res.json()).code || ""; } catch {}
      if (res.status === 413) c = c || "prompt_too_large";
      // 본문 코드의 안내 문구를 이 누리집 사정에 맞게 바꿔 둔다.
      try { if (WHY[c]) ERR.sampling_disabled = WHY[c]; } catch {}
      if (WHY[c]) {
        serverOff = true;
        if (getKey()) return callGemini(prompt, opts);
        claudeNotice((c === "no_credit" || c === "daily_limit" ? NOTICE_OUT : NOTICE_OFF) + " 구글 AI 스튜디오 키가 있으면 '내 키로 이어 쓰기'로 이 누리집에서 바로 이어 쓸 수도 있습니다.");
        try { ERR.sampling_disabled = WHY[c] + " 또는 '내 키로 이어 쓰기'를 눌러 구글 AI 스튜디오 키를 연결해 주세요."; } catch {}
      }
      throw { code: MAP[c] || "upstream" };
    }
    const reader = res.body.getReader(), dec = new TextDecoder();
    let text = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += dec.decode(value, { stream:true });
        if (o.onText) try { o.onText({ text }); } catch {}
      }
    } catch (e) { throw { code: o.signal && o.signal.aborted ? "cancelled" : "invalid_json" }; }
    if (text.includes("\u0000refused")) throw { code:"refused" };
    return parseJson(text);
  }

  const sample = {
    json: (prompt, opts) => call(prompt, opts),
    limits: async () => ({ images:{ maxCount:6 } })
  };
  const downloads = {
    async save(f) {
      const blob = f.data instanceof Blob ? f.data : new Blob([f.data]);
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = f.filename || "수업자료"; a.hidden = true;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  };
  const caps = { sample, downloads };
  window.claude = { use: name => caps[name] ? Promise.resolve(caps[name]) : Promise.reject({ code:"unavailable" }) };

  // Claude 계정·구글 드라이브 연결을 전제로 한 안내 문구를 일반 누리집에 맞게 고친다.
  const swap = (node, from, to) => { if (node && node.textContent.includes(from)) node.textContent = node.textContent.replace(from, to); };
  for (const d of document.querySelectorAll("details.alt-link")) d.hidden = true;
  for (const n of document.querySelectorAll(".hint, .how-steps span")) {
    swap(n, "Claude 무료 회원도 이 방법으로 쓸 수 있습니다. ", "");
    swap(n, "Claude 계정이 있으면 무료 회원도 쓸 수 있습니다. ", "");
    swap(n, "쓰는 사람 본인의 Claude 사용량으로 AI가 작성합니다.", "AI(Claude)가 작성합니다.");
    swap(n, "구글 드라이브 링크로 넣거나(유료 플랜) 본문을 붙여 넣어도 됩니다.", "본문을 붙여 넣어도 됩니다.");
  }
  for (const li of document.querySelectorAll(".notes li")) {
    if (!li.textContent.startsWith("Claude 계정이 필요합니다.")) continue;
    const b = document.createElement("b"); b.textContent = "만든 자료는 이 브라우저에만 저장됩니다.";
    li.replaceChildren(b, " '내 자료'는 지금 쓰는 기기의 이 브라우저에만 남으니, 필요한 파일은 바로 받아 두세요. AI 기능에 참여 코드를 묻는 경우 만든이에게 받은 코드를 넣어 주세요.");
  }
})();
