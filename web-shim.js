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
  const MAP = { rate_limited:"rate_limited", prompt_too_large:"prompt_too_large", image_rejected:"image_rejected", no_key:"sampling_disabled", bad_key:"sampling_disabled", no_credit:"sampling_disabled", forbidden:"sampling_disabled" };
  // 이 누리집의 AI(API 키)를 쓸 수 없을 때는 Claude 아티팩트로 안내한다. 거기서는 쓰는 사람 본인의 Claude 계정(무료 회원 포함) 사용량으로 만든다.
  const CLAUDE_URL = "https://claude.ai/artifact/Je7rAu9Lpjhd7gvPRZ3Wah";
  const TO_CLAUDE = " 위 'Claude에서 열기'를 누르면 본인 Claude 계정(무료 회원도 가능)으로 쓸 수 있습니다.";
  const WHY = { no_key:"이 누리집에서는 AI를 바로 쓸 수 없습니다." + TO_CLAUDE, bad_key:"이 누리집의 AI 연결에 문제가 있습니다." + TO_CLAUDE, no_credit:"이 누리집의 AI 사용 한도를 다 썼습니다." + TO_CLAUDE };
  function claudeNotice(text) {
    let box = document.getElementById("claudeNotice");
    if (!box) {
      const maker = document.getElementById("maker"); if (!maker) return;
      box = document.createElement("section"); box.id = "claudeNotice"; box.className = "card";
      box.style.cssText = "display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;border-left:6px solid var(--gold)";
      const p = document.createElement("p"); p.style.cssText = "flex:1;min-width:240px";
      const a = document.createElement("a"); a.className = "btn"; a.href = CLAUDE_URL; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Claude에서 열기"; a.style.textDecoration = "none";
      box.append(p, a); maker.before(box);
    }
    box.firstChild.textContent = text;
  }
  const NOTICE_OFF = "과 찾기와 자료 만들기는 Claude에서 열어 쓰는 방식입니다. Claude 계정이 있으면 무료 회원도 본인 사용량 안에서 쓸 수 있습니다. 수업 재료와 사용 안내는 이 누리집에서 바로 볼 수 있습니다.";
  const NOTICE_OUT = "이 누리집의 AI 사용 한도를 다 썼습니다. Claude에서 열면 본인 Claude 계정(무료 회원도 가능)으로 이어서 쓸 수 있습니다.";
  fetch("/api/ai").then(r => r.json()).then(j => { if (!j.ready) claudeNotice(NOTICE_OFF); }).catch(() => {});

  async function call(prompt, opts, wrong) {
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
      if (WHY[c]) claudeNotice(c === "no_credit" ? NOTICE_OUT : NOTICE_OFF);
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
