#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const IMAGES_SRC_DIR = path.join(ROOT_DIR, 'images');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const CONFIG_PATH = path.join(SRC_DIR, 'data', 'site-config.json');
const CSS_PATH = path.join(SRC_DIR, 'assets', 'css', 'styles.css');
const TRACKING_JS_PATH = path.join(SRC_DIR, 'assets', 'js', 'tracking.js');
const SITE_JS_PATH = path.join(SRC_DIR, 'assets', 'js', 'site.js');
const LAYOUT_PATH = path.join(SRC_DIR, 'templates', 'layout.html');
const PAGES_DIR = path.join(SRC_DIR, 'templates', 'pages');

function readFileUtf8(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function cleanDir(dirPath) {
  if (fs.existsSync(dirPath)) {
    fs.rmSync(dirPath, { recursive: true, force: true });
  }
  ensureDir(dirPath);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function encodeAssetPath(relativePath) {
  const clean = String(relativePath).replace(/^\/+/, '');
  return '/' + encodeURI(clean);
}

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>+~])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) {
    return 0;
  }
  ensureDir(dest);
  let count = 0;
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      count += copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      count += 1;
    }
  }
  return count;
}

function copyOgImageToDistRoot(ogFileName) {
  if (!ogFileName) {
    console.warn('[WARN] No OG image defined in site-config.json');
    return;
  }
  const ext = path.extname(ogFileName).toLowerCase();
  if (!['.jpg', '.jpeg', '.png'].includes(ext)) {
    console.warn(`[WARN] OG image "${ogFileName}" should be jpg, jpeg, or png for WhatsApp compatibility.`);
  }
  const rootCandidate = path.join(ROOT_DIR, ogFileName);
  const imagesCandidate = path.join(IMAGES_SRC_DIR, ogFileName);
  const destRoot = path.join(DIST_DIR, ogFileName);

  if (fs.existsSync(rootCandidate)) {
    fs.copyFileSync(rootCandidate, destRoot);
  } else if (fs.existsSync(imagesCandidate)) {
    fs.copyFileSync(imagesCandidate, destRoot);
  } else {
    console.warn(`[WARN] OG image "${ogFileName}" was not found in project root or images/ folder.`);
  }
}

function checkImageExists(fileName) {
  if (!fileName) return;
  const inImages = path.join(IMAGES_SRC_DIR, fileName);
  const inRoot = path.join(ROOT_DIR, fileName);
  if (!fs.existsSync(inImages) && !fs.existsSync(inRoot)) {
    console.warn(`[WARN] Referenced image missing on disk: ${fileName}`);
  }
}

function buildWhatsappUrl(number, message) {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

function renderTemplate(template, replacements) {
  let output = template;
  for (const [key, value] of Object.entries(replacements)) {
    const token = `{{${key}}}`;
    output = output.split(token).join(value != null ? String(value) : '');
  }
  return output;
}

function generateServiceCardsHtml(config) {
  return config.services
    .map((service) => {
      const imgUrl = encodeAssetPath(`images/${service.heroImage}`);
      const serviceUrl = `/${service.slug}/`;
      const waServiceHref = buildWhatsappUrl(
        config.contact.whatsappNumber,
        `${config.contact.whatsappDefaultMessage}${service.shortTitle}`
      );
      return `
      <article class="service-card">
        <a href="${serviceUrl}" class="service-card-media" aria-label="${escapeHtml(service.title)}">
          <img
            src="${imgUrl}"
            alt="${escapeHtml(service.title)} في ${escapeHtml(config.business.city)}"
            width="640"
            height="420"
            loading="lazy"
            decoding="async"
          />
        </a>
        <div class="service-card-body">
          <h3 class="service-card-title">
            <a href="${serviceUrl}">${escapeHtml(service.title)}</a>
          </h3>
          <p class="service-card-desc">${escapeHtml(service.summary)}</p>
          <div class="service-card-actions">
            <a href="${serviceUrl}" class="btn btn-outline-dark btn-sm">تفاصيل الخدمة</a>
            <a href="${waServiceHref}" class="btn btn-whatsapp btn-sm" target="_blank" rel="noopener noreferrer">طلب واتساب</a>
          </div>
        </div>
      </article>`;
    })
    .join('\n');
}

function generateFeaturesGridHtml(config) {
  return config.business.features
    .map((feat, index) => {
      const num = String(index + 1).padStart(2, '0');
      return `
      <div class="feature-card">
        <span class="feature-index" aria-hidden="true">${num}</span>
        <h3 class="feature-title">${escapeHtml(feat.title)}</h3>
        <p class="feature-desc">${escapeHtml(feat.description)}</p>
      </div>`;
    })
    .join('\n');
}

function generateWhatsappFormHtml(config, options = {}) {
  const preselectedService = options.preselectedService || '';
  const formId = options.formId || 'quick-whatsapp-form';
  const heading = options.heading || 'اطلب معاينة مجانية أو عرض سعر سريع عبر واتساب';
  const subheading = options.subheading || 'أدخل بياناتك المختصرة وسيتوجه طلبك مباشرة إلى واتساب الفريق المختص في الرياض.';

  const serviceOptions = config.services
    .map((s) => {
      const selected = s.shortTitle === preselectedService || s.title === preselectedService ? ' selected' : '';
      return `<option value="${escapeHtml(s.shortTitle)}"${selected}>${escapeHtml(s.shortTitle)}</option>`;
    })
    .join('\n');

  return `
  <div class="wa-form-box">
    <div class="wa-form-header">
      <h2 class="wa-form-title">${escapeHtml(heading)}</h2>
      <p class="wa-form-subtitle">${escapeHtml(subheading)}</p>
    </div>
    <form id="${escapeHtml(formId)}" class="wa-form-grid" data-whatsapp-form="true" novalidate>
      <div class="form-field">
        <label for="${escapeHtml(formId)}-name">الاسم الكريم</label>
        <input
          id="${escapeHtml(formId)}-name"
          name="name"
          type="text"
          autocomplete="name"
          placeholder="مثال: أبو عبدالله"
          required
          minlength="2"
        />
      </div>
      <div class="form-field">
        <label for="${escapeHtml(formId)}-phone">رقم الجوال</label>
        <input
          id="${escapeHtml(formId)}-phone"
          name="phone"
          type="tel"
          inputmode="tel"
          autocomplete="tel"
          placeholder="05XXXXXXXX"
          required
          minlength="9"
        />
      </div>
      <div class="form-field">
        <label for="${escapeHtml(formId)}-service">الخدمة المطلوبة</label>
        <select id="${escapeHtml(formId)}-service" name="service" required>
          <option value="">اختر الخدمة المطلوبة</option>
          ${serviceOptions}
        </select>
      </div>
      <div class="form-field">
        <label for="${escapeHtml(formId)}-district">الحي في الرياض</label>
        <input
          id="${escapeHtml(formId)}-district"
          name="district"
          type="text"
          placeholder="مثال: حي النرجس / شمال الرياض"
          required
          minlength="2"
        />
      </div>
      <div class="form-field form-field-full">
        <label for="${escapeHtml(formId)}-notes">تفاصيل إضافية (اختياري)</label>
        <input
          id="${escapeHtml(formId)}-notes"
          name="notes"
          type="text"
          placeholder="المساحة التقريبية أو نوع التشطيب المطلوب"
        />
      </div>
      <div class="form-submit-wrap">
        <button type="submit" class="btn btn-whatsapp btn-lg btn-block">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969s-4.453-10-9.969-10zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.531.078-1.203.109-1.938-.125-.453-.141-1.031-.344-1.766-.656-3.094-1.344-5.109-4.484-5.266-4.688-.156-.203-1.25-1.672-1.25-3.188s.797-2.266 1.078-2.578c.281-.313.609-.391.813-.391.203 0 .406.016.594.016.188 0 .438-.078.688.531.25.609.859 2.109.938 2.266.078.156.125.344.016.547-.109.203-.156.344-.313.531-.156.188-.328.422-.469.563-.156.156-.313.328-.141.641.172.313.781 1.281 1.672 2.078 1.156 1.031 2.125 1.344 2.438 1.5.313.156.484.125.672-.078.188-.203.766-.891.969-1.203.203-.313.406-.25.688-.156.281.094 1.797.844 2.109 1 .313.156.516.234.594.359.078.125.078.734-.172 1.438z"/></svg>
          <span>إرسال الطلب عبر واتساب الآن</span>
        </button>
        <p class="wa-form-error" role="alert" hidden></p>
      </div>
    </form>
  </div>`;
}

function generateHomeGalleryPreviewHtml(config) {
  const featured = config.services.slice(0, 6).map((service) => {
    const firstImg = service.images[0];
    return `
      <figure class="gallery-card">
        <a href="/${service.slug}/" aria-label="عرض أعمال ${escapeHtml(service.shortTitle)}">
          <img
            src="${encodeAssetPath(`images/${firstImg}`)}"
            alt="نموذج تنفيذ ${escapeHtml(service.shortTitle)} في الرياض"
            width="600"
            height="450"
            loading="lazy"
            decoding="async"
          />
          <figcaption class="gallery-caption">${escapeHtml(service.shortTitle)}</figcaption>
        </a>
      </figure>`;
  });
  return featured.join('\n');
}

function generateNeighborhoodsHtml(config) {
  return config.business.neighborhoodsList
    .map((area) => `<li class="area-tag">${escapeHtml(area)}</li>`)
    .join('\n');
}

function generateFaqItemsHtml(faqs, limit = null) {
  const items = limit ? faqs.slice(0, limit) : faqs;
  return items
    .map((faq, idx) => {
      const openAttr = idx === 0 ? ' open' : '';
      return `
      <details class="faq-item"${openAttr}>
        <summary class="faq-question">${escapeHtml(faq.question)}</summary>
        <div class="faq-answer">
          <p>${escapeHtml(faq.answer)}</p>
        </div>
      </details>`;
    })
    .join('\n');
}

function generateNavLinks(config) {
  const links = [
    { href: '/', label: 'الرئيسية' },
    { href: '/gallery/', label: 'معرض الأعمال' },
    { href: '/about/', label: 'من نحن ومميزاتنا' },
    { href: '/faq/', label: 'الأسئلة الشائعة' },
    { href: '/contact/', label: 'اتصل بنا ومعاينة مجانية' }
  ];
  return links
    .map((item) => `<a href="${item.href}" class="nav-link">${escapeHtml(item.label)}</a>`)
    .join('\n');
}

function generateFooterServiceLinks(config) {
  return config.services
    .map((s) => `<li><a href="/${s.slug}/">${escapeHtml(s.shortTitle)}</a></li>`)
    .join('\n');
}

function generateFooterQuickLinks() {
  const links = [
    { href: '/', label: 'الرئيسية' },
    { href: '/gallery/', label: 'معرض الأعمال المصنف' },
    { href: '/about/', label: 'من نحن ومميزاتنا' },
    { href: '/contact/', label: 'اطلب معاينة مجانية' },
    { href: '/faq/', label: 'الأسئلة الشائعة' },
    { href: '/privacy-policy/', label: 'سياسة الخصوصية' },
    { href: '/terms/', label: 'الشروط والأحكام' }
  ];
  return links
    .map((l) => `<li><a href="${l.href}">${escapeHtml(l.label)}</a></li>`)
    .join('\n');
}

function buildLocalBusinessSchema(config, pageUrl) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'HomeAndConstructionBusiness',
    name: config.business.fullName,
    alternateName: config.business.shortName,
    description: config.business.description,
    url: pageUrl,
    telephone: config.contact.phoneInternational,
    image: `${config.domain}/${config.assets.ogImage}`,
    logo: `${config.domain}${encodeAssetPath(`images/${config.assets.logo}`)}`,
    areaServed: [
      {
        '@type': 'City',
        name: config.business.city
      },
      {
        '@type': 'Place',
        name: config.business.neighborhoodsText
      }
    ],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'خدمات الدهانات والديكورات والترميم في الرياض',
      itemListElement: config.services.map((s) => ({
        '@type': 'Offer',
        itemOffered: {
          '@type': 'Service',
          name: s.title,
          url: `${config.domain}/${s.slug}/`
        }
      }))
    }
  };
  return `<script type="application/ld+json">${JSON.stringify(schema)}</script>`;
}

function buildServiceSchema(config, service, pageUrl) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    serviceType: service.title,
    name: service.title,
    description: service.metaDescription,
    url: pageUrl,
    image: `${config.domain}${encodeAssetPath(`images/${service.heroImage}`)}`,
    provider: {
      '@type': 'HomeAndConstructionBusiness',
      name: config.business.fullName,
      telephone: config.contact.phoneInternational,
      url: config.domain
    },
    areaServed: {
      '@type': 'City',
      name: config.business.city
    }
  };
  return `<script type="application/ld+json">${JSON.stringify(schema)}</script>`;
}

function buildFaqSchema(faqs) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer
      }
    }))
  };
  return `<script type="application/ld+json">${JSON.stringify(schema)}</script>`;
}

function getGtagHeadSnippet(config) {
  const convId = (config.tracking && config.tracking.conversionId ? config.tracking.conversionId : '').trim();
  if (!convId || !convId.startsWith('AW-')) {
    return '';
  }
  return `<script async src="https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(convId)}"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', '${convId}');
  </script>`;
}

function getTrackingConfigJson(config) {
  const trackingPayload = {
    conversionId: (config.tracking.conversionId || '').trim(),
    labels: {
      call: (config.tracking.labels && config.tracking.labels.call ? config.tracking.labels.call : '').trim(),
      whatsapp: (config.tracking.labels && config.tracking.labels.whatsapp ? config.tracking.labels.whatsapp : '').trim(),
      form_whatsapp: (config.tracking.labels && config.tracking.labels.form_whatsapp ? config.tracking.labels.form_whatsapp : '').trim()
    },
    excludedPhones: Array.isArray(config.tracking.excludedPhones) ? config.tracking.excludedPhones : [],
    whatsappNumber: config.contact.whatsappNumber,
    whatsappDefaultMessage: config.contact.whatsappDefaultMessage,
    phone: config.contact.phone
  };
  return JSON.stringify(trackingPayload);
}

function writePage(relativeOutPath, htmlContent) {
  const fullPath = path.join(DIST_DIR, relativeOutPath);
  ensureDir(path.dirname(fullPath));
  fs.writeFileSync(fullPath, htmlContent, 'utf8');
}

function build() {
  const config = JSON.parse(readFileUtf8(CONFIG_PATH));
  const rawCss = readFileUtf8(CSS_PATH);
  const inlineCss = minifyCss(rawCss);
  const layoutTemplate = readFileUtf8(LAYOUT_PATH);

  cleanDir(DIST_DIR);

  // Copy images & assets
  const copiedImagesCount = copyDirRecursive(IMAGES_SRC_DIR, path.join(DIST_DIR, 'images'));
  ensureDir(path.join(DIST_DIR, 'assets', 'js'));
  fs.copyFileSync(TRACKING_JS_PATH, path.join(DIST_DIR, 'assets', 'js', 'tracking.js'));
  fs.copyFileSync(SITE_JS_PATH, path.join(DIST_DIR, 'assets', 'js', 'site.js'));

  // Copy OG image to dist/ root
  copyOgImageToDistRoot(config.assets.ogImage);

  // Validate referenced images
  checkImageExists(config.assets.logo);
  checkImageExists(config.assets.ogImage);
  checkImageExists(config.assets.homeHeroImage);
  for (const s of config.services) {
    checkImageExists(s.heroImage);
    for (const img of s.images) {
      checkImageExists(img);
    }
  }

  const baseWhatsappHref = buildWhatsappUrl(
    config.contact.whatsappNumber,
    `${config.contact.whatsappDefaultMessage}${config.business.specialty}`
  );
  const developerWhatsappHref = buildWhatsappUrl(
    config.developer.whatsappNumber,
    config.developer.whatsappMessage
  );
  const phoneHref = `tel:${config.contact.phone}`;
  const ogImageAbsoluteUrl = `${config.domain}/${config.assets.ogImage}`;
  const logoUrl = encodeAssetPath(`images/${config.assets.logo}`);
  const currentYear = String(new Date().getFullYear());
  const gtagHeadScript = getGtagHeadSnippet(config);
  const trackingConfigJson = getTrackingConfigJson(config);
  const navLinks = generateNavLinks(config);
  const footerServicesLinks = generateFooterServiceLinks(config);
  const footerQuickLinks = generateFooterQuickLinks();

  const sitemapUrls = [];

  function renderFullPage({
    outPath,
    urlPath,
    title,
    metaDescription,
    heroImage,
    mainContent,
    schemaJsonLd,
    robotsMeta = 'index, follow',
    includeInSitemap = true,
    priority = '0.8'
  }) {
    const canonicalUrl = urlPath === '/' ? `${config.domain}/` : `${config.domain}${urlPath}`;
    const heroBgUrl = encodeAssetPath(`images/${heroImage}`);

    const html = renderTemplate(layoutTemplate, {
      PAGE_TITLE: escapeHtml(title),
      META_DESCRIPTION: escapeHtml(metaDescription),
      CANONICAL_URL: canonicalUrl,
      OG_TITLE: escapeHtml(title),
      OG_DESCRIPTION: escapeHtml(metaDescription),
      OG_IMAGE_URL: ogImageAbsoluteUrl,
      OG_URL: canonicalUrl,
      HERO_BG_URL: heroBgUrl,
      ROBOTS_META: robotsMeta,
      GTAG_HEAD_SCRIPT: gtagHeadScript,
      INLINE_CSS: inlineCss,
      SCHEMA_JSON_LD: schemaJsonLd || '',
      SITE_SHORT_NAME: escapeHtml(config.business.shortName),
      SITE_FULL_NAME: escapeHtml(config.business.fullName),
      LOGO_URL: logoUrl,
      PHONE_DISPLAY: escapeHtml(config.contact.phone),
      PHONE_HREF: phoneHref,
      WHATSAPP_HREF: baseWhatsappHref,
      CITY: escapeHtml(config.business.city),
      NEIGHBORHOODS: escapeHtml(config.business.neighborhoodsText),
      WARRANTY: escapeHtml(config.business.warranty),
      NAV_LINKS: navLinks,
      MOBILE_NAV_LINKS: navLinks,
      MAIN_CONTENT: mainContent,
      FOOTER_SERVICES_LINKS: footerServicesLinks,
      FOOTER_QUICK_LINKS: footerQuickLinks,
      FOOTER_DESCRIPTION: escapeHtml(config.business.description),
      CURRENT_YEAR: currentYear,
      DEVELOPER_NAME: escapeHtml(config.developer.name),
      DEVELOPER_WHATSAPP_HREF: developerWhatsappHref,
      TRACKING_CONFIG_JSON: trackingConfigJson
    });

    writePage(outPath, html);
    if (includeInSitemap) {
      sitemapUrls.push({ loc: canonicalUrl, priority });
    }
  }

  // 1. Home Page
  const homeTemplate = readFileUtf8(path.join(PAGES_DIR, 'home.html'));
  const homeMain = renderTemplate(homeTemplate, {
    HERO_BG_URL: encodeAssetPath(`images/${config.assets.homeHeroImage}`),
    SITE_FULL_NAME: escapeHtml(config.business.fullName),
    SITE_SHORT_NAME: escapeHtml(config.business.shortName),
    BUSINESS_DESCRIPTION: escapeHtml(config.business.description),
    CITY: escapeHtml(config.business.city),
    NEIGHBORHOODS: escapeHtml(config.business.neighborhoodsText),
    WARRANTY: escapeHtml(config.business.warranty),
    PHONE_DISPLAY: escapeHtml(config.contact.phone),
    PHONE_HREF: phoneHref,
    WHATSAPP_HREF: baseWhatsappHref,
    WHATSAPP_FORM_HTML: generateWhatsappFormHtml(config, { formId: 'home-whatsapp-form' }),
    SERVICES_CARDS_HTML: generateServiceCardsHtml(config),
    FEATURES_GRID_HTML: generateFeaturesGridHtml(config),
    GALLERY_PREVIEW_HTML: generateHomeGalleryPreviewHtml(config),
    NEIGHBORHOODS_LIST_HTML: generateNeighborhoodsHtml(config),
    FAQ_PREVIEW_HTML: generateFaqItemsHtml(config.faqs, 4)
  });

  renderFullPage({
    outPath: 'index.html',
    urlPath: '/',
    title: `${config.business.fullName} | ${config.business.shortName}`,
    metaDescription: config.business.description,
    heroImage: config.assets.homeHeroImage,
    mainContent: homeMain,
    schemaJsonLd: buildLocalBusinessSchema(config, `${config.domain}/`),
    priority: '1.0'
  });

  // 2. Service Landing Pages
  const serviceTemplate = readFileUtf8(path.join(PAGES_DIR, 'service.html'));
  for (const service of config.services) {
    const waServiceHref = buildWhatsappUrl(
      config.contact.whatsappNumber,
      `${config.contact.whatsappDefaultMessage}${service.shortTitle}`
    );
    const serviceSpecsHtml = service.details
      .map((d) => `<li>${escapeHtml(d)}</li>`)
      .join('\n');

    const serviceGalleryHtml = service.images
      .map((imgName, idx) => `
        <figure class="gallery-card">
          <img
            src="${encodeAssetPath(`images/${imgName}`)}"
            alt="${escapeHtml(service.shortTitle)} في ${escapeHtml(config.business.city)} - عمل رقم ${idx + 1}"
            width="600"
            height="450"
            loading="lazy"
            decoding="async"
          />
        </figure>`)
      .join('\n');

    const relatedServicesHtml = config.services
      .filter((other) => other.slug !== service.slug)
      .slice(0, 4)
      .map((other) => `
        <a href="/${other.slug}/" class="related-service-link">
          <span class="related-service-title">${escapeHtml(other.shortTitle)}</span>
          <span class="related-service-arrow" aria-hidden="true">←</span>
        </a>`)
      .join('\n');

    const serviceMain = renderTemplate(serviceTemplate, {
      HERO_BG_URL: encodeAssetPath(`images/${service.heroImage}`),
      SERVICE_TITLE: escapeHtml(service.title),
      SERVICE_SHORT_TITLE: escapeHtml(service.shortTitle),
      SERVICE_SUMMARY: escapeHtml(service.summary),
      CITY: escapeHtml(config.business.city),
      NEIGHBORHOODS: escapeHtml(config.business.neighborhoodsText),
      WARRANTY: escapeHtml(config.business.warranty),
      PHONE_DISPLAY: escapeHtml(config.contact.phone),
      PHONE_HREF: phoneHref,
      SERVICE_WHATSAPP_HREF: waServiceHref,
      WHATSAPP_FORM_HTML: generateWhatsappFormHtml(config, {
        formId: `service-form-${service.slug}`,
        preselectedService: service.shortTitle,
        heading: `اطلب خدمة ${service.shortTitle} الآن`,
        subheading: 'معاينة مجانية في الرياض وضمان تنفيذ وتركيب — أرسل طلبك عبر واتساب مباشرة.'
      }),
      SERVICE_SPECS_HTML: serviceSpecsHtml,
      SERVICE_GALLERY_HTML: serviceGalleryHtml,
      RELATED_SERVICES_HTML: relatedServicesHtml,
      NEIGHBORHOODS_LIST_HTML: generateNeighborhoodsHtml(config)
    });

    const pageUrl = `${config.domain}/${service.slug}/`;
    renderFullPage({
      outPath: path.join(service.slug, 'index.html'),
      urlPath: `/${service.slug}/`,
      title: service.metaTitle,
      metaDescription: service.metaDescription,
      heroImage: service.heroImage,
      mainContent: serviceMain,
      schemaJsonLd: buildServiceSchema(config, service, pageUrl),
      priority: '0.9'
    });
  }

  // 3. Gallery Page
  const galleryTemplate = readFileUtf8(path.join(PAGES_DIR, 'gallery.html'));
  const galleryFilterButtons = [
    `<button type="button" class="filter-btn is-active" data-filter="all">جميع الأعمال</button>`,
    ...config.services.map(
      (s) => `<button type="button" class="filter-btn" data-filter="${escapeHtml(s.slug)}">${escapeHtml(s.shortTitle)}</button>`
    )
  ].join('\n');

  const galleryItemsHtml = config.services
    .flatMap((s) =>
      s.images.map(
        (imgName, idx) => `
        <figure class="gallery-card" data-category="${escapeHtml(s.slug)}">
          <img
            src="${encodeAssetPath(`images/${imgName}`)}"
            alt="${escapeHtml(s.shortTitle)} في ${escapeHtml(config.business.city)} - نموذج ${idx + 1}"
            width="600"
            height="450"
            loading="lazy"
            decoding="async"
          />
          <figcaption class="gallery-caption">
            <a href="/${s.slug}/">${escapeHtml(s.shortTitle)}</a>
          </figcaption>
        </figure>`
      )
    )
    .join('\n');

  const galleryMain = renderTemplate(galleryTemplate, {
    HERO_BG_URL: encodeAssetPath(`images/${config.assets.galleryHeroImage}`),
    SITE_SHORT_NAME: escapeHtml(config.business.shortName),
    CITY: escapeHtml(config.business.city),
    PHONE_DISPLAY: escapeHtml(config.contact.phone),
    PHONE_HREF: phoneHref,
    WHATSAPP_HREF: baseWhatsappHref,
    GALLERY_FILTER_BUTTONS_HTML: galleryFilterButtons,
    GALLERY_ITEMS_HTML: galleryItemsHtml
  });

  renderFullPage({
    outPath: path.join('gallery', 'index.html'),
    urlPath: '/gallery/',
    title: `معرض الأعمال المصنف في الرياض | ${config.business.shortName}`,
    metaDescription: `شاهد نماذج أعمالنا الفعلية في الدهانات الداخلية والخارجية والأبواب وإيبوكسي الأرضيات والجبس بورد والديكورات والترميم في الرياض.`,
    heroImage: config.assets.galleryHeroImage,
    mainContent: galleryMain,
    schemaJsonLd: buildLocalBusinessSchema(config, `${config.domain}/gallery/`),
    priority: '0.8'
  });

  // 4. About Page
  const aboutTemplate = readFileUtf8(path.join(PAGES_DIR, 'about.html'));
  const aboutMain = renderTemplate(aboutTemplate, {
    HERO_BG_URL: encodeAssetPath(`images/${config.assets.aboutHeroImage}`),
    SITE_FULL_NAME: escapeHtml(config.business.fullName),
    SITE_SHORT_NAME: escapeHtml(config.business.shortName),
    BUSINESS_DESCRIPTION: escapeHtml(config.business.description),
    CITY: escapeHtml(config.business.city),
    NEIGHBORHOODS: escapeHtml(config.business.neighborhoodsText),
    WARRANTY: escapeHtml(config.business.warranty),
    PHONE_DISPLAY: escapeHtml(config.contact.phone),
    PHONE_HREF: phoneHref,
    WHATSAPP_HREF: baseWhatsappHref,
    FEATURES_GRID_HTML: generateFeaturesGridHtml(config),
    NEIGHBORHOODS_LIST_HTML: generateNeighborhoodsHtml(config)
  });

  renderFullPage({
    outPath: path.join('about', 'index.html'),
    urlPath: '/about/',
    title: `من نحن ومميزاتنا | ${config.business.shortName}`,
    metaDescription: `تعرف على ${config.business.fullName} ومميزاتنا في التنفيذ السريع وجودة المواد وضمان التنفيذ والتركيب والمعاينة المجانية في الرياض.`,
    heroImage: config.assets.aboutHeroImage,
    mainContent: aboutMain,
    schemaJsonLd: buildLocalBusinessSchema(config, `${config.domain}/about/`),
    priority: '0.7'
  });

  // 5. Contact Page
  const contactTemplate = readFileUtf8(path.join(PAGES_DIR, 'contact.html'));
  const contactMain = renderTemplate(contactTemplate, {
    HERO_BG_URL: encodeAssetPath(`images/${config.assets.contactHeroImage}`),
    SITE_FULL_NAME: escapeHtml(config.business.fullName),
    CITY: escapeHtml(config.business.city),
    NEIGHBORHOODS: escapeHtml(config.business.neighborhoodsText),
    WARRANTY: escapeHtml(config.business.warranty),
    PHONE_DISPLAY: escapeHtml(config.contact.phone),
    PHONE_HREF: phoneHref,
    WHATSAPP_HREF: baseWhatsappHref,
    WHATSAPP_FORM_HTML: generateWhatsappFormHtml(config, {
      formId: 'contact-whatsapp-form',
      heading: 'نموذج طلب المعاينة المجانية وعرض السعر',
      subheading: 'أكمل البيانات التالية لإرسال طلبك مباشرة إلى واتساب فريق العمل في الرياض.'
    }),
    NEIGHBORHOODS_LIST_HTML: generateNeighborhoodsHtml(config)
  });

  renderFullPage({
    outPath: path.join('contact', 'index.html'),
    urlPath: '/contact/',
    title: `اتصل بنا واطلب معاينة مجانية في الرياض | ${config.business.shortName}`,
    metaDescription: `تواصل الآن مع ${config.business.shortName} على الرقم ${config.contact.phone} أو عبر الواتساب لطلب معاينة مجانية في كل أحياء الرياض وشمال الرياض.`,
    heroImage: config.assets.contactHeroImage,
    mainContent: contactMain,
    schemaJsonLd: buildLocalBusinessSchema(config, `${config.domain}/contact/`),
    priority: '0.8'
  });

  // 6. FAQ Page
  const faqTemplate = readFileUtf8(path.join(PAGES_DIR, 'faq.html'));
  const faqMain = renderTemplate(faqTemplate, {
    HERO_BG_URL: encodeAssetPath(`images/${config.assets.faqHeroImage}`),
    SITE_SHORT_NAME: escapeHtml(config.business.shortName),
    CITY: escapeHtml(config.business.city),
    PHONE_DISPLAY: escapeHtml(config.contact.phone),
    PHONE_HREF: phoneHref,
    WHATSAPP_HREF: baseWhatsappHref,
    FAQ_ITEMS_HTML: generateFaqItemsHtml(config.faqs)
  });

  renderFullPage({
    outPath: path.join('faq', 'index.html'),
    urlPath: '/faq/',
    title: `الأسئلة الشائعة | ${config.business.shortName}`,
    metaDescription: `إجابات واضحة حول المعاينة المجانية وضمان التنفيذ والتركيب وتنفيذ الدهانات والديكورات والترميم في الرياض.`,
    heroImage: config.assets.faqHeroImage,
    mainContent: faqMain,
    schemaJsonLd: buildFaqSchema(config.faqs),
    priority: '0.7'
  });

  // 7. Privacy Policy Page
  const privacyTemplate = readFileUtf8(path.join(PAGES_DIR, 'privacy-policy.html'));
  const privacyMain = renderTemplate(privacyTemplate, {
    HERO_BG_URL: encodeAssetPath(`images/${config.assets.legalHeroImage}`),
    SITE_FULL_NAME: escapeHtml(config.business.fullName),
    SITE_SHORT_NAME: escapeHtml(config.business.shortName),
    DOMAIN: config.domain,
    PHONE_DISPLAY: escapeHtml(config.contact.phone),
    PHONE_HREF: phoneHref,
    WHATSAPP_HREF: baseWhatsappHref
  });

  renderFullPage({
    outPath: path.join('privacy-policy', 'index.html'),
    urlPath: '/privacy-policy/',
    title: `سياسة الخصوصية | ${config.business.shortName}`,
    metaDescription: `سياسة الخصوصية وحماية البيانات الخاصة بموقع ${config.business.fullName}.`,
    heroImage: config.assets.legalHeroImage,
    mainContent: privacyMain,
    priority: '0.3'
  });

  // 8. Terms Page
  const termsTemplate = readFileUtf8(path.join(PAGES_DIR, 'terms.html'));
  const termsMain = renderTemplate(termsTemplate, {
    HERO_BG_URL: encodeAssetPath(`images/${config.assets.legalHeroImage}`),
    SITE_FULL_NAME: escapeHtml(config.business.fullName),
    SITE_SHORT_NAME: escapeHtml(config.business.shortName),
    WARRANTY: escapeHtml(config.business.warranty),
    CITY: escapeHtml(config.business.city),
    PHONE_DISPLAY: escapeHtml(config.contact.phone),
    PHONE_HREF: phoneHref,
    WHATSAPP_HREF: baseWhatsappHref
  });

  renderFullPage({
    outPath: path.join('terms', 'index.html'),
    urlPath: '/terms/',
    title: `الشروط والأحكام | ${config.business.shortName}`,
    metaDescription: `الشروط والأحكام المنظمة لتقديم خدمات الدهانات والديكورات والترميم والمعاينة المجانية في ${config.business.city}.`,
    heroImage: config.assets.legalHeroImage,
    mainContent: termsMain,
    priority: '0.3'
  });

  // 9. 404 Page (root of dist/ and excluded from sitemap)
  const notFoundTemplate = readFileUtf8(path.join(PAGES_DIR, '404.html'));
  const notFoundMain = renderTemplate(notFoundTemplate, {
    HERO_BG_URL: encodeAssetPath(`images/${config.assets.homeHeroImage}`),
    PHONE_DISPLAY: escapeHtml(config.contact.phone),
    PHONE_HREF: phoneHref,
    WHATSAPP_HREF: baseWhatsappHref
  });

  renderFullPage({
    outPath: '404.html',
    urlPath: '/404.html',
    title: `الصفحة غير موجودة | ${config.business.shortName}`,
    metaDescription: `عذراً، الصفحة المطلوبة غير موجودة. يمكنك العودة للرئيسية أو التواصل معنا مباشرة في الرياض.`,
    heroImage: config.assets.homeHeroImage,
    mainContent: notFoundMain,
    robotsMeta: 'noindex, nofollow',
    includeInSitemap: false
  });

  // Generate sitemap.xml (excluding 404.html)
  const lastMod = new Date().toISOString().split('T')[0];
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    (entry) => `  <url>
    <loc>${entry.loc}</loc>
    <lastmod>${lastMod}</lastmod>
    <priority>${entry.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
  writePage('sitemap.xml', sitemapXml);

  // Generate robots.txt
  const robotsTxt = `User-agent: *
Allow: /

Sitemap: ${config.domain}/sitemap.xml
`;
  writePage('robots.txt', robotsTxt);

  // Generate _redirects for Cloudflare Pages
  const redirectsRules = [
    '/index.html / 301',
    '/gallery.html /gallery/ 301',
    '/about.html /about/ 301',
    '/contact.html /contact/ 301',
    '/faq.html /faq/ 301',
    '/privacy-policy.html /privacy-policy/ 301',
    '/terms.html /terms/ 301',
    ...config.services.map((s) => `/${s.slug}.html /${s.slug}/ 301`)
  ].join('\n');
  writePage('_redirects', `${redirectsRules}\n`);

  // Generate _headers for Cloudflare Pages Edge Caching & Security
  const headersContent = `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin

/images/*
  Cache-Control: public, max-age=31536000, immutable

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/*.jpeg
  Cache-Control: public, max-age=31536000, immutable

/*.webp
  Cache-Control: public, max-age=31536000, immutable

/sitemap.xml
  Cache-Control: public, max-age=3600

/robots.txt
  Cache-Control: public, max-age=3600
`;
  writePage('_headers', headersContent);

  console.log(`[BUILD] Completed successfully.`);
  console.log(`[BUILD] Generated ${sitemapUrls.length} indexed pages + 404.html`);
  console.log(`[BUILD] Copied ${copiedImagesCount} image files from images/`);
}

build();
