const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PARTIALS = path.join(ROOT, 'partials');

const SITE_URL = 'https://chadooor.ir';
const WA_NUMBER = '989118031241';

/*
  فایل‌هایی که جزو صفحات عمومی سایت نیستند:
  - قالب‌ها و partialها: نباید مستقل ایندکس شوند
  - صفحات ادمین/حساب کاربری: عمومی نیستند
*/
const SKIP = new Set([
  'header.html',
  'footer.html',
  'layout.html',
  'card.html',
  'product.html',
  'admin-reviews.html',
  'login.html',
  'reset-password.html',
  '404.html'
]);

/*
  فرض قیمت: اعداد products.json بر حسب «تومان» هستند.
  اسکیمای Product واحد IRR می‌گیرد؛ پس ×۱۰ می‌شود.
  اگر روزی اعداد ریال شدند، PRICE_TOMAN را false کنید.
*/
const PRICE_TOMAN = true;

/*
  نرخ نمونه ارسال (تومان) برای اسکیمای گوگل.
  هزینه واقعی به وزن و مقصد بستگی دارد؛ اینجا نرخ
  معمول/حداقل درج می‌شود و در صفحات اعلام می‌شود که
  هزینه نهایی هنگام ثبت سفارش محاسبه می‌شود.
*/
const SAMPLE_SHIPPING_TOMAN = 100000;

function escapeHTML(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[char]);
}

/*
  متن را برای درج امن داخل <script> آماده می‌کند.
  JSON.stringify ممکن است </script> تولید کند که تگ را
  می‌بندد؛ با \\u003c خنثی می‌شود.
*/
function safeJSON(value) {
  return JSON.stringify(value == null ? '' : value)
    .replace(/</g, '\\u003c');
}

function formatPrice(value) {
  return Number(value).toLocaleString('fa-IR');
}

function priceToRial(value) {
  return PRICE_TOMAN ? Math.round(value * 10) : Math.round(value);
}

/*
  فهرست تصاویر یک محصول:
  - اگر فیلد images (آرایه) داشته باشد: همان
  - وگرنه image تکی به‌عنوان تنها تصویر
  محصولات بدون تصویر، فهرست خالی می‌گیرند.
*/
function getProductImages(product) {
  let list = [];

  if (Array.isArray(product.images)) {
    list = product.images
      .filter(item => typeof item === 'string' && item.trim());
  }

  if (!list.length && typeof product.image === 'string' && product.image.trim()) {
    list = [product.image.trim()];
  }

  return list;
}

function getHtmlFiles(dir) {
  return fs.readdirSync(dir)
    .filter(file =>
      file.endsWith('.html') &&
      !SKIP.has(file) &&
      !/^product-\d+\.html$/i.test(file) &&
      !/[\u0600-\u06FF]/.test(file)
    )
    .map(file => path.join(dir, file));
}

/* ---------- خواندن محصولات ---------- */

function loadProducts() {
  const productsPath = path.join(ROOT, 'products.json');

  if (!fs.existsSync(productsPath)) {
    throw new Error('فایل products.json پیدا نشد.');
  }

  const products = JSON.parse(
    fs.readFileSync(productsPath, 'utf8')
  );

  if (!Array.isArray(products) || products.length === 0) {
    throw new Error('فهرست محصولات خالی یا نامعتبر است.');
  }

  return products;
}

/* ---------- خواندن هدر و فوتر ---------- */

/*
  دو حالت پشتیبانی می‌شود تا build هرگز به‌خاطر
  ساختار partialها متوقف نشود:
  1) partials/layout.html با نشانگرهای HEADER/FOOTER
  2) partials/header.html + partials/footer.html جدا
*/
function loadLayoutParts() {
  const layoutPath = path.join(PARTIALS, 'layout.html');
  const headerPath = path.join(PARTIALS, 'header.html');
  const footerPath = path.join(PARTIALS, 'footer.html');

  if (fs.existsSync(layoutPath)) {
    const layout = fs.readFileSync(layoutPath, 'utf8');

    const headerMarker = /<!--\s*=+\s*HEADER\s*=+\s*-->/i;
    const footerMarker = /<!--\s*=+\s*FOOTER\s*=+\s*-->/i;

    const headerMatch = headerMarker.exec(layout);
    const footerMatch = footerMarker.exec(layout);

    if (headerMatch && footerMatch && footerMatch.index > headerMatch.index) {
      const headerInner = layout
        .slice(headerMatch.index + headerMatch[0].length, footerMatch.index)
        .trim();

      const footerInner = layout
        .slice(footerMatch.index + footerMatch[0].length)
        .trim();

      if (headerInner && footerInner) {
        console.log('✓ Partial source: partials/layout.html');
        return { headerInner, footerInner };
      }
    }

    console.log(
      '! partials/layout.html نشانگرهای HEADER/FOOTER را ندارد؛ از header.html/footer.html استفاده می‌شود.'
    );
  }

  if (fs.existsSync(headerPath) && fs.existsSync(footerPath)) {
    console.log('✓ Partial source: partials/header.html + footer.html');
    return {
      headerInner: fs.readFileSync(headerPath, 'utf8').trim(),
      footerInner: fs.readFileSync(footerPath, 'utf8').trim()
    };
  }

  throw new Error(
    'نه layout.html کامل پیدا شد نه header.html/footer.html. پوشه partials را بررسی کنید.'
  );
}

/* ---------- جایگزینی هدر و فوتر در یک صفحه ---------- */

/*
  این تابع هسته مشترک است؛ هم inject() و هم ساخت صفحات
  محصول از آن استفاده می‌کنند تا هدر/فوتر همه صفحات
  «یک منبع» داشته باشند و فوتر قدیمی قالب محصول
  دیگر هرگز در خروجی نماند.
*/
function replaceHeaderFooter(html, headerInner, footerInner) {
  const headerBlock =
    `<header class="site-header sticky-header">\n${headerInner}\n</header>`;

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

  return html;
}

/* ---------- درج هدر و فوتر + لینک فعال ---------- */

function inject(filePath, headerInner, footerInner) {
  let html = fs.readFileSync(filePath, 'utf8');
  const fileName = path.basename(filePath);

  /*
    علامت‌گذاری لینک فعال: نقطه در نام فایل escape می‌شود
    و کلاس active بدون تکرار attribute اضافه می‌شود.
  */
  const escapedFile = fileName.replace(/\./g, '\\.');

  const header = headerInner.replace(
    /(<nav class="main-nav"[\s\S]*?<\/nav>)/i,
    navBlock =>
      navBlock.replace(
        new RegExp(`<a href="${escapedFile}"([^>]*)>`, 'i'),
        (match, rest) => {
          const classMatch = /class=["']([^"']*)["']/i.exec(rest);

          if (classMatch) {
            if (/(^|\s)active(\s|$)/.test(classMatch[1])) {
              return match;
            }

            return match.replace(
              classMatch[0],
              `class="${classMatch[1]} active"`
            );
          }

          return `<a href="${fileName}"${rest} class="active">`;
        }
      )
  );

  html = replaceHeaderFooter(html, header, footerInner);

  fs.writeFileSync(filePath, html, 'utf8');

  console.log('✓ Header/Footer:', fileName);
}

/* ---------- جایگزینی محتوای اصلی قالب محصول ---------- */

function replaceMainContent(html, productContent) {
  /*
    فقط id="content" لازم است؛ aria-live اختیاری شد تا
    اگر در قالب نبود، build نشکند.
  */
  const contentStart = html.search(
    /<div\b(?=[^>]*\bid=["']content["'])[^>]*>/i
  );

  if (contentStart === -1) {
    throw new Error(
      'شروع محتوای اصلی در product.html پیدا نشد. یک <div id="content"> دور محتوای اصلی بگذارید.'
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

/*
  محصولات بدون تصویر، اسکیمای Product نمی‌گیرند؛
  چون Google Merchant Listings بدون image خطای
  «image مفقود» می‌دهد. برای این‌ها صفحه با متا و
  canonical عادی کافی است.
  صفحه تعمیر چادر بعداً با اسکیمای مستقل Service ساخته می‌شود.

  ارسال: آماده‌سازی ۱ تا ۲ روز + تحویل ۳ تا ۵ روز؛
         هزینه ارسال با مشتری (نرخ نمونه در SAMPLE_SHIPPING_TOMAN).
  مرجوعی: خرید اینترنتی تا ۲۴ ساعت پس از دریافت؛
          هزینه ارسال مرجوعی هم با مشتری است.
  خرید حضوری قابل مرجوع نیست — این شرط در متن صفحات
  فروشگاه و تماس هم باید نوشته شود (قانون مصرف‌کننده).

  تصاویر به‌صورت آرایه درج می‌شوند؛ چند زاویه از یک محصول
  شانس نمایش در نتایج غنی را بالا می‌برد.
*/
function createProductSchema(product, canonical, imageUrls, price) {
  if (!imageUrls.length || !(price > 0)) {
    return '';
  }

  const offers = {
    '@type': 'Offer',
    url: canonical,
    priceCurrency: 'IRR',
    price: String(priceToRial(price)),
    itemCondition: 'https://schema.org/NewCondition',
    availability: 'https://schema.org/InStock',
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: 'IR',
      returnPolicyCategory:
        'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: 1,
      returnMethod:
        'https://schema.org/ReturnByMail',
      returnFees:
        'https://schema.org/ReturnFeesCustomerResponsibility'
    }
  };

  if (SAMPLE_SHIPPING_TOMAN > 0) {
    offers.shippingDetails = {
      '@type': 'OfferShippingDetails',
      shippingRate: {
        '@type': 'MonetaryAmount',
        value: String(priceToRial(SAMPLE_SHIPPING_TOMAN)),
        currency: 'IRR'
      },
      shippingDestination: {
        '@type': 'DefinedRegion',
        addressCountry: 'IR'
      },
      deliveryTime: {
        '@type': 'ShippingDeliveryTime',
        handlingTime: {
          '@type': 'QuantitativeValue',
          minValue: 1,
          maxValue: 2,
          unitCode: 'DAY'
        },
        transitTime: {
          '@type': 'QuantitativeValue',
          minValue: 3,
          maxValue: 5,
          unitCode: 'DAY'
        }
      }
    };
  }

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
    image: imageUrls,
    url: canonical,
    offers: offers
  };

  return `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`;
}

/* ---------- گالری محصول ---------- */

function buildGalleryHTML(images, name) {
  const first = images[0] || '';

  const mainImg = first
    ? `<img id="mainProductImage"
        src="${escapeHTML(first)}"
        alt="${escapeHTML(name)}"
        width="900"
        height="675"
        loading="eager"
        decoding="async">`
    : '';

  const zoomTag = first
    ? `<span class="gallery-zoom">🔍 بزرگ‌نمایی تصویر</span>`
    : '';

  const errorBox = `<div id="imageError" class="image-error"${first ? '' : ' style="display:block"'}>${
    first ? 'تصویر این محصول در دسترس نیست.' : 'تصویر این محصول ثبت نشده است.'
  }</div>`;

  /*
    thumbnailها فقط وقتی بیش از یک تصویر هست درج می‌شوند.
    کلیک روی هر کدام در اسکریپت محصول، تصویر اصلی را عوض می‌کند.
  */
  const thumbs = images.length > 1
    ? `<div class="product-thumbs" id="productThumbs" aria-label="تصاویر محصول">
        ${images.map((src, index) => `
          <button type="button"
                  class="product-thumb${index === 0 ? ' active' : ''}"
                  data-index="${index}"
                  aria-label="نمایش تصویر ${index + 1} از ${images.length}">
            <img src="${escapeHTML(src)}"
                 alt=""
                 loading="lazy"
                 decoding="async"
                 width="120"
                 height="90">
          </button>`).join('\n')}
      </div>`
    : '';

  return `
    <div class="product-gallery">
      <div class="gallery-stage"
           id="galleryStage"
           title="برای بزرگ‌نمایی کلیک کنید">
        ${mainImg}
        ${zoomTag}
        ${errorBox}
      </div>
      ${thumbs}
      <div class="gallery-caption">
        تصویر محصول
      </div>
    </div>
  `;
}

/* ---------- محتوای صفحه محصول ---------- */

function createProductContent(product) {
  const id = Number(product.id);
  const name = escapeHTML(product.name);
  const category = escapeHTML(product.category || 'محصولات');
  const images = getProductImages(product);

  const description = escapeHTML(
    product.description ||
    'برای دریافت اطلاعات بیشتر درباره این محصول با چادردوزی جزیره J.A.T تماس بگیرید.'
  );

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

  /*
    مقدارها خام نگه داشته می‌شوند و فقط یک بار
    هنگام ساخت HTML در quickSpecsHTML escape می‌شوند.
  */
  const quickSpecs = [
    ['دسته‌بندی', product.category || 'محصولات'],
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
      ${buildGalleryHTML(images, product.name)}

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

/*
  نام و تصاویر محصول با safeJSON درج می‌شوند تا
  «</script>» در داده، تگ اسکریپت را نبندد.
*/

function createInteractionScript(product) {
  const id = Number(product.id);
  const price = Number(product.price) || 0;
  const images = getProductImages(product);

  return `
<script>
(function () {
  "use strict";

  const productId = ${id};
  const productPrice = ${price};

  const productName = ${safeJSON(product.name)};

  const productImages = ${safeJSON(images)};

  const galleryStage =
    document.getElementById("galleryStage");

  const mainImage =
    document.getElementById("mainProductImage");

  const imageError =
    document.getElementById("imageError");

  const lightbox =
    document.getElementById("lightbox");

  const lightboxImage =
    document.getElementById("lbImage");

  const closeButton =
    document.getElementById("lbClose");

  const addButton =
    document.getElementById("addToCartBtn");

  const thumbs =
    Array.prototype.slice.call(
      document.querySelectorAll(".product-thumb")
    );

  let currentImage = 0;

  let previousBodyOverflow = "";

  function notify(message) {
    if (
      typeof window.chadoorShowToast === "function"
    ) {
      window.chadoorShowToast(message);
      return;
    }

    alert(message);
  }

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
    const cartProduct = {
      id: productId,
      name: productName,
      price: productPrice,
      image: productImages[0] || ""
    };

    if (
      typeof window.chadoorAddToCart === "function"
    ) {
      window.chadoorAddToCart(cartProduct);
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
      item => Number(item.id) === productId
    );

    if (existing) {
      existing.qty =
        (Number(existing.qty) || 1) + 1;
    } else {
      cart.push({
        ...cartProduct,
        qty: 1
      });
    }

    try {
      localStorage.setItem(
        "chadoor_cart",
        JSON.stringify(cart)
      );

      updateCartCount();
      notify("محصول به سبد خرید اضافه شد.");
    } catch (error) {
      notify("ذخیره سبد خرید انجام نشد.");
    }
  }

  function setCurrentImage(index) {
    if (
      !productImages.length ||
      !mainImage
    ) {
      return;
    }

    currentImage =
      (index + productImages.length) % productImages.length;

    mainImage.src = productImages[currentImage];
    mainImage.style.display = "";

    if (imageError) {
      imageError.style.display = "none";
    }

    if (galleryStage) {
      galleryStage.classList.remove(
        "image-unavailable"
      );
    }

    thumbs.forEach((thumb, thumbIndex) => {
      thumb.classList.toggle(
        "active",
        thumbIndex === currentImage
      );
    });

    if (
      lightbox &&
      lightbox.classList.contains("open") &&
      lightboxImage
    ) {
      lightboxImage.src = productImages[currentImage];
    }
  }

  function openLightbox() {
    if (
      !mainImage ||
      !lightbox ||
      !lightboxImage ||
      !closeButton ||
      mainImage.style.display === "none"
    ) {
      return;
    }

    lightboxImage.src = productImages[currentImage];
    lightboxImage.alt = productName;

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

  thumbs.forEach((thumb, thumbIndex) => {
    thumb.addEventListener("click", function (event) {
      event.stopPropagation();

      setCurrentImage(thumbIndex);
    });
  });

  if (mainImage) {
    mainImage.addEventListener("error", function () {
      mainImage.style.display = "none";

      if (galleryStage) {
        galleryStage.classList.add(
          "image-unavailable"
        );
      }

      if (imageError) {
        imageError.style.display = "block";
      }
    });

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
      if (!lightbox) return;

      if (
        event.key === "Escape" &&
        lightbox.classList.contains("open")
      ) {
        closeLightbox();
        return;
      }

      /*
        ناوبری تصاویر با کلید — وقتی لایت‌باکس باز است.
        در چیدمان راست‌به‌چپ، جهت راست = تصویر قبلی.
      */
      if (
        lightbox.classList.contains("open") &&
        productImages.length > 1
      ) {
        if (event.key === "ArrowRight") {
          setCurrentImage(currentImage - 1);
        } else if (event.key === "ArrowLeft") {
          setCurrentImage(currentImage + 1);
        }
      }
    }
  );

  if (addButton) {
    addButton.addEventListener(
      "click",
      addProductToCart
    );
  }

  updateCartCount();
})();
</script>`;
}

/* ---------- ساخت صفحات مستقل محصولات ---------- */

function buildStaticProductPages(layoutParts, products) {
  const templatePath = path.join(ROOT, 'product.html');

  if (!fs.existsSync(templatePath)) {
    throw new Error('فایل product.html پیدا نشد.');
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

    const imageUrls = getProductImages(product)
      .map(img => new URL(img, `${SITE_URL}/`).href);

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
      imageUrls,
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

    /*
      هدر و فوتر استاندارد از layout تزریق می‌شود تا
      هدر/فوتر قدیمی داخل قالب (با کلاس‌های بدون استایل)
      هرگز در صفحات محصول نماند.
    */
    html = replaceHeaderFooter(
      html,
      layoutParts.headerInner,
      layoutParts.footerInner
    );

    /*
      جایگزینی اسکریپت محصول با نشانگر اختصاصی
      به‌جای regex تگ script.js — پایدارتر است.
      اگر نشانگر نبود، خطای واضح می‌دهد.
    */
    if (!html.includes('<!-- PRODUCT_SCRIPT_SLOT -->')) {
      throw new Error(
        `نشانگر <!-- PRODUCT_SCRIPT_SLOT --> در product.html پیدا نشد. آن را بعد از تگ script.js در قالب بگذارید.`
      );
    }

    const interactionScript =
      createInteractionScript(product);

    html = html.replace(
      '<!-- PRODUCT_SCRIPT_SLOT -->',
      interactionScript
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

/* ---------- گرید استاتیک محصولات در shop.html ---------- */

/*
  چرا: shop.html لیست محصولات را فقط با JS از products.json
  می‌سازد؛ یعنی خزنده و کاربر بدون جاوااسکریپت هیچ لینکی
  به صفحات product-N.html نمی‌بیند. این تابع همان کارت‌ها
  را به‌صورت HTML استاتیک داخل ظرف #productGrid درج می‌کند.
  script.js بعد از لود، همان ظرف را رندر داینامیک می‌کند و
  محتوای استاتیک جای خود می‌دهد — برای گوگل همیشه هست.

  چون build روی خود فایل‌ها اجرا می‌شود، هر بار اول بلاک
  قبلی حذف و نسخه تازه (مطابق products.json روز) درج می‌شود.
*/
const SHOP_GRID_START = '<!-- STATIC_PRODUCTS:START -->';
const SHOP_GRID_END = '<!-- STATIC_PRODUCTS:END -->';

function buildShopStaticGrid(products) {
  const shopPath = path.join(ROOT, 'shop.html');

  if (!fs.existsSync(shopPath)) {
    console.log('! shop.html پیدا نشد؛ گرید استاتیک درج نشد.');
    return;
  }

  let shop = fs.readFileSync(shopPath, 'utf8');

  // حذف بلاک قبلی (اگر از build قبلی مانده)
  const previousBlock = new RegExp(
    `${SHOP_GRID_START}[\\s\\S]*?${SHOP_GRID_END}\\s*`,
    'g'
  );
  shop = shop.replace(previousBlock, '');

  const cards = products.map(product => {
    const id = Number(product.id);
    const name = escapeHTML(product.name);
    const images = getProductImages(product);
    const image = escapeHTML(images[0] || '');
    const category = escapeHTML(product.category || '');
    const price = Number(product.price) || 0;

    const priceText = price > 0
      ? `${formatPrice(price)} تومان`
      : 'استعلام قیمت';

    const imageTag = image
      ? `<img src="${image}" alt="${name}" loading="lazy" decoding="async">`
      : '';

    const categoryTag = category
      ? `<span class="product-card-cat">${category}</span>`
      : '';

    return `
      <a class="product-card" href="product-${id}.html">
        ${imageTag}
        <div class="product-card-body">
          ${categoryTag}
          <h3>${name}</h3>
          <div class="product-card-price">${priceText}</div>
        </div>
      </a>`;
  }).join('\n');

  const block =
    `${SHOP_GRID_START}
<div class="products-grid static-products">
${cards}
</div>
${SHOP_GRID_END}
`;

  // درج داخل ظرف #productGrid (اگر وجود داشته باشد)
  const gridMatch = /<div\b(?=[^>]*\bid=["']productGrid["'])[^>]*>/i.exec(shop);

  if (gridMatch) {
    const insertAt = gridMatch.index + gridMatch[0].length;
    shop =
      shop.slice(0, insertAt) +
      '\n' + block +
      shop.slice(insertAt);

    console.log('✓ Static grid: shop.html (داخل #productGrid)');
  } else {
    console.log(
      '! ظرف #productGrid در shop.html پیدا نشد؛ گرید استاتیک درج نشد.'
    );
    fs.writeFileSync(shopPath, shop, 'utf8');
    return;
  }

  fs.writeFileSync(shopPath, shop, 'utf8');
}

/* ---------- به‌روزرسانی خودکار نقشه سایت ---------- */

/*
  نقشه سایت از خود فایل‌های مخزن ساخته می‌شود، نه از
  نسخه قبلی sitemap — پس هیچ صفحه‌ای از قلم نمی‌افتد و
  صفحه حذف‌شده از sitemap هم حذف می‌شود.
*/

function updateSitemap(products) {
  const sitemapPath = path.join(ROOT, 'sitemap.xml');

  const pageFiles = fs.readdirSync(ROOT)
    .filter(file =>
      file.endsWith('.html') &&
      !SKIP.has(file) &&
      !/^product-\d+\.html$/i.test(file) &&
      !/[\u0600-\u06FF]/.test(file)
    )
    .sort()
    .map(file => `${SITE_URL}/${file}`);

  const seenIds = new Set();

  const productUrls = products.map(product => {
    const id = Number(product.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new Error(
        `شناسه نامعتبر در نقشه سایت: ${product.id}`
      );
    }

    if (seenIds.has(id)) {
      throw new Error(
        `شناسه تکراری در نقشه سایت: ${product.id}`
      );
    }

    seenIds.add(id);

    return `${SITE_URL}/product-${id}.html`;
  });

  const urls = [...pageFiles, ...productUrls]
    .map(loc =>
      `  <url>\n    <loc>${loc}</loc>\n    <changefreq>monthly</changefreq>\n  </url>`
    )
    .join('\n');

  const output =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls +
    '\n</urlset>\n';

  fs.writeFileSync(
    sitemapPath,
    output,
    'utf8'
  );

  console.log(
    `✓ Sitemap: ${pageFiles.length} صفحه عمومی + ${productUrls.length} محصول`
  );
}

/* ---------- اجرای اصلی ---------- */

console.log('Building headers & footers...\n');

const layoutParts = loadLayoutParts();
const products = loadProducts();

getHtmlFiles(ROOT).forEach(filePath => {
  inject(
    filePath,
    layoutParts.headerInner,
    layoutParts.footerInner
  );
});

console.log('\nBuilding independent product pages...\n');

buildStaticProductPages(layoutParts, products);

console.log('\nUpdating shop static grid...\n');

buildShopStaticGrid(products);

console.log('\nUpdating sitemap...\n');

updateSitemap(products);

console.log('\nBuild completed successfully.');
