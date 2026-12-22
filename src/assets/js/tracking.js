(function () {
  'use strict';

  var config = window.__TRACKING_CONFIG__ || {};
  var conversionId = typeof config.conversionId === 'string' ? config.conversionId.trim() : '';
  var labels = config.labels && typeof config.labels === 'object' ? config.labels : {};
  var lastTrackedAt = {};
  var DEBOUNCE_MS = 2000;

  function ensureGtagInitialized() {
    if (!conversionId || conversionId.indexOf('AW-') !== 0) {
      return false;
    }

    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function () {
        window.dataLayer.push(arguments);
      };
    }

    var existingScript = document.querySelector(
      'script[src*="googletagmanager.com/gtag/js?id=' + conversionId + '"]'
    );
    if (!existingScript) {
      var script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(conversionId);
      document.head.appendChild(script);
      window.gtag('js', new Date());
      window.gtag('config', conversionId);
    }

    return true;
  }

  function resolveLabel(type) {
    if (type === 'form_whatsapp') {
      var formLabel = typeof labels.form_whatsapp === 'string' ? labels.form_whatsapp.trim() : '';
      if (formLabel) return formLabel;
      return typeof labels.whatsapp === 'string' ? labels.whatsapp.trim() : '';
    }
    return typeof labels[type] === 'string' ? labels[type].trim() : '';
  }

  window.trackGoogleConversion = function (type) {
    if (type !== 'call' && type !== 'whatsapp' && type !== 'form_whatsapp') {
      return false;
    }

    if (!conversionId || conversionId.indexOf('AW-') !== 0) {
      return false;
    }

    var label = resolveLabel(type);
    if (!label) {
      return false;
    }

    var now = Date.now();
    if (lastTrackedAt[type] && now - lastTrackedAt[type] < DEBOUNCE_MS) {
      return false;
    }
    lastTrackedAt[type] = now;

    if (!ensureGtagInitialized()) {
      return false;
    }

    window.gtag('event', 'conversion', {
      send_to: conversionId + '/' + label,
      transport_type: 'beacon'
    });

    return true;
  };

  document.addEventListener(
    'click',
    function (event) {
      if (!event.target || typeof event.target.closest !== 'function') return;
      var link = event.target.closest('a');
      if (!link) return;

      // استثناء المطور الصارم قبل أي فحص آخر
      if (
        link.getAttribute('data-no-track') === 'true' ||
        link.hasAttribute('data-no-track') ||
        link.closest('[data-no-track="true"]')
      ) {
        return;
      }

      // استثناء الأرقام المحظورة ديناميكياً من الإعدادات المركزية
      var rawHref = (link.getAttribute('href') || link.href || '').trim();
      if (!rawHref) return;
      var lowerHref = rawHref.toLowerCase();
      var cleanNumbers = rawHref.replace(/\D/g, '');
      var excluded =
        window.__TRACKING_CONFIG__ && Array.isArray(window.__TRACKING_CONFIG__.excludedPhones)
          ? window.__TRACKING_CONFIG__.excludedPhones
          : [];
      if (
        excluded.some(function (num) {
          return num && cleanNumbers.indexOf(String(num).replace(/\D/g, '')) !== -1;
        })
      ) {
        return;
      }

      // معالجة تحويلات اتصال العميل
      if (lowerHref.indexOf('tel:') === 0) {
        window.trackGoogleConversion('call');
        return;
      }

      // معالجة تحويلات واتساب العميل
      if (
        lowerHref.indexOf('wa.me') !== -1 ||
        lowerHref.indexOf('api.whatsapp.com') !== -1 ||
        lowerHref.indexOf('whatsapp.com/send') !== -1 ||
        lowerHref.indexOf('whatsapp://') === 0
      ) {
        window.trackGoogleConversion('whatsapp');
        return;
      }
    },
    { capture: true, passive: true }
  );
})();
