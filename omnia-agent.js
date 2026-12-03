/* omnia-agent.js: tampilan chat AI AGEN OMNIA di website.
   Balasan dibuat karyawan AI di server dan diambil lewat fungsi store-chat. */
(function () {
  "use strict";

  var CFG = {
    waNumber: typeof WA_NUMBER !== "undefined" ? WA_NUMBER : "6283823102360",
    chatUrl: "https://ianvkkefykbhvmxummye.supabase.co/functions/v1/store-chat",
    autoOpenMs: 3000,
    pollMs: 4000,
    waitMs: 90000,
    storageKey: "omnia_agent_v3",
    lastKey: "omnia_karyawan_last",
    sessionKey: "omnia_agent_auto"
  };

  var GREETING = "Halo kak, selamat datang di OMNIA Store! Saya AI Agen OMNIA. Boleh saya tahu dulu, kakak sedang mencari apa hari ini?";

  var QUICK = [
    { label: "Lihat produk", text: "Lihat produk" },
    { label: "Mau jualan", text: "Mau jualan" },
    { label: "Untuk pribadi", text: "Untuk pribadi" },
    { label: "Mau beli", text: "Mau beli" }
  ];

  var el = {};
  var state = loadState();
  var lastSeen = Number(localStorage.getItem(CFG.lastKey) || 0);
  var waitTimer = null;

  function loadState() {
    try {
      var s = JSON.parse(localStorage.getItem(CFG.storageKey));
      if (s && Array.isArray(s.history)) return s;
    } catch (e) {}
    return { history: [] };
  }
  function save() {
    try {
      if (state.history.length > 80) state.history = state.history.slice(-80);
      localStorage.setItem(CFG.storageKey, JSON.stringify(state));
    } catch (e) {}
  }

  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function isOpen() { return !!el.panel && el.panel.classList.contains("open"); }
  function showTyping(on) { if (el.typing) el.typing.hidden = !on; }

  function renderMsg(m) {
    var row = h("div", "oa-row " + (m.from === "user" ? "me" : "bot"));
    row.appendChild(h("div", "oa-bub", m.text));
    if (m.link) {
      var acts = h("div", "oa-acts");
      var a = h("a", "oa-act cta", m.link.label);
      a.href = m.link.url;
      a.target = "_blank";
      a.rel = "noopener";
      acts.appendChild(a);
      row.appendChild(acts);
    }
    el.msgs.appendChild(row);
    el.msgs.scrollTop = el.msgs.scrollHeight;
  }

  /* Balasan karyawan (remote) tidak dicatat ulang, karena sudah ada di database */
  function addMsg(m) {
    state.history.push(m);
    save();
    if (el.msgs) renderMsg(m);
    if (window.OmniaHub && !m.remote) window.OmniaHub.message(m);
  }

  /* Kalau karyawan tidak membalas dalam 90 detik, arahkan ke WhatsApp */
  function waitReply() {
    clearTimeout(waitTimer);
    waitTimer = setTimeout(function () {
      showTyping(false);
      addMsg({
        from: "bot",
        text: "Maaf kak, balasan kami sedikit tertunda. Pesan kakak sudah tercatat. Kakak juga bisa langsung chat admin kami.",
        link: {
          label: "Chat admin di WhatsApp",
          url: "https://wa.me/" + CFG.waNumber + "?text=" + encodeURIComponent("Halo OMNIA Store, saya ingin dibantu admin.")
        }
      });
    }, CFG.waitMs);
  }

  function send(text) {
    text = String(text || "").trim();
    if (!text) return;
    addMsg({ from: "user", text: text });
    if (el.input) el.input.value = "";
    showTyping(true);
    waitReply();
  }

  function say(text, remote) {
    addMsg({ from: "bot", text: text, remote: !!remote });
    if (remote) {
      clearTimeout(waitTimer);
      showTyping(false);
    }
  }

  function poll() {
    if (!window.OmniaHub || !OmniaHub.session) return;
    fetch(CFG.chatUrl + "?session=" + encodeURIComponent(OmniaHub.session) + "&after=" + lastSeen)
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        (rows || []).forEach(function (row) {
          lastSeen = Math.max(lastSeen, Number(row.id));
          localStorage.setItem(CFG.lastKey, String(lastSeen));
          say(row.body, true);
        });
      })
      .catch(function () {});
  }

  function openChat() {
    el.panel.classList.add("open");
    if (!state.history.length) addMsg({ from: "bot", text: GREETING });
    el.msgs.scrollTop = el.msgs.scrollHeight;
  }
  function closeChat() { if (el.panel) el.panel.classList.remove("open"); }

  function build() {
    el.fab = h("button", "oa-fab", "🛒");
    el.fab.type = "button";
    el.fab.setAttribute("aria-label", "Buka chat AI AGEN OMNIA");

    el.panel = h("section", "oa-panel");
    el.panel.setAttribute("role", "dialog");
    el.panel.setAttribute("aria-label", "AI AGEN OMNIA");

    var head = h("header", "oa-head");
    var meta = h("div", "oa-meta");
    meta.appendChild(h("strong", "", "AI AGEN OMNIA"));
    meta.appendChild(h("span", "oa-sub", "Online · siap bantu 24 jam"));
    el.close = h("button", "oa-x", "✕");
    el.close.type = "button";
    el.close.setAttribute("aria-label", "Tutup chat");
    head.appendChild(h("div", "oa-av", "🛒"));
    head.appendChild(meta);
    head.appendChild(el.close);

    el.msgs = h("div", "oa-msgs");
    el.msgs.setAttribute("aria-live", "polite");

    el.typing = h("div", "oa-typing");
    el.typing.hidden = true;
    el.typing.appendChild(h("span"));
    el.typing.appendChild(h("span"));
    el.typing.appendChild(h("span"));

    el.quick = h("div", "oa-quick");
    QUICK.forEach(function (q) {
      var b = h("button", "oa-chip", q.label);
      b.type = "button";
      b.addEventListener("click", function () { send(q.text); });
      el.quick.appendChild(b);
    });

    el.form = h("form", "oa-form");
    el.input = h("input", "oa-input");
    el.input.type = "text";
    el.input.placeholder = "Tulis pesan...";
    el.input.maxLength = 300;
    el.input.autocomplete = "off";
    var sendBtn = h("button", "oa-send", "Kirim");
    sendBtn.type = "submit";
    el.form.appendChild(el.input);
    el.form.appendChild(sendBtn);
    el.form.addEventListener("submit", function (e) {
      e.preventDefault();
      send(el.input.value);
    });

    el.panel.appendChild(head);
    el.panel.appendChild(el.msgs);
    el.panel.appendChild(el.typing);
    el.panel.appendChild(el.quick);
    el.panel.appendChild(el.form);
    document.body.appendChild(el.fab);
    document.body.appendChild(el.panel);

    state.history.forEach(renderMsg);

    el.fab.addEventListener("click", function () {
      if (isOpen()) closeChat(); else openChat();
    });
    el.close.addEventListener("click", closeChat);
  }

  /* Pasang CSS agen sendiri, supaya index.html cukup satu baris */
  function injectCss() {
    if (document.querySelector('link[href="omnia-agent.css"]')) return;
    var l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "omnia-agent.css";
    document.head.appendChild(l);
  }

  /* Tambahkan blok QRIS di bagian pemesanan */
  function injectQris() {
    var pesan = document.getElementById("pesan");
    if (!pesan || document.getElementById("oa-qris")) return;
    var kolom = pesan.querySelector(".split > div");
    if (!kolom) return;
    var box = document.createElement("div");
    box.id = "oa-qris";
    box.style.cssText = "text-align:center;padding:20px;border:1px solid #E6EBF2;border-radius:16px;background:#fff;margin-top:16px;max-width:340px";
    box.innerHTML =
      '<img src="qris-omnia.png" alt="QRIS OMNIA Store" style="width:220px;max-width:100%;height:auto;border-radius:12px">' +
      '<p style="margin:12px 0 0;font-weight:700;color:#0E1B2E">Bayar pakai QRIS DANA</p>' +
      '<p style="margin:6px 0 0;font-size:14px;color:#66728A">Setelah transfer, kirim bukti dan kode order lewat chat AI AGEN OMNIA atau WhatsApp.</p>';
    kolom.appendChild(box);
  }

  /* Perbarui teks FAQ pembayaran */
  function fixFaq() {
    document.querySelectorAll(".faq details p").forEach(function (p) {
      if (p.textContent.indexOf("Detail pembayaran dikirim") !== -1) {
        p.textContent = "Scan QRIS DANA OMNIA Store di bagian pembayaran, lalu transfer sesuai total. Setelah itu kirim bukti transfer dan kode order lewat chat atau WhatsApp. Pesanan diproses setelah pembayaran dicek.";
      }
    });
  }

  /* Buka otomatis sekali per sesi browser */
  function autoOpenOnce() {
    try {
      if (sessionStorage.getItem(CFG.sessionKey)) return;
      sessionStorage.setItem(CFG.sessionKey, "1");
    } catch (e) {}
    if (!isOpen()) openChat();
  }

  function init() {
    injectCss();
    injectQris();
    fixFaq();
    build();
    poll();
    setInterval(poll, CFG.pollMs);
    setTimeout(autoOpenOnce, CFG.autoOpenMs);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
