(() => {
  "use strict";

  const WHATSAPP_NUMBER = "6281351568950";
  const WHATSAPP_DEFAULT_MESSAGE = "Halo admin LEVELUP, saya ingin bertanya mengenai layanan gaming.";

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
    submitButton: $("#submitOrderButton"),
    customerName: $("#customerName"),
    gameName: $("#gameName"),
    playerId: $("#playerId"),
    serviceSelect: $("#serviceType"),
    preferredWorker: $("#preferredWorker"),
    myOrdersButton: $("#myOrdersButton"),
    myOrdersModal: $("#myOrdersModal"),
    myOrdersClose: $("#myOrdersClose"),
    myOrdersRefresh: $("#myOrdersRefresh"),
    myOrdersLoading: $("#myOrdersLoading"),
    myOrdersList: $("#myOrdersList"),
    myOrdersEmpty: $("#myOrdersEmpty"),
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
    whatsappFloating: $("#whatsappFloating"),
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
  let myOrdersLastFocus = null;
  let scrollTicking = false;
  const CUSTOMER_KEY = getOrCreateCustomerKey();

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

  // Siapkan tombol WhatsApp mengambang pada halaman pelanggan.
  configureFloatingWhatsApp();
  elements.whatsappFloating?.addEventListener("click", (event) => {
    if (!isWhatsAppNumberConfigured()) {
      event.preventDefault();
      showToast("Atur nomor WhatsApp bisnis di frontend/script.js terlebih dahulu.");
    }
  });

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
    loadAvailableWorkers();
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

  function createOrderSummary(formData, savedOrder) {
    const name = String(formData.get("customerName") || "").trim();
    const game = String(formData.get("gameName") || "").trim();
    const playerId = String(formData.get("playerId") || "").trim();
    const service = String(formData.get("serviceType") || "");
    const duration = Number(formData.get("durationHours") || 1);
    const schedule = String(formData.get("preferredDate") || "");
    const note = String(formData.get("orderNote") || "").trim();
    const config = SERVICE_CONFIG[service];
    const isHourly = config.billing === "hour";
    const estimate = Number(savedOrder.amount);
    const orderCode = savedOrder.order_code;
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
      `Pekerja pilihan: ${savedOrder.preferred_worker_name || "Admin memilihkan pekerja"}`,
      ...(isHourly ? [`Durasi: ${duration} jam`] : []),
      `Tanggal pilihan: ${formatDate(schedule)}`,
      `Estimasi biaya: ${priceText}`,
      `Target/catatan: ${note || "Belum ada catatan"}`,
      "",
      "Mohon konfirmasi ketersediaan, aturan game, jadwal, dan harga akhir sebelum layanan dimulai.",
      "Keamanan: Saya tidak memberikan password, OTP, atau informasi pemulihan akun.",
    ].join("\n");

    return {
      id: savedOrder.id,
      code: orderCode,
      amount: estimate,
      service,
      game,
      customer: name,
      preferredWorkerId: savedOrder.preferred_worker_id || null,
      preferredWorkerName: savedOrder.preferred_worker_name || "",
      assignedWorkerName: "",
      text,
      paid: false,
    };
  }

  function getOrCreateCustomerKey() {
    const storageKey = "levelup.customer.key.v1";
    try {
      let key = window.localStorage.getItem(storageKey);
      if (key && /^[A-Za-z0-9_-]{32,80}$/.test(key)) return key;
      const bytes = new Uint8Array(24);
      if (window.crypto?.getRandomValues) window.crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
      key = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      window.localStorage.setItem(storageKey, key);
      return key;
    } catch (_) {
      // Fallback untuk mode browser yang memblokir localStorage.
      const bytes = new Uint8Array(24);
      if (window.crypto?.getRandomValues) window.crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
      return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    }
  }

  async function loadAvailableWorkers() {
    const select = elements.preferredWorker;
    if (!select) return;
    const previousValue = select.value;
    select.disabled = true;
    select.replaceChildren(new Option("Admin memilihkan pekerja", ""));
    try {
      const service = elements.serviceSelect?.value || "";
      const response = await fetch(`/api/workers/available?serviceType=${encodeURIComponent(service)}`, {
        credentials: "same-origin", cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Daftar pekerja tidak dapat dimuat.");
      result.workers.forEach((worker) => {
        const suffix = `${worker.available_slots} slot tersedia`;
        const option = new Option(`${worker.name} · ${suffix}`, String(worker.id));
        select.add(option);
      });
      if (previousValue && [...select.options].some((option) => option.value === previousValue)) {
        select.value = previousValue;
      }
      if (!result.workers.length) {
        select.options[0].textContent = "Belum ada pekerja tersedia — admin memilihkan";
      }
    } catch (error) {
      select.options[0].textContent = "Admin memilihkan pekerja";
      console.warn("LEVELUP: gagal memuat pekerja tersedia", error);
    } finally {
      select.disabled = false;
    }
  }

  function formatOrderDate(value) {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
  }

  function makeOrderDetail(label, value, extraClass = "") {
    const wrapper = document.createElement("div");
    wrapper.className = `my-order-detail ${extraClass}`.trim();
    const title = document.createElement("small");
    title.textContent = label;
    const content = document.createElement("strong");
    content.textContent = value || "—";
    wrapper.append(title, content);
    return wrapper;
  }

  function renderMyOrders(orders) {
    const list = elements.myOrdersList;
    if (!list) return;
    list.replaceChildren();
    elements.myOrdersEmpty.hidden = orders.length > 0;
    orders.forEach((order) => {
      const card = document.createElement("article");
      card.className = "my-order-card";
      const top = document.createElement("div");
      top.className = "my-order-card-top";
      const identity = document.createElement("div");
      const code = document.createElement("strong");
      code.className = "my-order-code";
      code.textContent = order.order_code;
      const date = document.createElement("small");
      date.className = "my-order-date";
      date.textContent = formatOrderDate(order.created_at);
      identity.append(code, date);
      const badges = document.createElement("div");
      badges.className = "my-order-badges";
      const paymentBadge = document.createElement("span");
      paymentBadge.className = `my-order-badge${order.payment_status === "paid_demo" ? " paid" : ""}`;
      paymentBadge.textContent = order.payment_status === "paid_demo" ? "LUNAS · DEMO" : "BELUM DIBAYAR";
      const statusBadge = document.createElement("span");
      statusBadge.className = "my-order-badge";
      statusBadge.textContent = order.status_label || order.order_status;
      badges.append(paymentBadge, statusBadge);
      top.append(identity, badges);

      const details = document.createElement("div");
      details.className = "my-order-details";
      details.append(
        makeOrderDetail("Game", order.game_name),
        makeOrderDetail("Layanan", `${order.service_type}${order.service_type !== "Progress Support" ? ` · ${order.duration_hours} jam` : ""}`),
        makeOrderDetail("Metode pembayaran", order.payment_method || "Belum dipilih"),
        makeOrderDetail("Total", money.format(Number(order.amount) || 0), "total"),
      );
      const workerInfo = document.createElement("div");
      workerInfo.className = "my-order-worker";
      if (order.assigned_worker_name) {
        workerInfo.textContent = `✓ Pekerja ditugaskan: ${order.assigned_worker_name}`;
      } else if (order.preferred_worker_name && order.payment_status === "paid_demo") {
        workerInfo.textContent = `Pilihan pekerja: ${order.preferred_worker_name}. Penugasan menunggu konfirmasi admin karena kapasitas bisa berubah.`;
      } else if (order.preferred_worker_name) {
        workerInfo.textContent = `Pilihan pekerja: ${order.preferred_worker_name}. Akan dikonfirmasi setelah pembayaran.`;
      } else {
        workerInfo.textContent = "Pekerja akan dipilih oleh admin setelah pembayaran dikonfirmasi.";
      }
      card.append(top, details, workerInfo);
      list.append(card);
    });
  }

  async function refreshMyOrders() {
    if (!elements.myOrdersLoading || !elements.myOrdersList) return;
    elements.myOrdersLoading.hidden = false;
    elements.myOrdersLoading.textContent = "Memuat riwayat pesanan...";
    elements.myOrdersList.replaceChildren();
    elements.myOrdersEmpty.hidden = true;
    try {
      const response = await fetch("/api/my-orders", {
        headers: { "X-Customer-Key": CUSTOMER_KEY },
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Riwayat pesanan belum dapat dimuat.");
      renderMyOrders(result.orders || []);
      elements.myOrdersLoading.hidden = true;
    } catch (error) {
      elements.myOrdersLoading.textContent = error.message || "Terjadi kesalahan saat memuat riwayat.";
      elements.myOrdersEmpty.hidden = true;
    }
  }

  function openMyOrders() {
    if (!elements.myOrdersModal) return;
    myOrdersLastFocus = document.activeElement;
    closeMobileMenu();
    elements.myOrdersModal.classList.add("show");
    elements.myOrdersModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    refreshMyOrders();
    window.setTimeout(() => elements.myOrdersClose?.focus(), 80);
  }

  function closeMyOrders() {
    if (!elements.myOrdersModal?.classList.contains("show")) return;
    elements.myOrdersModal.classList.remove("show");
    elements.myOrdersModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (myOrdersLastFocus && typeof myOrdersLastFocus.focus === "function") myOrdersLastFocus.focus();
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
    let workerText = " Admin akan menugaskan pekerja setelah pembayaran dikonfirmasi.";
    if (currentOrder.assignedWorkerName) {
      workerText = ` Pekerja ${currentOrder.assignedWorkerName} juga sudah ditugaskan.`;
    } else if (currentOrder.selectedWorkerUnavailable && currentOrder.preferredWorkerName) {
      workerText = ` Pekerja pilihan ${currentOrder.preferredWorkerName} sudah tidak memiliki kapasitas. Admin akan membantu memilih pekerja lain.`;
    } else if (currentOrder.preferredWorkerName) {
      workerText = ` Pilihan pekerja ${currentOrder.preferredWorkerName} menunggu konfirmasi admin.`;
    }
    elements.paymentPopupMessage.textContent = `Pembayaran untuk pesanan ${currentOrder.code} berhasil dikonfirmasi melalui ${currentPaymentMethod}.${workerText}`;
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

  async function simulatePaymentSuccess() {
    if (!currentOrder || currentOrder.paid || elements.payDemoButton.disabled) return;
    elements.payDemoButton.disabled = true;
    elements.payDemoButton.textContent = "Memproses simulasi...";

    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(currentOrder.code)}/simulate-payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ paymentMethod: currentPaymentMethod, customerKey: CUSTOMER_KEY }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        throw new Error(result.error || "Pembayaran simulasi belum dapat dicatat.");
      }

      currentOrder.paid = true;
      currentOrder.paymentMethod = result.payment_method || currentPaymentMethod;
      currentOrder.paymentReference = result.payment_reference || paymentReference;
      currentOrder.paidAt = result.paid_at || new Date().toISOString();
      currentOrder.assignedWorkerName = result.assigned_worker_name || "";
      currentOrder.selectedWorkerUnavailable = Boolean(result.selected_worker_unavailable);

      elements.orderStatus.textContent = "LUNAS · DEMO";
      elements.orderStatus.classList.remove("status-pending");
      elements.orderStatus.classList.add("status-paid");
      const workerStatusText = currentOrder.assignedWorkerName
        ? ` Pekerja ${currentOrder.assignedWorkerName} telah ditugaskan.`
        : currentOrder.selectedWorkerUnavailable && currentOrder.preferredWorkerName
          ? ` Pekerja pilihan ${currentOrder.preferredWorkerName} sudah penuh; admin akan memilih pekerja lain.`
          : currentOrder.preferredWorkerName
            ? ` Pilihan pekerja ${currentOrder.preferredWorkerName} menunggu konfirmasi admin.`
            : " Admin akan memilih pekerja untuk pesananmu.";
      elements.paymentSuccessText.textContent = `Pesanan ${currentOrder.code} sebesar ${money.format(currentOrder.amount)} telah dicatat lunas melalui ${currentPaymentMethod} (simulasi lokal).${workerStatusText}`;
      elements.paymentSuccessNotice.hidden = false;
      elements.payDemoButton.textContent = "Pembayaran Sudah Disimulasikan ✓";
      elements.continuePayment.disabled = true;
      elements.continuePayment.textContent = "Pembayaran Selesai ✓";
      $$('[data-payment-method]').forEach((button) => { button.disabled = true; });

      showToast(currentOrder.assignedWorkerName
        ? `Pembayaran sukses. ${currentOrder.assignedWorkerName} ditugaskan untuk pesananmu.`
        : currentOrder.selectedWorkerUnavailable
          ? "Pembayaran sukses. Pekerja pilihan sudah penuh; admin akan memilih pekerja lain."
          : "Pembayaran sukses. Admin akan mengatur pekerja untuk pesananmu.");
      sendBrowserNotification(
        "LEVELUP | Pembayaran Berhasil",
        `Pesanan ${currentOrder.code} telah lunas (simulasi). ${currentOrder.assignedWorkerName ? `Pekerja: ${currentOrder.assignedWorkerName}.` : "Menunggu penugasan admin."}`
      );

      // Tutup form pembayaran dahulu, lalu tampilkan popup konfirmasi yang ramah.
      closeModal();
      window.setTimeout(showPaymentSuccessPopup, 260);
    } catch (error) {
      elements.payDemoButton.disabled = false;
      elements.payDemoButton.innerHTML = 'Saya Sudah Membayar <span>✓</span>';
      showToast(error.message || "Tidak dapat menghubungi server LEVELUP.");
    }
  }

  function isWhatsAppNumberConfigured() {
    return /^\d{9,15}$/.test(WHATSAPP_NUMBER);
  }

  function buildWhatsAppUrl(message) {
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  }

  function configureFloatingWhatsApp() {
    if (!elements.whatsappFloating) return;
    if (isWhatsAppNumberConfigured()) {
      elements.whatsappFloating.href = buildWhatsAppUrl(WHATSAPP_DEFAULT_MESSAGE);
      elements.whatsappFloating.removeAttribute("aria-disabled");
      elements.whatsappFloating.title = "Chat admin LEVELUP melalui WhatsApp";
    } else {
      elements.whatsappFloating.href = "#";
      elements.whatsappFloating.setAttribute("aria-disabled", "true");
      elements.whatsappFloating.title = "Nomor WhatsApp bisnis belum diatur";
    }
  }

  function configureWhatsApp(orderText) {
    if (isWhatsAppNumberConfigured()) {
      elements.whatsappOrder.href = buildWhatsAppUrl(orderText);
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

  async function handleOrderSubmit(event) {
    event.preventDefault();
    const formData = new FormData(elements.orderForm);
    if (!validateOrder(formData)) return;

    const payload = {
      customerName: String(formData.get("customerName") || "").trim(),
      customerKey: CUSTOMER_KEY,
      gameName: String(formData.get("gameName") || "").trim(),
      playerId: String(formData.get("playerId") || "").trim(),
      serviceType: String(formData.get("serviceType") || ""),
      durationHours: Number(formData.get("durationHours") || 1),
      preferredDate: String(formData.get("preferredDate") || ""),
      orderNote: String(formData.get("orderNote") || "").trim(),
      complianceConfirm: Boolean(elements.complianceConfirm?.checked),
      preferredWorkerId: String(formData.get("preferredWorker") || "") || null,
    };

    if (elements.submitButton) {
      elements.submitButton.disabled = true;
      elements.submitButton.textContent = "Menyimpan pesanan...";
    }
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        throw new Error(result.error || "Pesanan belum dapat disimpan.");
      }

      currentOrder = createOrderSummary(formData, result.order);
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
      showToast(`Pesanan ${currentOrder.code} tersimpan. Lanjutkan ke pembayaran demo.`);
    } catch (error) {
      showToast(error.message || "Server belum aktif. Jalankan python app.py terlebih dahulu.");
    } finally {
      if (elements.submitButton) {
        elements.submitButton.disabled = false;
        elements.submitButton.innerHTML = 'Buat Ringkasan Pesanan <span>↗</span>';
      }
    }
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
  elements.serviceSelect?.addEventListener("change", () => {
    updateQuote();
    loadAvailableWorkers();
  });
  elements.durationHours?.addEventListener("change", updateQuote);
  elements.preferredWorker?.addEventListener("focus", loadAvailableWorkers);
  elements.myOrdersButton?.addEventListener("click", openMyOrders);
  elements.myOrdersClose?.addEventListener("click", closeMyOrders);
  elements.myOrdersRefresh?.addEventListener("click", refreshMyOrders);
  elements.myOrdersModal?.addEventListener("click", (event) => {
    if (event.target === elements.myOrdersModal) closeMyOrders();
  });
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
      else if (elements.myOrdersModal?.classList.contains("show")) closeMyOrders();
      else closeModal();
    }
    if (event.key === "Tab" && elements.myOrdersModal?.classList.contains("show")) {
      const focusable = $$("button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])", elements.myOrdersModal)
        .filter((item) => !item.hidden);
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


  // Auren-inspired cinematic hero: map scroll progress to the background video.
  (() => {
    const stage = document.getElementById("aurenHero");
    const video = document.getElementById("aurenVideo");
    if (!stage || !video || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let duration = 0, framePending = false, lastTarget = -1;
    const setDuration = () => { if (Number.isFinite(video.duration) && video.duration > 0) duration = video.duration; };
    video.addEventListener("loadedmetadata", setDuration, { once: true });
    if (video.readyState >= 1) setDuration();
    const update = () => {
      framePending = false;
      if (!duration) return;
      const rect = stage.getBoundingClientRect();
      const travel = Math.max(1, stage.offsetHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, -rect.top / travel));
      const target = progress * duration;
      if (Math.abs(target - lastTarget) > 0.06 && !video.seeking) {
        lastTarget = target;
        try { video.currentTime = target; } catch (error) { /* metadata may still be settling */ }
      }
      stage.style.setProperty("--hero-progress", progress.toFixed(4));
    };
    const requestUpdate = () => {
      if (framePending) return;
      framePending = true;
      window.requestAnimationFrame(update);
    };
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    video.addEventListener("loadedmetadata", requestUpdate);
    requestUpdate();
  })();
