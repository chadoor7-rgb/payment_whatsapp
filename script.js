/* ==================================================
   CHADOOOR J.A.T
   نسخه کامل و یکپارچه (بازبینی‌شده)
   منوی موبایل، سبد خرید با تعداد و ارسال به واتساپ،
   واتساپ، محصولات، جست‌وجو، فیلتر، تصاویر
================================================== */

(function () {
  "use strict";

  const CART_KEY = "chadoor_cart";
  const WA_NUMBER = "989118031241";
  const FALLBACK_IMAGE = "images/hero-main.webp";

  /* ---------- ابزارهای عمومی ---------- */

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  function normalizeText(value) {
    return String(value ?? "")
      .toLowerCase()
      .replace(/ي/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/ۀ/g, "ه")
      .replace(/ة/g, "ه")
      .replace(/[\u064B-\u065F\u0670]/g, "")
      .replace(/[\u200c\u200e\u200f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function formatPrice(price) {
    const value = Math.max(0, Number(price) || 0);

    if (value <= 0) {
      return "استعلام قیمت";
    }

    return value.toLocaleString("fa-IR") + " تومان";
  }

  function waLink(text) {
    return (
      "https://wa.me/" + WA_NUMBER +
      "?text=" + encodeURIComponent(text)
    );
  }

  function isValidProductId(value) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0;
  }

  function safeImagePath(value) {
    const path = String(value || "").trim();

    if (
      !path ||
      /^(?:javascript:|data:|https?:\/\/|\/\/)/i.test(path)
    ) {
      return FALLBACK_IMAGE;
    }

    return path;
  }

  function setImageFallback(img) {
    if (!img || img.dataset.fallbackInitialized === "true") {
      return;
    }

    img.dataset.fallbackInitialized = "true";

    img.addEventListener("error", function () {
      if (this.dataset.fallbackApplied === "true") {
        this.style.visibility = "hidden";
        return;
      }

      this.dataset.fallbackApplied = "true";
      this.src = FALLBACK_IMAGE;
    });
  }

  /* ---------- پیام شناور (به‌جای alert) ---------- */

  function toast(message) {
    let box = document.getElementById("chadoorToast");

    if (!box) {
      box = document.createElement("div");
      box.id = "chadoorToast";
      box.setAttribute("role", "status");
      box.setAttribute("aria-live", "polite");
      box.style.cssText =
        "position:fixed;bottom:90px;left:50%;transform:translateX(-50%);" +
        "background:#1a3c34;color:#fff;padding:12px 22px;border-radius:50px;" +
        "z-index:99999;font-weight:600;font-size:.95rem;opacity:0;" +
        "transition:opacity .25s;pointer-events:none;max-width:90vw;text-align:center";
      document.body.appendChild(box);
    }

    box.textContent = message;
    box.style.opacity = "1";

    clearTimeout(box._hideTimer);
    box._hideTimer = window.setTimeout(() => {
      box.style.opacity = "0";
    }, 2200);
  }

  /* ---------- دسته‌بندی محصولات ---------- */

  function getFilterCategory(category) {
    const value = normalizeText(category);

    const categoryMap = {
      /* برزنت */
      "چادر برزنتی": "tarpaulin",
      "برزنتی": "tarpaulin",
      "برزنت": "tarpaulin",
      "tarpaulin": "tarpaulin",

      /* چادر مسافرتی و کوهنوردی */
      "چادر مسافرتی": "travel",
      "مسافرتی": "travel",
      "چادر کوهنوردی": "travel",
      "کوهنوردی": "travel",
      "travel": "travel",

      /* محصولات کودک */
      "چادر کودک": "kids",
      "کودک": "kids",
      "kids": "kids",

      /* تجهیزات کمپینگ و پشه‌بند */
      "پشه بند": "accessories",
      "پشهبند": "accessories",
      "تجهیزات کمپینگ": "accessories",
      "لوازم کمپینگ": "accessories",
      "accessories": "accessories",

      /* خدمات و محصولات سفارشی */
      "خدمات": "services",
      "تعمیرات": "services",
      "روکش خودرو": "services",
      "services": "services"
    };

    return categoryMap[value] || "all";
  }

  /* ---------- سبد خرید ---------- */

  function getCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      const data = raw ? JSON.parse(raw) : [];

      if (!Array.isArray(data)) {
        return [];
      }

      return data
        .filter((item) =>
          item && isValidProductId(item.id)
        )
        .map((item) => ({
          id: Number(item.id),
          name: String(item.name || "محصول"),
          price: Math.max(0, Number(item.price) || 0),
          image: String(item.image || ""),
          qty: Math.max(1, Math.floor(Number(item.qty) || 1))
        }));

    } catch (error) {
      console.warn("خطا در خواندن سبد خرید:", error);
      return [];
    }
  }

  function updateCartCount() {
    const total = getCart().reduce(
      (sum, item) => sum + item.qty,
      0
    );

    document.querySelectorAll("#cartCount").forEach((node) => {
      node.textContent = total.toLocaleString("fa-IR");
    });
  }

  function saveCart(cart) {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
      updateCartCount();
      return true;

    } catch (error) {
      console.error("خطا در ذخیره سبد خرید:", error);
      toast("ذخیره سبد خرید امکان‌پذیر نیست؛ تنظیمات مرورگر را بررسی کنید.");
      return false;
    }
  }

  function addToCart(product) {
    if (!product || !isValidProductId(product.id)) {
      console.warn("شناسه محصول نامعتبر است.");
      return;
    }

    const id = Number(product.id);
    const cart = getCart();

    const existing = cart.find(
      (item) => Number(item.id) === id
    );

    if (existing) {
      existing.qty += 1;
      existing.name = String(product.name || existing.name);
      existing.image = String(product.image || existing.image);
      existing.price = Math.max(0, Number(product.price) || 0);

    } else {
      cart.push({
        id: id,
        name: String(product.name || "محصول"),
        price: Math.max(0, Number(product.price) || 0),
        image: String(product.image || ""),
        qty: 1
      });
    }

    if (saveCart(cart)) {
      toast(
        "«" + String(product.name || "محصول") +
        "» به سبد خرید اضافه شد."
      );

      renderCartPage();
    }
  }

  function changeCartQty(id, delta) {
    const cart = getCart();
    const item = cart.find((entry) => Number(entry.id) === Number(id));

    if (!item) {
      return;
    }

    item.qty = Math.max(1, item.qty + delta);

    if (saveCart(cart)) {
      renderCartPage();
    }
  }

  function removeFromCart(id) {
    const nextCart = getCart().filter(
      (item) => Number(item.id) !== Number(id)
    );

    if (saveCart(nextCart)) {
      renderCartPage();
    }
  }

  window.chadoorAddToCart = addToCart;
  window.chadoorGetCart = getCart;
  window.chadoorUpdateCartCount = updateCartCount;

  /* ---------- آیکون‌ها ---------- */

  function loadIcons() {
    if (
      window.lucide &&
      typeof window.lucide.createIcons === "function"
    ) {
      window.lucide.createIcons();
    }
  }

  /* ---------- منوی موبایل ---------- */

  function initMenu() {
    const menuButton = document.querySelector(".menu-toggle");
    const nav = document.querySelector(".main-nav");
    const header = document.querySelector(".site-header");

    if (!menuButton || !nav) {
      return;
    }

    if (menuButton.dataset.menuInitialized === "true") {
      return;
    }

    menuButton.dataset.menuInitialized = "true";

    if (!nav.id) {
      nav.id = "main-nav";
    }

    menuButton.setAttribute("aria-controls", nav.id);

    let overlay = document.getElementById("navOverlay");

    if (!overlay) {
      overlay = document.createElement("button");
      overlay.id = "navOverlay";
      overlay.className = "nav-overlay";
      overlay.type = "button";
      overlay.setAttribute("aria-label", "بستن منو");
      overlay.setAttribute("aria-hidden", "true");

      document.body.appendChild(overlay);
    }

    function openMenu() {
      nav.classList.add("open");

      menuButton.setAttribute("aria-expanded", "true");
      menuButton.setAttribute("aria-label", "بستن منو");

      document.body.style.overflow = "hidden";

      overlay.classList.add("show");
      overlay.setAttribute("aria-hidden", "false");

      if (header) {
        header.style.zIndex = "10060";
      }
    }

    function closeMenu() {
      nav.classList.remove("open");

      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "باز کردن منو");

      document.body.style.overflow = "";

      overlay.classList.remove("show");
      overlay.setAttribute("aria-hidden", "true");

      if (header) {
        header.style.zIndex = "";
      }
    }

    menuButton.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();

      nav.classList.contains("open")
        ? closeMenu()
        : openMenu();
    });

    overlay.addEventListener("click", closeMenu);

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) {
        closeMenu();
      }
    });

    document.addEventListener("keydown", function (event) {
      if (
        event.key === "Escape" &&
        nav.classList.contains("open")
      ) {
        closeMenu();
      }
    });
  }

  /* ---------- فرم تماس با واتساپ ---------- */

  /*
    این هندلر هم فرم‌های عمومی (.contact-form) را می‌گیرد و هم
    فرم صفحه تماس (#contactForm). نام فیلدهای قدیم و جدید
    هر دو پشتیبانی می‌شوند:
      موضوع:  #subject  یا  #service
      توضیح:  #message  یا  #request
    اگر صفحه‌ای هندلر مخصوص خودش دارد (مثل contact.html جدید)،
    آن هندلر را حذف کنید تا پیام دوبار باز نشود.
  */

  function initContactForms() {
    document
      .querySelectorAll(".contact-form, #contactForm")
      .forEach((form) => {
        if (form.dataset.waFormInitialized === "true") {
          return;
        }

        form.dataset.waFormInitialized = "true";

        form.addEventListener("submit", (event) => {
          event.preventDefault();

          const name =
            form.querySelector("#name")?.value.trim() || "کاربر";

          const phone =
            form.querySelector("#phone")?.value.trim() || "ثبت نشده";

          const subject =
            form.querySelector("#subject")?.value ||
            form.querySelector("#service")?.value ||
            "سفارش عمومی";

          const details =
            form.querySelector("#message")?.value.trim() ||
            form.querySelector("#request")?.value.trim() ||
            "بدون توضیح";

          const message =
            "سلام چادردوزی جزیره\n\n" +
            "نام: " + name +
            "\nشماره تماس: " + phone +
            "\nموضوع: " + subject +
            "\nتوضیحات:\n" + details;

          window.open(waLink(message), "_blank", "noopener,noreferrer");

          const status =
            form.querySelector(".form-message") ||
            document.getElementById("formSuccess");

          if (status) {
            if (status.classList.contains("form-success")) {
              status.classList.add("show");
            } else {
              status.textContent =
                "برای ارسال پیام، آن را در واتساپ تأیید کنید.";
              status.classList.add("success");
            }
          }
        });
      });
  }

  /* ---------- دکمه شناور واتساپ (SVG مستقل، بدون نیاز به lucide) ---------- */

  function initFloatingWhatsApp() {
    if (document.querySelector(".floating-whatsapp")) {
      return;
    }

    const btn = document.createElement("a");

    btn.className = "floating-whatsapp";

    btn.href = waLink("سلام، درباره سفارش چادر مشاوره می‌خواهم.");

    btn.target = "_blank";
    btn.rel = "noopener noreferrer";

    btn.setAttribute("aria-label", "مشاوره واتساپ");
    btn.title = "گفتگو در واتساپ";

    btn.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" ' +
      'viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
      '<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/>' +
      "</svg>" +
      "<span>مشاوره واتساپ</span>";

    document.body.appendChild(btn);
  }

  /* ---------- فیلتر و جست‌وجوی فروشگاه ---------- */

  function initShopFilters() {
    const grid = document.querySelector("#productGrid");
    const search = document.querySelector("#shopSearch");
    const resultCount = document.querySelector("#shopResultCount");

    if (!grid) {
      return;
    }

    const buttons = document.querySelectorAll(".filter-btn");

    if (!grid.dataset.filterInitialized) {
      grid.dataset.filterInitialized = "true";
      grid.dataset.activeFilter = "all";
    }

    function applyFilters() {
      const activeFilter = grid.dataset.activeFilter || "all";
      const query = normalizeText(search?.value || "");

      const cards = grid.querySelectorAll(".product-card");

      let visible = 0;

      cards.forEach((card) => {
        const category = card.dataset.category || "all";

        const text = normalizeText(
          card.dataset.search ||
          card.textContent ||
          ""
        );

        const categoryMatch =
          activeFilter === "all" ||
          category === activeFilter;

        const searchMatch =
          !query || text.includes(query);

        const show = categoryMatch && searchMatch;

        card.hidden = !show;

        if (show) {
          visible++;
        }
      });

      if (resultCount) {
        resultCount.textContent =
          visible.toLocaleString("fa-IR") +
          " محصول از " +
          cards.length.toLocaleString("fa-IR") +
          " محصول";
      }
    }

    buttons.forEach((button) => {
      if (button.dataset.filterInitialized === "true") {
        return;
      }

      button.dataset.filterInitialized = "true";

      button.addEventListener("click", () => {
        const filter = button.dataset.filter || "all";

        grid.dataset.activeFilter = filter;

        buttons.forEach((item) => {
          const active = item === button;

          item.classList.toggle("active", active);
          item.setAttribute("aria-pressed", String(active));
        });

        applyFilters();
      });
    });

    if (
      search &&
      search.dataset.searchInitialized !== "true"
    ) {
      search.dataset.searchInitialized = "true";

      search.addEventListener("input", applyFilters);
    }

    buttons.forEach((button) => {
      const active =
        (button.dataset.filter || "all") ===
        (grid.dataset.activeFilter || "all");

      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    applyFilters();
  }

  /* ---------- ساخت کارت محصول ---------- */

  function createProductCard(product) {
    const numericId = Number(product.id);
    const id = encodeURIComponent(String(numericId));

    const name = String(product.name || "محصول J.A.T");
    const description = String(product.description || "");
    const price = Math.max(0, Number(product.price) || 0);
    const image = safeImagePath(product.image);
    const category = getFilterCategory(product.category);

    const whatsappUrl = waLink(
      "درود، درباره محصول «" + name +
      "» با شناسه " + numericId +
      " اطلاعات می‌خواستم."
    );

    const article = document.createElement("article");

    article.className = "shop-card product-card";
    article.dataset.category = category;
    article.dataset.id = String(numericId);

    article.dataset.search = normalizeText(
      name + " " +
      description + " " +
      String(product.category || "")
    );

    article.innerHTML = `
      <a
       href="product-${id}.html"
        class="product-image-link"
        aria-label="مشاهده ${esc(name)}"
      >
        <img
          src="${esc(image)}"
          alt="${esc(name)}"
          loading="lazy"
          decoding="async"
          width="400"
          height="300"
        >
      </a>

      <div class="product-body">

        <span class="product-cat">
          ${esc(product.category || "محصولات J.A.T")}
        </span>

        <h3>
          <a
            href="product-${id}.html"
            class="product-title-link"
          >
            ${esc(name)}
          </a>
        </h3>

        <p>${esc(description)}</p>

        <div class="product-price">
          ${esc(formatPrice(price))}
        </div>

        <div class="product-actions">

          <a
            href="product-${id}.html"
            class="product-details-btn"
          >
            جزئیات محصول
          </a>

          <button
            type="button"
            class="add-cart-btn"
            data-id="${numericId}"
            data-name="${esc(name)}"
            data-price="${price}"
            data-image="${esc(image)}"
          >
            افزودن به سبد
          </button>

          <a
            href="${esc(whatsappUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            class="product-whatsapp-btn"
          >
            سفارش در واتساپ
          </a>

        </div>
      </div>
    `;

    setImageFallback(article.querySelector("img"));

    return article;
  }

  /* ---------- بارگذاری محصولات ---------- */

  function initShop() {
    const productGrid = document.querySelector("#productGrid");

    if (!productGrid) {
      return;
    }

    if (productGrid.dataset.shopInitialized === "true") {
      return;
    }

    productGrid.dataset.shopInitialized = "true";

    initShopFilters();

    fetch("products.json", {
      cache: "no-cache"
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("تعذر دریافت products.json");
        }

        return response.json();
      })

      .then((products) => {
        if (!Array.isArray(products)) {
          throw new Error("ساختار فایل محصولات معتبر نیست.");
        }

        const validProducts = products.filter((product) => {
          return (
            product &&
            isValidProductId(product.id) &&
            product.name
          );
        });

        if (!validProducts.length) {
          productGrid.innerHTML =
            "<p class='shop-message'>محصول معتبری برای نمایش یافت نشد.</p>";

          initShopFilters();
          return;
        }

        const fragment = document.createDocumentFragment();

        validProducts.forEach((product) => {
          fragment.appendChild(createProductCard(product));
        });

        productGrid.replaceChildren(fragment);

        initShopFilters();

        if (typeof window.addShopSchema === "function") {
          window.addShopSchema(validProducts);
        }

        loadIcons();
      })

      .catch((error) => {
        console.error("خطا در بارگذاری محصولات:", error);

        /*
          اگر کارت ثابت در HTML وجود داشته باشد،
          در صورت خطای JSON آن‌ها را حذف نمی‌کنیم.
        */

        const existingCards =
          productGrid.querySelectorAll(".product-card");

        if (existingCards.length > 0) {
          const message = document.createElement("p");

          message.className = "shop-error";
          message.textContent =
            "بارگذاری فهرست جدید محصولات انجام نشد؛ محصولات موجود نمایش داده می‌شوند.";

          productGrid.prepend(message);

        } else {
          productGrid.innerHTML =
            "<p class='shop-error'>بارگذاری محصولات انجام نشد. وجود فایل products.json و معتبر بودن محتوای آن را بررسی کنید.</p>";
        }

        initShopFilters();
      });
  }

  /* ---------- دکمه‌های سبد خرید ---------- */

  function initShopCartButtons() {
    if (
      document.documentElement.dataset.cartButtonsInitialized === "true"
    ) {
      return;
    }

    document.documentElement.dataset.cartButtonsInitialized = "true";

    document.addEventListener("click", (event) => {
      const target = event.target;

      if (!(target instanceof Element)) {
        return;
      }

      const button = target.closest(".add-cart-btn");

      if (!button) {
        return;
      }

      const id = button.dataset.id;

      if (!isValidProductId(id)) {
        toast("شناسه این محصول معتبر نیست.");
        return;
      }

      addToCart({
        id: Number(id),
        name: button.dataset.name,
        price: Number(button.dataset.price) || 0,
        image: button.dataset.image || ""
      });
    });
  }

  /* ---------- نمایش سبد خرید ---------- */

  function buildCartOrderLink(cart) {
    const lines = cart.map((item) => {
      const qty = Math.max(1, Number(item.qty) || 1);
      const price = Number(item.price) || 0;

      const priceText =
        price > 0 ? formatPrice(price) : "استعلام قیمت";

      return "• " + item.name + " × " + qty.toLocaleString("fa-IR") +
        " (" + priceText + ")";
    });

    const text =
      "سلام چادردوزی جزیره\n" +
      "می‌خواهم این سفارش را ثبت کنم:\n\n" +
      lines.join("\n") +
      "\n\nلطفاً هزینه ارسال و مبلغ نهایی را اعلام کنید.";

    return waLink(text);
  }

  function renderCartPage() {
    const box = document.getElementById("cartItems");

    if (!box) {
      return;
    }

    const cart = getCart();

    if (!cart.length) {
      box.innerHTML =
        '<p class="cart-empty">سبد خرید خالی است.</p>';

      return;
    }

    let total = 0;
    let hasQuoteItem = false;

    const rows = cart.map((item) => {
      const quantity = Math.max(1, Number(item.qty) || 1);
      const price = Math.max(0, Number(item.price) || 0);
      const lineTotal = price * quantity;

      total += lineTotal;

      if (price === 0) {
        hasQuoteItem = true;
      }

      return `
        <div class="cart-row" data-id="${esc(item.id)}">

          <img
            class="cart-product-image"
            src="${esc(safeImagePath(item.image))}"
            alt="${esc(item.name)}"
            width="64"
            height="64"
            loading="lazy"
            decoding="async"
          >

          <div class="cart-product-info">
            <strong>${esc(item.name)}</strong>

            <span class="cart-product-quantity cart-qty">
              <button
                type="button"
                class="cart-qty-btn"
                data-action="dec"
                data-id="${esc(item.id)}"
                aria-label="کاهش تعداد ${esc(item.name)}"
              >−</button>

              <span class="cart-qty-value">${quantity.toLocaleString("fa-IR")}</span>

              <button
                type="button"
                class="cart-qty-btn"
                data-action="inc"
                data-id="${esc(item.id)}"
                aria-label="افزایش تعداد ${esc(item.name)}"
              >+</button>
            </span>
          </div>

          <div class="cart-product-price">
            ${
              lineTotal > 0
                ? esc(formatPrice(lineTotal))
                : "استعلام قیمت"
            }
          </div>

          <button
            type="button"
            class="cart-remove"
            data-id="${esc(item.id)}"
            aria-label="حذف محصول از سبد"
          >
            حذف
          </button>

        </div>
      `;
    }).join("");

    const quoteNote = hasQuoteItem
      ? '<p class="cart-quote-note">مبلغ نهایی محصولاتی که قیمت مشخص ندارند، پس از استعلام اعلام می‌شود.</p>'
      : "";

    const orderButton =
      '<a class="cart-order-btn" target="_blank" rel="noopener noreferrer" ' +
      'href="' + esc(buildCartOrderLink(cart)) + '">' +
      "ثبت سفارش در واتساپ</a>";

    box.innerHTML =
      rows +
      `
        <div class="cart-total">
          جمع محصولات دارای قیمت:
          ${total > 0 ? esc(formatPrice(total)) : "استعلام قیمت"}
        </div>
      ` +
      quoteNote +
      orderButton;

    box.querySelectorAll(".cart-product-image").forEach(
      setImageFallback
    );
  }

  function initCartPage() {
    const box = document.getElementById("cartItems");

    if (!box) {
      return;
    }

    if (box.dataset.cartPageInitialized === "true") {
      renderCartPage();
      return;
    }

    box.dataset.cartPageInitialized = "true";

    box.addEventListener("click", (event) => {
      const target = event.target;

      if (!(target instanceof Element)) {
        return;
      }

      const qtyButton = target.closest(".cart-qty-btn");

      if (qtyButton) {
        const action = qtyButton.dataset.action;
        const id = qtyButton.dataset.id;

        if (action === "inc") {
          changeCartQty(id, +1);
        } else if (action === "dec") {
          changeCartQty(id, -1);
        }

        return;
      }

      const removeButton = target.closest(".cart-remove");

      if (removeButton) {
        removeFromCart(removeButton.dataset.id);
      }
    });

    renderCartPage();
  }

  /* ---------- هماهنگی سبد خرید بین تب‌ها ---------- */

  function initCartStorageSync() {
    window.addEventListener("storage", (event) => {
      if (event.key === CART_KEY) {
        updateCartCount();
        renderCartPage();
      }
    });
  }

  /* ---------- تنظیم راست‌چین جست‌وجوی گوگل ---------- */

  function fixGoogleSearchDir() {
    const input = document.querySelector(
      ".gsc-input, input.gsc-input"
    );

    const wrapper = document.querySelector(
      ".gsc-control-wrapper-cse"
    );

    if (wrapper) {
      wrapper.setAttribute("dir", "rtl");
    }

    if (input) {
      input.setAttribute("dir", "rtl");
      input.style.direction = "rtl";
      input.style.textAlign = "right";
    }
  }

  /* ---------- راه‌اندازی اصلی ---------- */

  function boot() {
    updateCartCount();

    initMenu();
    initContactForms();
    initFloatingWhatsApp();

    initShopCartButtons();
    initShop();
    initCartPage();

    initCartStorageSync();

    loadIcons();
    fixGoogleSearchDir();

    window.setTimeout(fixGoogleSearchDir, 1000);
    window.setTimeout(fixGoogleSearchDir, 3000);
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      boot,
      { once: true }
    );
  } else {
    boot();
  }

})();
