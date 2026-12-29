/* ==========================================================
   LEVELUP Gaming Service
   Interaksi frontend tanpa framework.

   KONFIGURASI:
   Isi WHATSAPP_NUMBER dengan nomor bisnis format internasional,
   tanpa tanda +, spasi, atau strip. Contoh: 6281234567890
   ========================================================== */
(() => {
  "use strict";

  const WHATSAPP_NUMBER = "6281351568950";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const money = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  });

  const elements = {
    header: $(".site-header"),
    menuToggle: $("#menuToggle"),
    navLinks: $("#navLinks"),
    modal: $("#orderModal"),
    modalPanel: $(".order-modal"),
    modalClose: $("#modalClose"),
    orderForm: $("#orderForm"),
    customerName: $("#customerName"),
    gameName: $("#gameName"),
    playerId: $("#playerId"),
    serviceSelect: $("#serviceType"),
    durationField: $("#durationField"),
    durationHours: $("#durationHours"),
    preferredDate: $("#preferredDate"),
    orderNote: $("#orderNote"),
    complianceWrap: $("#complianceWrap"),
    complianceConfirm: $("#complianceConfirm"),
    quoteLabel: $("#quoteLabel"),
    quoteDescription: $("#quoteDescription"),
    quoteAmount: $("#quoteAmount"),
    orderResult: $("#orderResult"),
    orderSummary: $("#orderSummary"),
    orderStatus: $("#orderStatus"),
    continuePayment: $("#continuePayment"),
    copyOrder: $("#copyOrder"),
    whatsappOrder: $("#whatsappOrder"),
    contactHint: $("#contactHint"),
    paymentPanel: $("#paymentPanel"),
    paymentOrderCode: $("#paymentOrderCode"),
    paymentAmount: $("#paymentAmount"),
    paymentInstructionTitle: $("#paymentInstructionTitle"),
    paymentInstructionText: $("#paymentInstructionText"),
    paymentCredential: $("#paymentCredential"),
    paymentHint: $("#paymentHint"),
    demoQrWrap: $("#demoQrWrap"),
    paymentSuccessNotice: $("#paymentSuccessNotice"),
    paymentSuccessText: $("#paymentSuccessText"),
    paymentSuccessPopup: $("#paymentSuccessPopup"),
    paymentPopupClose: $("#paymentPopupClose"),
    paymentPopupDone: $("#paymentPopupDone"),
    paymentPopupCode: $("#paymentPopupCode"),
    paymentPopupAmount: $("#paymentPopupAmount"),
    paymentPopupMessage: $("#paymentPopupMessage"),
    paymentActions: $("#paymentActions"),
    payDemoButton: $("#payDemoButton"),
    enableNotifications: $("#enableNotifications"),
    scrollProgress: $("#scrollProgress span"),
    toast: $("#toast"),
    ambientCanvas: $("#ambientCanvas"),
  };

  const SERVICE_CONFIG = {
    "Progress Support": {
      basePrice: 25000,
      billing: "order",
      description: "Harga awal per pesanan. Harga akhir disepakati setelah target dan aturan game diperiksa.",
    },
    "Coaching Personal": {
      basePrice: 35000,
      billing: "hour",
      description: "Rp35.000 per jam. Pilih durasi sesi untuk menghitung estimasi.",
    },
    "Mabar Partner": {
      basePrice: 20000,
      billing: "hour",
      description: "Rp20.000 per jam. Pilih durasi sesi untuk menghitung estimasi.",
    },
  };

  let latestOrderText = "";
  let currentOrder = null;
  let currentPaymentMethod = "QRIS";
  let paymentReference = "";
  let toastTimer = null;
  let lastFocusedElement = null;
  let scrollTicking = false;

  // Aktifkan lapisan visual sejak halaman dimuat.
  initAmbientParticles();
  initCursorAura();
  initTiltInteractions();
  initCountUp();

  // Tahun footer dan batas minimal tanggal pemesanan.
  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();
  if (elements.preferredDate) {
    const now = new Date();
    const localToday = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
    elements.preferredDate.min = localToday;
  }

  function showToast(message) {
    if (!elements.toast) return;
    elements.toast.textContent = message;
    elements.toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => elements.toast.classList.remove("show"), 3000);
  }

  function closeMobileMenu() {
    if (!elements.navLinks || !elements.menuToggle) return;
    elements.navLinks.classList.remove("open");
    elements.menuToggle.setAttribute("aria-expanded", "false");
    elements.menuToggle.setAttribute("aria-label", "Buka menu");
  }

  function getFocusableElements() {
    if (!elements.modalPanel) return [];
    return $$("a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])", elements.modalPanel)
      .filter((item) => !item.hidden && item.getAttribute("aria-hidden") !== "true");
  }

  function openModal(serviceName = "") {
    if (!elements.modal || !elements.orderForm) return;
    lastFocusedElement = document.activeElement;
    if (serviceName && SERVICE_CONFIG[serviceName]) {
      elements.serviceSelect.value = serviceName;
    }
    elements.orderResult.hidden = true;
    elements.paymentPanel.hidden = true;
    currentOrder = null;
    latestOrderText = "";
    paymentReference = "";
    elements.modal.classList.add("show");
    elements.modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    updateQuote();
    window.setTimeout(() => elements.customerName?.focus(), 80);
  }

  function closeModal() {
    if (!elements.modal || !elements.modal.classList.contains("show")) return;
    elements.modal.classList.remove("show");
    elements.modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
    }
  }

  // Ambient particle field: ringan, tanpa library, dan berhenti saat tab tersembunyi.
  function initAmbientParticles() {
    const canvas = elements.ambientCanvas || $("#ambientCanvas");
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let particles = [];
    let frameId = 0;
    let lastFrame = 0;
    const pointer = { x: -1000, y: -1000 };
    const maxDpr = Math.min(window.devicePixelRatio || 1, 1.5);

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * maxDpr);
      canvas.height = Math.round(height * maxDpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(maxDpr, 0, 0, maxDpr, 0, 0);
      const amount = Math.min(68, Math.max(24, Math.round(width / 19)));
      particles = Array.from({ length: amount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.24,
        vy: (Math.random() - 0.5) * 0.24,
        radius: Math.random() * 1.45 + 0.55,
        alpha: Math.random() * 0.38 + 0.12,
        hue: Math.random() > 0.72 ? 255 : 170,
      }));
    }

    function draw(time = 0) {
      if (document.hidden) {
        frameId = 0;
        return;
      }
      if (time - lastFrame < 28) {
        frameId = window.requestAnimationFrame(draw);
        return;
      }
      lastFrame = time;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        if (p.y < -10) p.y = height + 10;
        if (p.y > height + 10) p.y = -10;

        const dx = pointer.x - p.x;
        const dy = pointer.y - p.y;
        const distanceToPointer = Math.hypot(dx, dy);
        if (distanceToPointer < 115 && distanceToPointer > 0) {
          p.x -= (dx / distanceToPointer) * 0.12;
          p.y -= (dy / distanceToPointer) * 0.12;
        }

        ctx.beginPath();
        ctx.fillStyle = p.hue === 255
          ? `rgba(166,145,255,${p.alpha})`
          : `rgba(113,230,209,${p.alpha})`;
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        for (let j = i + 1; j < particles.length; j += 1) {
          const q = particles[j];
          const dx2 = p.x - q.x;
          const dy2 = p.y - q.y;
          const distance = Math.hypot(dx2, dy2);
          if (distance < 112) {
            ctx.beginPath();
            ctx.strokeStyle = `rgba(113,230,209,${(1 - distance / 112) * 0.075})`;
            ctx.lineWidth = 0.7;
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }
      }
      frameId = window.requestAnimationFrame(draw);
    }

    function start() {
      if (!frameId && !document.hidden) frameId = window.requestAnimationFrame(draw);
    }
    function stop() {
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = 0;
    }

    resize();
    start();
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());
    window.addEventListener("pointermove", (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    }, { passive: true });
  }

  // Spotlight halus yang mengikuti pointer di desktop.
  function initCursorAura() {
    const aura = $("#cursorAura");
    if (!aura || window.matchMedia("(pointer: coarse), (prefers-reduced-motion: reduce)").matches) return;
    let queued = false;
    let x = 0;
    let y = 0;
    window.addEventListener("pointermove", (event) => {
      x = event.clientX;
      y = event.clientY;
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(() => {
        aura.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
        queued = false;
      });
    }, { passive: true });
  }

  // Tilt 3D pada hero card dan kartu layanan menggunakan koordinat pointer.
  function initTiltInteractions() {
    if (window.matchMedia("(pointer: coarse), (prefers-reduced-motion: reduce)").matches) return;

    const heroArt = $(".hero-art");
    const levelCard = $(".level-card");
    if (heroArt && levelCard) {
      heroArt.addEventListener("pointermove", (event) => {
        const rect = heroArt.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;
        const rotateY = (x - 0.5) * 17;
        const rotateX = (0.5 - y) * 13;
        heroArt.style.setProperty("--hero-tilt-x", `${rotateX.toFixed(2)}deg`);
        heroArt.style.setProperty("--hero-tilt-y", `${rotateY.toFixed(2)}deg`);
        levelCard.style.setProperty("--shine-x", `${(x * 100).toFixed(1)}%`);
        levelCard.style.setProperty("--shine-y", `${(y * 100).toFixed(1)}%`);
      }, { passive: true });
      heroArt.addEventListener("pointerleave", () => {
        heroArt.style.setProperty("--hero-tilt-x", "0deg");
        heroArt.style.setProperty("--hero-tilt-y", "0deg");
        levelCard.style.setProperty("--shine-x", "50%");
        levelCard.style.setProperty("--shine-y", "30%");
      });
    }

    $$(".service-card").forEach((card) => {
      card.addEventListener("pointermove", (event) => {
        const rect = card.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;
        const rotateY = (x - 0.5) * 8;
        const rotateX = (0.5 - y) * 7;
        card.style.setProperty("--card-tilt-x", `${rotateX.toFixed(2)}deg`);
        card.style.setProperty("--card-tilt-y", `${rotateY.toFixed(2)}deg`);
        card.style.setProperty("--spot-x", `${(x * 100).toFixed(1)}%`);
        card.style.setProperty("--spot-y", `${(y * 100).toFixed(1)}%`);
        card.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-5px)`;
      }, { passive: true });
      card.addEventListener("pointerleave", () => {
        card.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0)";
      });
    });
  }

  // Menghitung angka XP ketika kartu hero memasuki layar.
  function initCountUp() {
    const counters = $$('[data-count]');
    if (!counters.length) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animate = (element) => {
      const target = Number(element.dataset.count || 0);
      if (!Number.isFinite(target)) return;
      if (reducedMotion) {
        element.textContent = target.toLocaleString("id-ID");
        return;
      }
      const startTime = performance.now();
      const duration = 1400;
      const tick = (now) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - progress, 4);
        element.textContent = Math.round(target * eased).toLocaleString("id-ID");
        if (progress < 1) window.requestAnimationFrame(tick);
      };
      window.requestAnimationFrame(tick);
    };
    if (!("IntersectionObserver" in window)) {
      counters.forEach(animate);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        animate(entry.target);
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.7 });
    counters.forEach((counter) => observer.observe(counter));
  }

  function updateQuote() {
    const serviceName = elements.serviceSelect.value;
    const config = SERVICE_CONFIG[serviceName];
    if (!config) return;

    const isHourly = config.billing === "hour";
    const duration = Math.max(1, Number(elements.durationHours.value) || 1);
    const estimate = isHourly ? config.basePrice * duration : config.basePrice;

    elements.durationField.hidden = !isHourly;
    elements.durationHours.disabled = !isHourly;
    elements.complianceWrap.hidden = serviceName !== "Progress Support";
    elements.complianceConfirm.disabled = serviceName !== "Progress Support";
    if (serviceName !== "Progress Support") elements.complianceConfirm.checked = false;

    elements.quoteLabel.textContent = isHourly ? `Estimasi ${duration} jam` : "Estimasi awal";
    elements.quoteDescription.textContent = config.description;
    elements.quoteAmount.textContent = isHourly ? money.format(estimate) : `Mulai ${money.format(estimate)}`;
  }

  function formatDate(dateValue) {
    if (!dateValue) return "Belum ditentukan";
    const date = new Date(`${dateValue}T00:00:00`);
    if (Number.isNaN(date.getTime())) return "Belum ditentukan";
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(date);
  }

  function makeOrderCode() {
    const now = new Date();
    const datePart = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("");
    let randomPart = "";
    if (window.crypto?.getRandomValues) {
      const bytes = new Uint8Array(3);
      window.crypto.getRandomValues(bytes);
      randomPart = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
    } else {
      randomPart = Math.random().toString(36).slice(2, 8).toUpperCase();
    }
    return `LVL-${datePart}-${randomPart}`;
  }

  function clearInvalidState() {
    $$("[aria-invalid='true']", elements.orderForm).forEach((field) => field.removeAttribute("aria-invalid"));
  }

  function markInvalid(field, message) {
    field.setAttribute("aria-invalid", "true");
    field.focus();
    showToast(message);
  }

  function validateOrder(data) {
    clearInvalidState();
    const name = String(data.get("customerName") || "").trim();
    const game = String(data.get("gameName") || "").trim();
    const service = String(data.get("serviceType") || "");

    if (!name) {
      markInvalid(elements.customerName, "Nama pelanggan perlu diisi.");
      return false;
    }
    if (!game) {
      markInvalid(elements.gameName, "Nama game perlu diisi.");
      return false;
    }
    if (!SERVICE_CONFIG[service]) {
      markInvalid(elements.serviceSelect, "Silakan pilih layanan.");
      return false;
    }
    if (service === "Progress Support" && !elements.complianceConfirm.checked) {
      showToast("Konfirmasi aturan game sebelum memilih Progress Support.");
      elements.complianceConfirm.focus();
      return false;
    }
    if (elements.preferredDate.value) {
      const chosen = new Date(`${elements.preferredDate.value}T00:00:00`);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (chosen < today) {
        markInvalid(elements.preferredDate, "Tanggal pilihan tidak boleh berada di masa lalu.");
        return false;
      }
    }
    return true;
  }

  function createOrderSummary(formData) {
    const name = String(formData.get("customerName") || "").trim();
    const game = String(formData.get("gameName") || "").trim();
    const playerId = String(formData.get("playerId") || "").trim();
    const service = String(formData.get("serviceType") || "");
    const duration = Number(formData.get("durationHours") || 1);
    const schedule = String(formData.get("preferredDate") || "");
    const note = String(formData.get("orderNote") || "").trim();
    const config = SERVICE_CONFIG[service];
    const isHourly = config.billing === "hour";
    const estimate = isHourly ? config.basePrice * duration : config.basePrice;
    const orderCode = makeOrderCode();
    const priceText = isHourly
      ? `${money.format(estimate)} (${duration} jam)`
      : `Mulai ${money.format(estimate)}; harga akhir dikonfirmasi`;

    const text = [
      "PESANAN LEVELUP GAMING SERVICE",
      `Kode pesanan: ${orderCode}`,
      `Nama: ${name}`,
      `Game: ${game}`,
      `Player ID: ${playerId || "Tidak dicantumkan"}`,
      `Layanan: ${service}`,
      ...(isHourly ? [`Durasi: ${duration} jam`] : []),
      `Tanggal pilihan: ${formatDate(schedule)}`,
      `Estimasi biaya: ${priceText}`,
      `Target/catatan: ${note || "Belum ada catatan"}`,
      "",
      "Mohon konfirmasi ketersediaan, aturan game, jadwal, dan harga akhir sebelum layanan dimulai.",
      "Keamanan: Saya tidak memberikan password, OTP, atau informasi pemulihan akun.",
    ].join("\n");

    return { code: orderCode, amount: estimate, service, game, customer: name, text, paid: false };
  }

  function makeDemoReference() {
    const bytes = new Uint8Array(4);
    if (window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(bytes);
      return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
    }
    return Math.random().toString(16).slice(2, 10).toUpperCase();
  }

  function updatePaymentMethod(method) {
    if (!currentOrder || currentOrder.paid) return;
    const supportedMethods = ["QRIS", "Virtual Account", "E-Wallet"];
    if (!supportedMethods.includes(method)) return;

    currentPaymentMethod = method;
    paymentReference = makeDemoReference();
    $$("[data-payment-method]").forEach((button) => {
      const selected = button.dataset.paymentMethod === method;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });

    const details = {
      QRIS: {
        title: "QRIS Demo",
        text: "Gunakan tampilan ini sebagai contoh halaman QRIS. QR ini tidak dapat dipindai dan tidak terhubung ke penyedia pembayaran.",
        credential: `LVL-DEMO-QRIS-${paymentReference}`,
        hint: "Kode referensi demo, bukan kode pembayaran resmi.",
        showQr: true,
      },
      "Virtual Account": {
        title: "Virtual Account Demo",
        text: "Nomor berikut hanya nomor contoh untuk simulasi. Jangan transfer uang ke nomor ini.",
        credential: `8808 0000 ${paymentReference.slice(0, 4)} ${paymentReference.slice(4, 8)}`,
        hint: "Nomor VA fiktif. Tidak terkait bank mana pun.",
        showQr: false,
      },
      "E-Wallet": {
        title: "E-Wallet Demo",
        text: "Dalam sistem sungguhan, pelanggan akan diarahkan ke aplikasi dompet digital. Untuk demo ini, lanjutkan dengan tombol simulasi pembayaran.",
        credential: `LVL-WALLET-${paymentReference}`,
        hint: "Referensi e-wallet simulasi, bukan transaksi sungguhan.",
        showQr: false,
      },
    }[method];

    elements.paymentInstructionTitle.textContent = details.title;
    elements.paymentInstructionText.textContent = details.text;
    elements.paymentCredential.textContent = details.credential;
    elements.paymentHint.textContent = details.hint;
    elements.demoQrWrap.hidden = !details.showQr;
  }

  function startPayment() {
    if (!currentOrder || !elements.paymentPanel) return;
    elements.paymentOrderCode.textContent = currentOrder.code;
    elements.paymentAmount.textContent = money.format(currentOrder.amount);
    elements.paymentSuccessNotice.hidden = true;
    elements.paymentActions.hidden = false;
    elements.payDemoButton.disabled = false;
    elements.payDemoButton.innerHTML = 'Saya Sudah Membayar <span>✓</span>';
    elements.paymentPanel.hidden = false;
    updatePaymentMethod(currentPaymentMethod);
    elements.paymentPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function sendBrowserNotification(title, body) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    try {
      new Notification(title, { body, tag: currentOrder?.code || "levelup-payment" });
    } catch (error) {
      // Notifikasi dalam halaman dan toast tetap tampil sebagai fallback.
    }
  }

  async function enableBrowserNotifications() {
    if (!("Notification" in window)) {
      showToast("Browser ini belum mendukung notifikasi desktop.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        showToast("Notifikasi browser berhasil diaktifkan.");
        sendBrowserNotification("LEVELUP", "Notifikasi pembayaran siap digunakan.");
      } else {
        showToast("Izin notifikasi belum diberikan. Notifikasi tetap tampil di website.");
      }
    } catch (error) {
      showToast("Tidak dapat mengaktifkan notifikasi browser. Gunakan notifikasi di halaman.");
    }
  }

  function showPaymentSuccessPopup() {
    if (!elements.paymentSuccessPopup || !currentOrder) return;
    elements.paymentPopupCode.textContent = currentOrder.code;
    elements.paymentPopupAmount.textContent = money.format(currentOrder.amount);
    elements.paymentPopupMessage.textContent = `Pembayaran untuk pesanan ${currentOrder.code} berhasil dikonfirmasi melalui ${currentPaymentMethod}.`;
    elements.paymentSuccessPopup.classList.add("show");
    elements.paymentSuccessPopup.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    window.setTimeout(() => elements.paymentPopupDone?.focus(), 120);
  }

  function closePaymentSuccessPopup() {
    if (!elements.paymentSuccessPopup?.classList.contains("show")) return;
    elements.paymentSuccessPopup.classList.remove("show");
    elements.paymentSuccessPopup.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
    }
  }

  function simulatePaymentSuccess() {
    if (!currentOrder || currentOrder.paid) return;
    currentOrder.paid = true;
    currentOrder.paymentMethod = currentPaymentMethod;
    currentOrder.paymentReference = paymentReference;
    currentOrder.paidAt = new Date();

    elements.orderStatus.textContent = "LUNAS · DEMO";
    elements.orderStatus.classList.remove("status-pending");
    elements.orderStatus.classList.add("status-paid");
    elements.paymentSuccessText.textContent = `Pesanan ${currentOrder.code} sebesar ${money.format(currentOrder.amount)} telah ditandai lunas melalui ${currentPaymentMethod} (simulasi lokal).`;
    elements.paymentSuccessNotice.hidden = false;
    elements.payDemoButton.disabled = true;
    elements.payDemoButton.textContent = "Pembayaran Sudah Disimulasikan ✓";
    elements.continuePayment.disabled = true;
    elements.continuePayment.textContent = "Pembayaran Selesai ✓";
    $$("[data-payment-method]").forEach((button) => { button.disabled = true; });

    showToast("Pembayaran berhasil! Pesanan LEVELUP berstatus LUNAS (DEMO).");
    sendBrowserNotification(
      "LEVELUP | Pembayaran Berhasil",
      `Pesanan ${currentOrder.code} telah lunas (simulasi). Total ${money.format(currentOrder.amount)}.`
    );

    // Tutup form pembayaran terlebih dahulu, lalu tampilkan konfirmasi yang lebih ramah.
    closeModal();
    window.setTimeout(showPaymentSuccessPopup, 260);
  }

  function configureWhatsApp(orderText) {
    const validNumber = /^\d{9,15}$/.test(WHATSAPP_NUMBER);
    if (validNumber) {
      elements.whatsappOrder.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(orderText)}`;
      elements.whatsappOrder.hidden = false;
      elements.contactHint.textContent = "Periksa kembali isi pesanan sebelum mengirimkannya melalui WhatsApp.";
    } else {
      elements.whatsappOrder.hidden = true;
      elements.whatsappOrder.removeAttribute("href");
      elements.contactHint.textContent = "Nomor WhatsApp bisnis belum diatur. Kamu tetap bisa menyalin ringkasan pesanan ini.";
    }
  }

  async function copyOrderSummary() {
    if (!latestOrderText) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(latestOrderText);
      } else {
        const temporaryInput = document.createElement("textarea");
        temporaryInput.value = latestOrderText;
        temporaryInput.setAttribute("readonly", "");
        temporaryInput.style.position = "fixed";
        temporaryInput.style.opacity = "0";
        document.body.appendChild(temporaryInput);
        temporaryInput.select();
        const copied = document.execCommand("copy");
        temporaryInput.remove();
        if (!copied) throw new Error("Clipboard tidak tersedia");
      }
      showToast("Ringkasan pesanan berhasil disalin.");
    } catch (error) {
      showToast("Gagal menyalin otomatis. Silakan salin teks pesanan secara manual.");
    }
  }

  function handleOrderSubmit(event) {
    event.preventDefault();
    const formData = new FormData(elements.orderForm);
    if (!validateOrder(formData)) return;

    currentOrder = createOrderSummary(formData);
    latestOrderText = currentOrder.text;
    currentPaymentMethod = "QRIS";
    paymentReference = "";
    elements.orderSummary.textContent = latestOrderText;
    elements.orderStatus.textContent = "MENUNGGU PEMBAYARAN";
    elements.orderStatus.classList.remove("status-paid");
    elements.orderStatus.classList.add("status-pending");
    elements.paymentPanel.hidden = true;
    elements.paymentSuccessNotice.hidden = true;
    elements.paymentActions.hidden = false;
    elements.continuePayment.disabled = false;
    elements.continuePayment.innerHTML = 'Lanjut ke Pembayaran <span>→</span>';
    $$('[data-payment-method]').forEach((button) => { button.disabled = false; });
    elements.orderResult.hidden = false;
    configureWhatsApp(latestOrderText);
    elements.orderResult.scrollIntoView({ behavior: "smooth", block: "nearest" });
    showToast("Pesanan dibuat. Lanjutkan ke pembayaran simulasi.");
  }

  // Navigasi mobile.
  elements.menuToggle?.addEventListener("click", () => {
    const isOpen = elements.navLinks.classList.toggle("open");
    elements.menuToggle.setAttribute("aria-expanded", String(isOpen));
    elements.menuToggle.setAttribute("aria-label", isOpen ? "Tutup menu" : "Buka menu");
  });
  $$("#navLinks a").forEach((link) => link.addEventListener("click", closeMobileMenu));
  document.addEventListener("click", (event) => {
    if (!elements.navLinks?.classList.contains("open")) return;
    const clickedInside = elements.navLinks.contains(event.target) || elements.menuToggle.contains(event.target);
    if (!clickedInside) closeMobileMenu();
  });

  // Tombol pemesanan dari kartu layanan dan bagian CTA.
  $$(".order-trigger").forEach((button) => {
    button.addEventListener("click", () => openModal(button.dataset.service || ""));
  });
  $("#mainOrderButton")?.addEventListener("click", () => openModal());
  elements.modalClose?.addEventListener("click", closeModal);
  elements.modal?.addEventListener("click", (event) => {
    if (event.target === elements.modal) closeModal();
  });

  // Estimasi harga berubah langsung ketika layanan/durasi diubah.
  elements.serviceSelect?.addEventListener("change", updateQuote);
  elements.durationHours?.addEventListener("change", updateQuote);
  elements.orderForm?.addEventListener("input", (event) => {
    if (event.target.matches("input, textarea, select")) event.target.removeAttribute("aria-invalid");
  });
  elements.orderForm?.addEventListener("submit", handleOrderSubmit);
  elements.copyOrder?.addEventListener("click", copyOrderSummary);
  elements.continuePayment?.addEventListener("click", startPayment);
  $$('[data-payment-method]').forEach((button) => {
    button.addEventListener("click", () => updatePaymentMethod(button.dataset.paymentMethod));
  });
  elements.payDemoButton?.addEventListener("click", simulatePaymentSuccess);
  elements.paymentPopupClose?.addEventListener("click", closePaymentSuccessPopup);
  elements.paymentPopupDone?.addEventListener("click", closePaymentSuccessPopup);
  elements.paymentSuccessPopup?.addEventListener("click", (event) => {
    if (event.target === elements.paymentSuccessPopup) closePaymentSuccessPopup();
  });
  elements.enableNotifications?.addEventListener("click", enableBrowserNotifications);

  // FAQ accordion: satu pertanyaan terbuka pada satu waktu.
  const faqItems = $$(".faq-list details");
  faqItems.forEach((item) => {
    item.addEventListener("toggle", () => {
      if (!item.open) return;
      faqItems.forEach((other) => {
        if (other !== item) other.open = false;
      });
    });
  });

  // Modal keyboard support: Escape, focus trap, dan pemulihan fokus.
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeMobileMenu();
      if (elements.paymentSuccessPopup?.classList.contains("show")) closePaymentSuccessPopup();
      else closeModal();
    }
    if (event.key === "Tab" && elements.modal?.classList.contains("show")) {
      const focusable = getFocusableElements();
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  // Scroll progress, efek header, dan navigasi aktif.
  function updateScrollUI() {
    const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollableHeight > 0 ? (window.scrollY / scrollableHeight) * 100 : 0;
    if (elements.scrollProgress) elements.scrollProgress.style.width = `${Math.min(100, Math.max(0, progress))}%`;
    elements.header?.classList.toggle("is-scrolled", window.scrollY > 12);
    scrollTicking = false;
  }
  window.addEventListener("scroll", () => {
    if (!scrollTicking) {
      window.requestAnimationFrame(updateScrollUI);
      scrollTicking = true;
    }
  }, { passive: true });
  window.addEventListener("resize", updateScrollUI);
  updateScrollUI();

  // Tandai bagian navigasi yang sedang terlihat.
  if ("IntersectionObserver" in window) {
    const navTargets = $$("#layanan, #tentang, #cara-kerja, #faq, #pesan");
    const navObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        $$("#navLinks a").forEach((link) => {
          const matches = link.getAttribute("href") === `#${entry.target.id}`;
          if (matches) link.classList.add("active");
          else if (link.getAttribute("href")?.startsWith("#")) link.classList.remove("active");
        });
      });
    }, { rootMargin: "-25% 0px -60% 0px", threshold: 0 });
    navTargets.forEach((target) => navObserver.observe(target));
  }

  // Animasi elemen saat masuk viewport. Konten tetap terlihat jika API tidak tersedia.
  const revealTargets = $$(".service-card, .step-card, .why-item, .about-copy, .contact-card, .faq-list details");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.documentElement.classList.add("js-enabled");
    revealTargets.forEach((target) => target.classList.add("reveal-on-scroll"));
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12 });
    revealTargets.forEach((target) => revealObserver.observe(target));
  } else {
    revealTargets.forEach((target) => target.classList.add("is-visible"));
  }

  updateQuote();
})();
