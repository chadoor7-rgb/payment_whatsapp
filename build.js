
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PARTIALS = path.join(ROOT, 'partials');

const SITE_URL = 'https://chadooor.ir';
const WA_NUMBER = '989118031241';

const SKIP = new Set([
  'header.html',
  'footer.html',
  'layout.html',
  'card.html'
]);

function escapeHTML(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[char]);
}

function formatPrice(value) {
  return Number(value).toLocaleString('fa-IR');
}

function getHtmlFiles(dir) {
  return fs.readdirSync(dir)
    .filter(file =>
      file.endsWith('.html') &&
      !SKIP.has(file) &&
      !/^product-\d+\.html$/i.test(file)
    )
    .map(file => path.join(dir, file));
}

/* ---------- درج هدر و فوتر ---------- */

function inject(filePath, headerInner, footerInner) {
  let html = fs.readFileSync(filePath, 'utf8');
  const fileName = path.basename(filePath);

  const header = headerInner.replace(
    /(<nav class="main-nav"[\s\S]*?<\/nav>)/i,
    navBlock =>
      navBlock.replace(
        new RegExp(`(<a href="${fileName}")`, 'i'),
        '$1 class="active"'
      )
  );

  const headerBlock =
    `<header class="site-header sticky-header">\n${header}\n</header>`;

  const footerBlock =
    `<footer class="site-footer">\n${footerInner}\n</footer>`;

  const headerRegex =
    /<header\b[^>]*class=["'][^"']*site-header[^"']*["'][^>]*>[\s\S]*?<\/header>/i;

  if (headerRegex.test(html)) {
    html = html.replace(headerRegex, headerBlock);
  } else {
    html = html.replace(
      /<body[^>]*>/i,
      match => `${match}\n${headerBlock}\n`
    );
  }

  const footerRegex =
    /<footer\b[^>]*class=["'][^"']*site-footer[^"']*["'][^>]*>[\s\S]*?<\/footer>/i;

  if (footerRegex.test(html)) {
    html = html.replace(footerRegex, footerBlock);
  } else {
    html = html.replace(
      /<\/body>/i,
      `${footerBlock}\n</body>`
    );
  }

  fs.writeFileSync(filePath, html, 'utf8');

  console.log('✓ Header/Footer:', fileName);
}

/* ---------- جایگزینی محتوای اصلی ---------- */

function replaceMainContent(html, productContent) {
  const contentStart = html.search(
    /<div\b(?=[^>]*\bid=["']content["'])(?=[^>]*\baria-live=["']polite["'])[^>]*>/i
  );

  if (contentStart === -1) {
    throw new Error(
      'شروع محتوای اصلی در product.html پیدا نشد.'
    );
  }

  const openingEnd = html.indexOf('>', contentStart);

  if (openingEnd === -1) {
    throw new Error('تگ آغازین محتوای اصلی ناقص است.');
  }

  const contentOpenEnd = openingEnd + 1;

  const divTags = /<\/?div\b[^>]*>/gi;
  divTags.lastIndex = contentOpenEnd;

  let depth = 1;
  let match;
  let contentEnd = -1;

  while ((match = divTags.exec(html)) !== null) {
    if (/^<\//.test(match[0])) {
      depth--;
    } else if (!/\/>$/.test(match[0])) {
      depth++;
    }

    if (depth === 0) {
      contentEnd = match.index;
      break;
    }
  }

  if (contentEnd === -1) {
    throw new Error(
      'پایان div محتوای اصلی پیدا نشد.'
    );
  }

  return (
    html.slice(0, contentOpenEnd) +
    '\n' + productContent + '\n' +
    html.slice(contentEnd)
  );
}

/* ---------- اسکیما محصول ---------- */

function createProductSchema(product, canonical, imageURL, price) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description || '',
    sku: String(product.id),
    brand: {
      '@type': 'Brand',
      name: 'چادردوزی جزیره J.A.T'
    },
    url: canonical
  };

  if (imageURL) {
    schema.image = imageURL;
  }

  if (price > 0) {
    schema.offers = {
      '@type': 'Offer',
      url: canonical,
      priceCurrency: 'IRR',
      price: String(Math.round(price * 10)),
      availability: 'https://schema.org/InStock'
    };
  }

  return `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`;
}

/* ---------- محتوای صفحه محصول ---------- */

function createProductContent(product) {
  const id = Number(product.id);
  const name = escapeHTML(product.name);
  const category = escapeHTML(product.category || 'محصولات');

  const description = escapeHTML(
    product.description ||
    'برای دریافت اطلاعات بیشتر درباره این محصول با چادردوزی جزیره J.A.T تماس بگیرید.'
  );

  const image = escapeHTML(product.image || '');
  const price = Number(product.price) || 0;

  const whatsappMessage = encodeURIComponent(
    `درود، درباره محصول «${product.name}» با کد ${id} اطلاعات و قیمت می‌خواهم.`
  );

  const whatsappLink =
    `https://wa.me/${WA_NUMBER}?text=${whatsappMessage}`;

  const priceHTML = price > 0
    ? `
      <div class="product-price">
        ${formatPrice(price)} تومان
      </div>
      <div class="product-price-note">
        قیمت ثبت‌شده در فهرست محصولات است؛ برای تأیید قیمت روز و موجودی تماس بگیرید.
      </div>
    `
    : `
      <div class="product-price-contact">
        استعلام قیمت
      </div>
      <div class="product-price-note">
        قیمت این محصول بر اساس مشخصات و جزئیات سفارش اعلام می‌شود.
      </div>
    `;

  const imageHTML = image
    ? `
      <img id="mainProductImage"
        src="${image}"
        alt="${name}"
        loading="eager"
        decoding="async">
      <div id="imageError" class="image-error">
        تصویر این محصول در دسترس نیست.
      </div>
    `
    : `
      <div class="image-error" style="display:block">
        تصویر این محصول ثبت نشده است.
      </div>
    `;

  const quickSpecs = [
    ['دسته‌بندی', category],
    ['کد محصول', String(id)],
    [
      'وضعیت قیمت',
      price > 0 ? 'قیمت درج‌شده' : 'نیازمند استعلام'
    ],
    [
      'برند',
      /J\.A\.T/i.test(product.name || '')
        ? 'J.A.T'
        : 'طبق نام محصول'
    ]
  ];

  const quickSpecsHTML = quickSpecs.map(spec => `
    <div class="quick-spec">
      <small>${escapeHTML(spec[0])}</small>
      <strong>${escapeHTML(spec[1])}</strong>
    </div>
  `).join('');

  const specificationRows = [
    ['نام محصول', product.name],
    ['دسته‌بندی', product.category || '—'],
    ['کد محصول', String(id)],
    [
      'قیمت',
      price > 0
        ? `${formatPrice(price)} تومان`
        : 'استعلام قیمت'
    ]
  ];

  const specificationsHTML = specificationRows.map(row => `
    <tr>
      <th>${escapeHTML(row[0])}</th>
      <td>${escapeHTML(row[1])}</td>
    </tr>
  `).join('');

  return `
    <section class="product-main">
      <div class="product-gallery">
        <div class="gallery-stage"
             id="galleryStage"
             title="برای بزرگ‌نمایی کلیک کنید">
          ${imageHTML}
          <span class="gallery-zoom">
            🔍 بزرگ‌نمایی تصویر
          </span>
        </div>
        <div class="gallery-caption">
          تصویر محصول
        </div>
      </div>

      <div class="product-summary">
        <span class="product-category">${category}</span>

        <h1>${name}</h1>

        <div class="product-code">
          کد محصول: ${id}
        </div>

        <div class="product-price-box">
          ${priceHTML}
        </div>

        <div class="product-quick-specs">
          ${quickSpecsHTML}
        </div>

        <div class="product-order-box">
          <div class="product-order-title">
            سفارش یا دریافت اطلاعات بیشتر
          </div>

          <div class="product-order-text">
            برای تأیید موجودی، قیمت روز و دریافت اطلاعات تکمیلی
            درباره این محصول با ما در ارتباط باشید.
          </div>

          <div class="product-actions">
            <a class="product-action product-action-whatsapp"
               href="${whatsappLink}"
               target="_blank"
               rel="noopener noreferrer">
              سفارش در واتساپ
            </a>

            <button type="button"
                    class="product-action product-action-primary"
                    id="addToCartBtn">
              افزودن به سبد خرید
            </button>
          </div>

          <div class="product-actions">
            <a class="product-action product-action-outline"
               href="contact.html">
              ثبت سفارش
            </a>

            <a class="product-action product-action-outline"
               href="shop.html">
              بازگشت به فروشگاه
            </a>
          </div>
        </div>
      </div>
    </section>

    <nav class="product-tabs" aria-label="بخش‌های محصول">
      <button type="button"
              class="product-tab active"
              data-target="description">
        توضیحات
      </button>

      <button type="button"
              class="product-tab"
              data-target="specifications">
        مشخصات
      </button>

      <button type="button"
              class="product-tab"
              data-target="ordering">
        راهنمای سفارش
      </button>
    </nav>

    <section class="product-section" id="description">
      <h2>توضیحات محصول</h2>
      <p>${description}</p>
    </section>

    <section class="product-section" id="specifications">
      <h2>مشخصات محصول</h2>

      <table class="product-specs-table">
        <tbody>
          ${specificationsHTML}
        </tbody>
      </table>

      <p style="margin-top:14px;font-size:12px">
        برای دریافت ابعاد، جنس، رنگ و سایر مشخصات تکمیلی با واحد فروش هماهنگ کنید.
      </p>
    </section>

    <section class="product-section" id="ordering">
      <h2>راهنمای سفارش</h2>

      <p>
        برای سفارش این محصول، ابتدا موجودی و قیمت روز را از چادردوزی جزیره J.A.T
        استعلام بگیرید. در صورت نیاز به اندازه یا مشخصات سفارشی،
        جزئیات درخواست خود را هنگام تماس اعلام کنید.
      </p>

      <div class="product-actions">
        <a class="product-action product-action-whatsapp"
           href="${whatsappLink}"
           target="_blank"
           rel="noopener noreferrer">
          مشاوره در واتساپ
        </a>

        <a class="product-action product-action-outline"
           href="shop.html">
          مشاهده سایر محصولات
        </a>
      </div>
    </section>
  `;
}

/* ---------- اسکریپت تعاملات محصول ---------- */

function createInteractionScript(product) {
  const id = Number(product.id);
  const price = Number(product.price) || 0;

  return `
<script>
(function () {
  "use strict";

  const product = {
    id: ${id},
    name: ${JSON.stringify(product.name)},
    price: ${price},
    image: ${JSON.stringify(product.image || '')}
  };

  const galleryStage =
    document.getElementById("galleryStage");

  const mainImage =
    document.getElementById("mainProductImage");

  const lightbox =
    document.getElementById("lightbox");

  const lightboxImage =
    document.getElementById("lbImage");

  const closeButton =
    document.getElementById("lbClose");

  const addButton =
    document.getElementById("addToCartBtn");

  let previousBodyOverflow = "";

  function updateCartCount() {
    if (
      typeof window.chadoorUpdateCartCount === "function"
    ) {
      window.chadoorUpdateCartCount();
      return;
    }

    try {
      const cart = JSON.parse(
        localStorage.getItem("chadoor_cart") || "[]"
      );

      const total = Array.isArray(cart)
        ? cart.reduce(
            (sum, item) =>
              sum + (Number(item.qty) || 0),
            0
          )
        : 0;

      document.querySelectorAll("#cartCount").forEach(element => {
        element.textContent = String(total);
      });
    } catch (error) {
      document.querySelectorAll("#cartCount").forEach(element => {
        element.textContent = "0";
      });
    }
  }

  function addProductToCart() {
    if (
      typeof window.chadoorAddToCart === "function"
    ) {
      window.chadoorAddToCart(product);
      updateCartCount();
      return;
    }

    let cart = [];

    try {
      cart = JSON.parse(
        localStorage.getItem("chadoor_cart") || "[]"
      );

      if (!Array.isArray(cart)) cart = [];
    } catch (error) {
      cart = [];
    }

    const existing = cart.find(
      item => Number(item.id) === product.id
    );

    if (existing) {
      existing.qty =
        (Number(existing.qty) || 1) + 1;
    } else {
      cart.push({
        ...product,
        qty: 1
      });
    }

    try {
      localStorage.setItem(
        "chadoor_cart",
        JSON.stringify(cart)
      );

      updateCartCount();
      alert("محصول به سبد خرید اضافه شد.");
    } catch (error) {
      alert("ذخیره سبد خرید انجام نشد.");
    }
  }

  function openLightbox() {
    if (
      !mainImage ||
      !lightbox ||
      !lightboxImage ||
      !closeButton ||
      !mainImage.getAttribute("src") ||
      mainImage.style.display === "none"
    ) {
      return;
    }

    lightboxImage.src = mainImage.src;
    lightboxImage.alt = product.name;

    previousBodyOverflow =
      document.body.style.overflow;

    lightbox.classList.add("open");
    lightbox.setAttribute("aria-hidden", "false");

    document.body.style.overflow = "hidden";

    closeButton.focus();
  }

  function closeLightbox() {
    if (!lightbox || !lightboxImage) return;

    lightbox.classList.remove("open");
    lightbox.setAttribute("aria-hidden", "true");

    lightboxImage.src = "";

    document.body.style.overflow =
      previousBodyOverflow;
  }

  if (mainImage) {
    mainImage.addEventListener("error", function () {
      mainImage.style.display = "none";

      if (galleryStage) {
        galleryStage.classList.add(
          "image-unavailable"
        );
      }

      const error =
        document.getElementById("imageError");

      if (error) {
        error.style.display = "block";
      }
    }, { once: true });

    if (
      mainImage.complete &&
      mainImage.naturalWidth === 0
    ) {
      mainImage.dispatchEvent(
        new Event("error")
      );
    }
  }

  if (galleryStage) {
    galleryStage.addEventListener(
      "click",
      openLightbox
    );
  }

  if (closeButton) {
    closeButton.addEventListener(
      "click",
      closeLightbox
    );
  }

  if (lightbox) {
    lightbox.addEventListener(
      "click",
      function (event) {
        if (event.target === lightbox) {
          closeLightbox();
        }
      }
    );
  }

  document.addEventListener(
    "keydown",
    function (event) {
      if (
        event.key === "Escape" &&
        lightbox &&
        lightbox.classList.contains("open")
      ) {
        closeLightbox();
      }
    }
  );

  if (addButton) {
    addButton.addEventListener(
      "click",
      addProductToCart
    );
  }

  document.querySelectorAll(".product-tab").forEach(tab => {
    tab.addEventListener("click", function () {
      document.querySelectorAll(".product-tab").forEach(item => {
        item.classList.remove("active");
      });

      tab.classList.add("active");

      const target = document.getElementById(
        tab.dataset.target
      );

      if (target) {
        target.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }
    });
  });

  updateCartCount();
})();
</script>`;
}

/* ---------- ساخت صفحات مستقل محصولات ---------- */

function buildStaticProductPages() {
  const productsPath = path.join(ROOT, 'products.json');
  const templatePath = path.join(ROOT, 'product.html');

  if (!fs.existsSync(productsPath)) {
    throw new Error('فایل products.json پیدا نشد.');
  }

  if (!fs.existsSync(templatePath)) {
    throw new Error('فایل product.html پیدا نشد.');
  }

  const products = JSON.parse(
    fs.readFileSync(productsPath, 'utf8')
  );

  if (!Array.isArray(products) || products.length === 0) {
    throw new Error(
      'فهرست محصولات خالی یا نامعتبر است.'
    );
  }

  const template = fs.readFileSync(
    templatePath,
    'utf8'
  );

  const builtIds = new Set();

  console.log(`تعداد محصولات: ${products.length}\n`);

  for (const product of products) {
    const id = Number(product.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new Error(
        `شناسه محصول معتبر نیست: ${JSON.stringify(product.id)}`
      );
    }

    if (builtIds.has(id)) {
      throw new Error(
        `شناسه محصول تکراری است: ${id}`
      );
    }

    if (!product.name) {
      throw new Error(
        `نام محصول شماره ${id} خالی است.`
      );
    }

    builtIds.add(id);

    let html = template;

    const canonical =
      `${SITE_URL}/product-${id}.html`;

    const name = escapeHTML(product.name);

    const metaDescription = escapeHTML(
      `${product.name} | ${
        product.description ||
        'مشاهده مشخصات و قیمت محصول در چادردوزی جزیره J.A.T.'
      }`
        .replace(/\s+/g, ' ')
        .slice(0, 155)
    );

    const imageURL = product.image
      ? new URL(product.image, `${SITE_URL}/`).href
      : '';

    const price = Number(product.price) || 0;

    // عنوان اختصاصی
    html = html.replace(
      /<title>[\s\S]*?<\/title>/i,
      `<title>${name} | چادردوزی جزیره J.A.T</title>`
    );

    // توضیحات متا
    if (/<meta\s+name=["']description["']/i.test(html)) {
      html = html.replace(
        /<meta\s+name=["']description["'][^>]*>/i,
        `<meta name="description" content="${metaDescription}">`
      );
    } else {
      html = html.replace(
        '</head>',
        `<meta name="description" content="${metaDescription}">\n</head>`
      );
    }

    // حذف canonicalهای قبلی
    html = html.replace(
      /<link\b[^>]*rel=["']canonical["'][^>]*>\s*/gi,
      ''
    );

    // حذف اسکریپت قدیمی query canonical
    html = html.replace(
      /<script>\s*\(function\s*\(\)\s*\{\s*var params = new URLSearchParams\(window\.location\.search\);[\s\S]*?<\/script>/i,
      ''
    );

    // درج canonical اختصاصی
    html = html.replace(
      '</head>',
      `<link rel="canonical" href="${canonical}">\n</head>`
    );

    // Schema محصول
    const schemaHTML = createProductSchema(
      product,
      canonical,
      imageURL,
      price
    );

    html = html.replace(
      '</head>',
      `${schemaHTML}\n</head>`
    );

    // محتوای استاتیک
    const productContent =
      createProductContent(product);

    html = replaceMainContent(
      html,
      productContent
    );

    // جایگزینی اسکریپت محصول
    const interactionScript =
      createInteractionScript(product);

    const scriptRegex =
      /(<script\s+src=["']script\.js["']\s+defer><\/script>)\s*<script>[\s\S]*?<\/script>(\s*<\/body>)/i;

    if (!scriptRegex.test(html)) {
      throw new Error(
        `ساختار اسکریپت انتهایی در product.html برای محصول ${id} پیدا نشد.`
      );
    }

    html = html.replace(
      scriptRegex,
      `$1\n${interactionScript}\n$2`
    );

    const outputPath = path.join(
      ROOT,
      `product-${id}.html`
    );

    fs.writeFileSync(
      outputPath,
      html,
      'utf8'
    );

    console.log(`✓ product-${id}.html ساخته شد.`);
  }

  console.log(
    `\nتعداد صفحات مستقل ساخته‌شده: ${builtIds.size}`
  );
}

/* ---------- به‌روزرسانی خودکار نقشه سایت ---------- */

function updateSitemap() {
  const sitemapPath = path.join(ROOT, 'sitemap.xml');

  if (!fs.existsSync(sitemapPath)) {
    throw new Error('فایل sitemap.xml پیدا نشد.');
  }

  let sitemap = fs.readFileSync(sitemapPath, 'utf8');

  if (!/<urlset\b/i.test(sitemap)) {
    throw new Error('ساختار sitemap.xml معتبر نیست.');
  }

  const existingUrls =
    sitemap.match(/<url\b[\s\S]*?<\/url>/gi) || [];

  const preservedUrls = existingUrls.filter(block => {
    const locMatch = block.match(
      /<loc>\s*([\s\S]*?)\s*<\/loc>/i
    );

    if (!locMatch) {
      return true;
    }

    const loc = locMatch[1].trim();

    // حذف آدرس قدیمی محصولات پارامتردار
    if (/\/product\.html\?/i.test(loc)) {
      return false;
    }

    // حذف صفحات مستقل قبلی برای جلوگیری از تکرار
    if (/\/product-\d+\.html(?:[?#].*)?$/i.test(loc)) {
      return false;
    }

    return true;
  });

  const products = JSON.parse(
    fs.readFileSync(
      path.join(ROOT, 'products.json'),
      'utf8'
    )
  );

  if (!Array.isArray(products)) {
    throw new Error(
      'فایل products.json برای ساخت نقشه سایت معتبر نیست.'
    );
  }

  const productIds = new Set();

  const productUrls = products.map(product => {
    const id = Number(product.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new Error(
        `شناسه نامعتبر در نقشه سایت: ${product.id}`
      );
    }

    if (productIds.has(id)) {
      throw new Error(
        `شناسه تکراری در نقشه سایت: ${id}`
      );
    }

    productIds.add(id);

    return `
  <url>
    <loc>${SITE_URL}/product-${id}.html</loc>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>`;
  });

  const allUrls = [
    ...preservedUrls,
    ...productUrls
  ];

  const output = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allUrls.join('\n')}
</urlset>
`;

  fs.writeFileSync(
    sitemapPath,
    output,
    'utf8'
  );

  console.log(
    `✓ Sitemap updated: ${preservedUrls.length} existing pages + ${productUrls.length} products`
  );
}

/* ---------- اجرای اصلی ---------- */

console.log('Building headers & footers...\n');

const layoutPath = path.join(
  PARTIALS,
  'layout.html'
);

if (!fs.existsSync(layoutPath)) {
  throw new Error(
    'فایل partials/layout.html پیدا نشد.'
  );
}

const layout = fs.readFileSync(
  layoutPath,
  'utf8'
);

const layoutParts = layout.split(
  '<!-- ===== FOOTER ===== -->'
);

if (layoutParts.length < 2) {
  throw new Error(
    'ساختار فایل partials/layout.html معتبر نیست.'
  );
}

const headerInner = layoutParts[0]
  .replace('<!-- ===== HEADER ===== -->', '')
  .trim();

const footerInner = layoutParts[1].trim();

getHtmlFiles(ROOT).forEach(filePath => {
  inject(
    filePath,
    headerInner,
    footerInner
  );
});

console.log('\nBuilding independent product pages...\n');

buildStaticProductPages();

console.log('\nUpdating sitemap...\n');

updateSitemap();

console.log('\nBuild completed successfully.');
