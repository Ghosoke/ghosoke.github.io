/*
 * ============================================================
 *  ЛОГИКА ОТКРЫТКИ
 *  Здесь ничего не нужно менять, если вы просто меняете
 *  текст, имя и фото в config.js.
 * ============================================================
 */

(function () {
  'use strict';

  /* ---------- 1. Настройки и Telegram ---------- */

  const config = window.CARD_CONFIG;

  // Telegram WebApp доступен только внутри Telegram.
  // В обычном браузере tg === null, и все вызовы ниже просто пропускаются.
  // Внимание: SDK подключается и в обычном браузере (platform === 'unknown'),
  // поэтому отдельно проверяем, что мы действительно внутри Telegram.
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  const inTelegram = Boolean(tg && tg.platform && tg.platform !== 'unknown');

  function initTelegram() {
    if (!inTelegram) return;
    try {
      tg.ready();          // сообщаем Telegram, что приложение готово
      tg.expand();         // разворачиваем на весь экран
      if (tg.disableVerticalSwipes) tg.disableVerticalSwipes(); // не сворачивать свайпом вниз
    } catch (e) {
      // В старой версии Telegram просто идём дальше
    }
  }

  // Тактильный отклик (вибрация) в Telegram
  function haptic(type) {
    if (!inTelegram || !tg.HapticFeedback) return;
    try {
      if (type === 'success' || type === 'warning' || type === 'error') {
        tg.HapticFeedback.notificationOccurred(type);
      } else {
        tg.HapticFeedback.impactOccurred(type || 'light');
      }
    } catch (e) { /* не критично */ }
  }

  /* ---------- 2. Если config.js не подключён ---------- */

  const els = {
    envelopeScene: document.getElementById('envelopeScene'),
    envelope: document.getElementById('envelope'),
    envelopeTo: document.getElementById('envelopeTo'),
    sealLetters: document.querySelectorAll('.seal-letter'),
    hint: document.getElementById('hintText'),
    letterScene: document.getElementById('letterScene'),
    sheetContent: document.getElementById('sheetContent'),
    toast: document.getElementById('toast')
  };

  if (!config) {
    els.hint.textContent = 'Не найден файл config.js';
    return;
  }

  /* ---------- 3. Данные из config.js ---------- */

  const recipient = String(config.to || '').trim() || 'Тебе';
  const sealChar = String(config.seal || recipient).trim().charAt(0).toUpperCase();
  const labels = Object.assign(
    { hint: 'нажми, чтобы открыть', share: 'Поделиться открыткой' },
    config.labels || {}
  );

  /* ---------- 4. Конверт ---------- */

  function renderEnvelope() {
    els.envelopeTo.textContent = recipient;
    if (recipient.length > 12) els.envelopeTo.classList.add('is-long');

    els.sealLetters.forEach(function (el) {
      el.textContent = sealChar;
    });

    els.hint.textContent = labels.hint;

    // Заранее загружаем фото, чтобы они не появлялись с задержкой
    (config.blocks || []).forEach(function (block) {
      if (block.photo) {
        const preload = new Image();
        preload.src = block.photo;
      }
    });
  }

  /* ---------- 5. Сборка письма ---------- */

  // Список элементов письма в порядке показа:
  // { el: DOM-элемент, type: 'text' | 'photo' | 'final', delay: пауза после показа, мс }
  let items = [];
  let revealedAny = false;
  let observer = null;

  function buildLetter() {
    els.sheetContent.innerHTML = '';
    items = [];
    let photoCount = 0;

    (config.blocks || []).forEach(function (block) {
      if (block.text) {
        const p = document.createElement('p');
        p.className = 'para';
        p.textContent = block.text;
        els.sheetContent.appendChild(p);

        // Чем длиннее абзац, тем дольше он «пишется»
        const delay = Math.min(2000, 800 + block.text.length * 16);
        items.push({ el: p, type: 'text', delay: delay });

      } else if (block.photo) {
        const figure = document.createElement('figure');
        figure.className = 'photo';
        // Чётные фото наклонены влево, нечётные — вправо
        figure.style.setProperty('--tilt', (photoCount % 2 === 0 ? -2.2 : 2.2) + 'deg');

        const img = document.createElement('img');
        img.src = block.photo;
        img.alt = block.caption || '';
        img.loading = 'eager';
        img.decoding = 'async';
        figure.appendChild(img);

        if (block.caption) {
          const caption = document.createElement('figcaption');
          caption.textContent = block.caption;
          figure.appendChild(caption);
        }

        els.sheetContent.appendChild(figure);
        items.push({ el: figure, type: 'photo', delay: 1050 });
        photoCount++;
      }
    });

    // Финальный блок: подпись, разделитель и кнопка «Поделиться»
    const final = document.createElement('div');
    final.className = 'final';

    const sign = document.createElement('div');
    sign.className = 'final__sign';
    sign.textContent = config.final || '';

    const divider = document.createElement('div');
    divider.className = 'final__divider';
    divider.setAttribute('aria-hidden', 'true');
    divider.textContent = '♥\uFE0E';

    /*
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-share';
    button.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4Z"/></svg>';
    const btnText = document.createElement('span');
    btnText.textContent = labels.share;
    button.appendChild(btnText);
    button.addEventListener('click', shareCard);
    */

    final.append(sign, divider);
    els.sheetContent.appendChild(final);
    items.push({ el: final, type: 'final', delay: 1300 });
  }

  /* ---------- 6. Появление блоков письма ---------- */

  function showItem(item, extraDelay) {
    if (item.el.classList.contains('show')) return;
    if (extraDelay) item.el.style.transitionDelay = extraDelay + 'ms';
    item.el.classList.add('show');
    if (item.type === 'final') haptic('success');
  }

  function startReveal() {
    revealedAny = false;

    if (!items.length) return;

    const reduceMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Если анимации отключены в системе — показываем всё сразу
    if (reduceMotion) {
      items.forEach(function (item) { item.el.classList.add('show'); });
      return;
    }

    // Старые браузеры без IntersectionObserver — просто показываем по очереди
    if (!('IntersectionObserver' in window)) {
      let at = 450;
      items.forEach(function (item) {
        setTimeout(function () { showItem(item); }, at);
        at += item.delay;
      });
      return;
    }

    observer = new IntersectionObserver(function (entries) {
      const visible = entries
        .filter(function (entry) {
          return entry.isIntersecting && !entry.target.classList.contains('show');
        })
        .map(function (entry) {
          return items.find(function (item) { return item.el === entry.target; });
        })
        .filter(Boolean)
        .sort(function (a, b) { return items.indexOf(a) - items.indexOf(b); });

      if (!visible.length) return;

      // Эти элементы больше не наблюдаем
      visible.forEach(function (item) { observer.unobserve(item.el); });

      if (!revealedAny) {
        // Первая партия — то, что видно сразу: проявляется по очереди,
        // как будто текст пишется от руки.
        revealedAny = true;
        let at = 450;
        visible.forEach(function (item) {
          setTimeout(function () { showItem(item); }, at);
          at += item.delay;
        });
      } else {
        // Всё, что пользователь докрутил вниз, показываем сразу,
        // с небольшой задержкой друг за другом.
        visible.forEach(function (item, index) {
          setTimeout(function () { showItem(item, index * 140); }, 50);
        });
      }
    }, {
      root: els.letterScene,     // прокручивается именно эта сцена
      threshold: 0.15,           // элемент должен показаться хотя бы на 15%
      rootMargin: '0px 0px -4% 0px'
    });

    items.forEach(function (item) { observer.observe(item.el); });
  }

  /* ---------- 7. Открытие конверта ---------- */

  let isOpening = false;

  function openEnvelope() {
    if (isOpening) return;
    isOpening = true;

    els.envelopeScene.classList.add('is-opening');
    els.envelope.classList.add('is-seal-broken'); // печать ломается
    haptic('medium');

    // Через 380 мс клапан открывается, а лист выезжает из конверта
    setTimeout(function () {
      els.envelope.classList.add('is-open');
    }, 380);

    // Ещё через ~1,3 с показываем сцену с письмом
    setTimeout(function () {
      els.envelopeScene.classList.remove('is-active');
      els.letterScene.classList.add('is-active');
      els.letterScene.setAttribute('aria-hidden', 'false');
      els.letterScene.scrollTop = 0;

      // Кнопка «Назад» в Telegram: возвращает к конверту
      if (inTelegram && tg.BackButton) {
        try { tg.BackButton.show(); } catch (e) {}
      }

      startReveal();
    }, 1700);
  }

  /* ---------- 8. Поделиться ---------- */

  function getShareUrl() {
    const fromConfig = (config.url || '').trim();
    return fromConfig || window.location.href;
  }

  function shareCard() {
    haptic('light');

    const url = getShareUrl();
    const text = (config.shareText || 'Тебе открытка 💌').trim();
    const tgShareLink =
      'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text);

    // Внутри Telegram — родное окно «Поделиться»
    if (inTelegram && typeof tg.openTelegramLink === 'function') {
      try {
        tg.openTelegramLink(tgShareLink);
        return;
      } catch (e) { /* пробуем другие способы */ }
    }

    // В мобильном браузере — системное меню «Поделиться»
    if (navigator.share) {
      navigator.share({ title: 'Тебе письмо', text: text, url: url }).catch(function () {});
      return;
    }

    // В обычном браузере на компьютере — откроем окно Telegram
    let win = null;
    try { win = window.open(tgShareLink, '_blank', 'noopener'); } catch (e) {}
    if (!win) copyToClipboard(url);
  }

  async function copyToClipboard(value) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const area = document.createElement('textarea');
        area.value = value;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      showToast('Ссылка скопирована — отправьте её адресату');
    } catch (e) {
      showToast('Не удалось скопировать. Скопируйте адрес из строки браузера.');
    }
  }

  let toastTimer = null;

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 2800);
  }

  /* ---------- 9. Запуск ---------- */

  function init() {
    initTelegram();
    renderEnvelope();
    buildLetter();

    els.envelope.addEventListener('click', openEnvelope);

    if (inTelegram && tg.BackButton) {
      try {
        tg.onEvent('backButtonClicked', function () {
          if (isOpening) window.location.reload();
        });
      } catch (e) {}
    }
  }

  init();
})();
