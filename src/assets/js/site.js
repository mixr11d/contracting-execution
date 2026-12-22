(function () {
  'use strict';

  function initMobileMenu() {
    var toggleBtn = document.getElementById('mobile-menu-toggle');
    var drawer = document.getElementById('mobile-drawer');
    if (!toggleBtn || !drawer) return;

    function setOpen(isOpen) {
      drawer.hidden = !isOpen;
      toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }

    toggleBtn.addEventListener('click', function () {
      var isCurrentlyOpen = toggleBtn.getAttribute('aria-expanded') === 'true';
      setOpen(!isCurrentlyOpen);
    });

    drawer.addEventListener('click', function (event) {
      if (event.target && event.target.closest('a')) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && toggleBtn.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggleBtn.focus();
      }
    });
  }

  function initScrollTop() {
    var btn = document.getElementById('scroll-top-btn');
    if (!btn) return;

    function updateVisibility() {
      if (window.scrollY > 350) {
        btn.classList.add('is-visible');
      } else {
        btn.classList.remove('is-visible');
      }
    }

    window.addEventListener('scroll', updateVisibility, { passive: true });
    updateVisibility();

    btn.addEventListener('click', function () {
      var prefersReduced =
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({
        top: 0,
        behavior: prefersReduced ? 'auto' : 'smooth'
      });
    });
  }

  function initGalleryFilters() {
    var filterButtons = document.querySelectorAll('.filter-btn[data-filter]');
    var galleryCards = document.querySelectorAll('#gallery-grid .gallery-card[data-category]');
    if (!filterButtons.length || !galleryCards.length) return;

    filterButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var selected = btn.getAttribute('data-filter');

        filterButtons.forEach(function (other) {
          other.classList.toggle('is-active', other === btn);
        });

        galleryCards.forEach(function (card) {
          var cat = card.getAttribute('data-category');
          var show = selected === 'all' || cat === selected;
          card.hidden = !show;
        });
      });
    });
  }

  function initWhatsappForms() {
    var forms = document.querySelectorAll('form[data-whatsapp-form="true"]');
    if (!forms.length) return;

    var config = window.__TRACKING_CONFIG__ || {};
    var waNumber = String(config.whatsappNumber || '').replace(/\D/g, '');
    var defaultPrefix = String(config.whatsappDefaultMessage || 'السلام عليكم، جيتك من قوقل لطلب خدمة ');

    forms.forEach(function (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();

        var errorEl = form.querySelector('.wa-form-error');
        var nameInput = form.querySelector('[name="name"]');
        var phoneInput = form.querySelector('[name="phone"]');
        var serviceInput = form.querySelector('[name="service"]');
        var districtInput = form.querySelector('[name="district"]');
        var notesInput = form.querySelector('[name="notes"]');

        var nameVal = nameInput ? nameInput.value.trim() : '';
        var phoneVal = phoneInput ? phoneInput.value.trim() : '';
        var serviceVal = serviceInput ? serviceInput.value.trim() : '';
        var districtVal = districtInput ? districtInput.value.trim() : '';
        var notesVal = notesInput ? notesInput.value.trim() : '';

        var digitsPhone = phoneVal.replace(/\D/g, '');
        var errorMsg = '';

        if (nameVal.length < 2) {
          errorMsg = 'يرجى كتابة الاسم الكريم بشكل صحيح.';
        } else if (digitsPhone.length < 9) {
          errorMsg = 'يرجى إدخال رقم جوال صحيح للتواصل.';
        } else if (!serviceVal) {
          errorMsg = 'يرجى اختيار الخدمة المطلوبة من القائمة.';
        } else if (districtVal.length < 2) {
          errorMsg = 'يرجى كتابة اسم الحي في الرياض.';
        }

        if (errorMsg) {
          if (errorEl) {
            errorEl.textContent = errorMsg;
            errorEl.hidden = false;
          }
          return;
        }

        if (errorEl) {
          errorEl.textContent = '';
          errorEl.hidden = true;
        }

        if (typeof window.trackGoogleConversion === 'function') {
          window.trackGoogleConversion('form_whatsapp');
        }

        var messageLines = [
          defaultPrefix + serviceVal,
          'الاسم: ' + nameVal,
          'الجوال: ' + phoneVal,
          'الحي في الرياض: ' + districtVal
        ];
        if (notesVal) {
          messageLines.push('تفاصيل إضافية: ' + notesVal);
        }

        var finalText = messageLines.join('\n');
        var waUrl = 'https://wa.me/' + waNumber + '?text=' + encodeURIComponent(finalText);

        var win = window.open(waUrl, '_blank');
        if (win) {
          try {
            win.opener = null;
          } catch (e) {}
        }

        if (!win || win.closed || typeof win.closed === 'undefined') {
          window.setTimeout(function () {
            window.location.href = waUrl;
          }, 250);
        }
      });
    });
  }

  initMobileMenu();
  initScrollTop();
  initGalleryFilters();
  initWhatsappForms();
})();
