(() => {
  const boardSelectors = ['wc-chess-board', 'chess-board', '#board-single', '#board-play-computer', '.board'];
  const clockSelectors = ['.clock-bottom', 'wc-simple-clock', '.clock', '[class*="clock-component"]', '[class*="clock-player"]'];
  const gamePath = /\/(game\/live\/|play\/(computer|bots|online))/i;
  let lastKey = '';
  let lastSentAt = 0;

  function firstMatch(selectors, root = document) {
    for (const selector of selectors) {
      try {
        const found = root.querySelector(selector);
        if (found) return found;
      } catch {}
    }
    return null;
  }

  function isVisible(element) {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
  }

  function cleanText(value) {
    return (value || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  }

  function extractOpponent(board) {
    const topPlayer = document.querySelector('.board-layout-top') || document.querySelector('#board-layout-player-top');
    const taggedName = topPlayer?.querySelector('[data-test-element="user-tagline-username"], .player-tagline, .user-tagline');
    if (taggedName && cleanText(taggedName.textContent)) return { name: cleanText(taggedName.textContent), element: taggedName };
    const rect = board.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const links = [...document.querySelectorAll('a[href*="/member/"]')]
      .filter(isVisible)
      .map((element) => ({
        element,
        rect: element.getBoundingClientRect(),
        text: cleanText(element.textContent || element.getAttribute('aria-label') || element.title)
      }))
      .filter(({ rect: itemRect, text }) => text && Math.abs(itemRect.left + itemRect.width / 2 - centerX) < 700 && itemRect.top < rect.top + 80 && itemRect.bottom > rect.top - 180)
      .sort((a, b) => a.rect.top - b.rect.top);

    if (links.length) return { name: links[0].text, element: links[0].element };

    const candidates = [...document.querySelectorAll([
      'wc-player-card', '[data-test-element="user-tagline-username"]', '.player-tagline', '.user-tagline', '.player-name',
      '[data-cy="player-name"]', '[class*="player-name"]', '[class*="player-tagline"]'
    ].join(','))]
      .filter(isVisible)
      .map((element) => ({ element, rect: element.getBoundingClientRect(), text: cleanText(element.textContent) }))
      .filter(({ rect: itemRect, text }) => text && Math.abs(itemRect.left + itemRect.width / 2 - centerX) < 700 && itemRect.top < rect.top + 60 && itemRect.bottom > rect.top - 180 && text.length < 80)
      .sort((a, b) => a.rect.top - b.rect.top);
    return candidates.length ? { name: candidates[0].text, element: candidates[0].element } : { name: 'Opponent', element: null };
  }

  function readMyRating(board) {
    const selectors = [
      '.player-component.player-bottom .user-tagline-rating',
      '.board-layout-player-bottom .user-tagline-rating',
      '.board-layout-bottom .user-tagline-rating',
      '#board-layout-player-bottom .user-tagline-rating',
      '.player-bottom .user-tagline-rating',
      '.board-layout-bottom [class*="cc-user-rating"]',
      '#board-layout-player-bottom [class*="cc-user-rating"]',
      '.board-layout-bottom [data-test-element="user-tagline-rating"]',
      '#board-layout-player-bottom [data-test-element="user-tagline-rating"]',
      '.player-component.player-bottom [data-test-element="user-tagline-rating"]',
      '.player-component.player-bottom [class*="rating"]',
      '.board-layout-player-bottom [class*="rating"]',
      '.player-bottom [class*="rating"]'
    ];
    let ratingElement = firstMatch(selectors);
    if (!isVisible(ratingElement)) {
      const boardRect = board.getBoundingClientRect();
      const lowerCards = [...document.querySelectorAll('.player-component, wc-player-card, [class*="player-bottom"], [class*="player-card"]')]
        .filter(isVisible)
        .filter((element) => element.getBoundingClientRect().top > boardRect.top + boardRect.height * 0.45)
        .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
      for (const card of lowerCards) {
        ratingElement = firstMatch(['.user-tagline-rating', '[class*="rating"]', '[data-cy*="rating"]'], card);
        if (isVisible(ratingElement)) break;
      }
    }
    const raw = cleanText(ratingElement?.textContent || ratingElement?.getAttribute('aria-label') || '');
    const match = raw.match(/(?:^|\D)(\d{1,2}(?:,\d{3})|\d{3,5})(?:\D|$)/);
    return match ? match[1].replace(/,/g, '') : '';
  }

  function readClock(board) {
    const boardRect = board.getBoundingClientRect();
    const clocks = [...document.querySelectorAll(clockSelectors.join(','))]
      .filter(isVisible)
      .map((element) => ({ element, rect: element.getBoundingClientRect(), text: cleanText(element.textContent) }))
      .filter(({ rect, text }) => text && /\d{1,2}:\d{2}/.test(text) && Math.abs(rect.left + rect.width / 2 - (boardRect.left + boardRect.width / 2)) < 700);
    const taggedMyClock = document.querySelector('.clock-bottom');
    const myClock = taggedMyClock && isVisible(taggedMyClock)
      ? clocks.find(({ element }) => element === taggedMyClock) || { element: taggedMyClock, rect: taggedMyClock.getBoundingClientRect(), text: cleanText(taggedMyClock.textContent) }
      : clocks.filter(({ rect }) => rect.top >= boardRect.top + boardRect.height * 0.55).sort((a, b) => a.rect.top - b.rect.top)[0];
    const clockText = myClock?.text.match(/\d{1,2}:\d{2}(?::\d{2})?/);
    let isMyTurn = false;
    if (myClock) {
      let node = myClock.element;
      for (let depth = 0; node && depth < 4; depth++, node = node.parentElement) {
        const state = `${node.className || ''} ${node.getAttribute?.('aria-label') || ''}`;
        if (/active|turn|running|current/i.test(state)) { isMyTurn = true; break; }
      }
    }
    return { myTime: clockText?.[0] || '', isMyTurn };
  }

  function readMode(board, isBot) {
    if (isBot) return 'Bot Game';
    const area = board.closest('.board-layout, [class*="game-layout"]') || document;
    const controlSelectors = [
      '[class*="time-control"]', '[data-test-element*="time-control"]', '[data-cy*="time-control"]',
      '[data-time-control]', '[data-timecontrol]', '[aria-label*="time control" i]', '[title*="time control" i]'
    ];
    const candidates = [...area.querySelectorAll(controlSelectors.join(','))];
    const labels = candidates.filter(isVisible).map((element) => cleanText([
      element.textContent, element.getAttribute('aria-label'), element.title,
      element.getAttribute('data-time-control'), element.getAttribute('data-timecontrol')
    ].filter(Boolean).join(' '))).join(' ');
    const control = labels.match(/\b(\d{1,2}(?:\.\d+)?)\s*(?:\||\+)\s*\d{1,2}\b|\b(\d{1,2}(?:\.\d+)?)\s*(?:min|minutes?)\b/i);
    const startMinutes = Number(control?.[1] || control?.[2]);
    if (Number.isFinite(startMinutes) && startMinutes > 0) {
      return startMinutes < 2 ? 'Bullet' : startMinutes <= 5 ? 'Blitz' : 'Rapid';
    }
    if (/\b\d{1,2}\s*(?:sec|seconds?)\b/i.test(labels)) return 'Bullet';
    const explicit = labels.match(/\b(bullet|blitz|rapid|classical|daily|correspondence)\b/i);
    if (explicit) {
      const label = explicit[1].toLowerCase();
      if (label === 'bullet') return 'Bullet';
      if (label === 'blitz') return 'Blitz';
      return label[0].toUpperCase() + label.slice(1);
    }
    return 'Live Chess';
  }

  function readGame(board) {
    const opponent = extractOpponent(board);
    const avatar = opponent.element?.closest('wc-player-card, .player-component, [class*="player"]')?.querySelector('img, .cc-avatar-img')
      || [...document.querySelectorAll('img')].filter(isVisible).find((img) => {
        const r = img.getBoundingClientRect();
        const b = board.getBoundingClientRect();
        return r.bottom <= b.top + 30 && r.bottom >= b.top - 180 && Math.abs(r.left + r.width / 2 - (b.left + b.width / 2)) < 700;
      });
    const color = board.classList.contains('flipped') ? 'Black' : 'White';
    const resultElement = firstMatch(['wc-game-over-modal', '.game-over-modal-content', '.game-over-header-component', '.game-result']);
    const gameResult = isVisible(resultElement) ? cleanText(resultElement.textContent) : '';
    const clock = readClock(board);
    const isBot = /\/play\/(computer|bots)/i.test(location.pathname) || /\bbot\b/i.test(opponent.name);
    return {
      opponent: opponent.name,
      mode: readMode(board, isBot),
      myRating: readMyRating(board),
      color,
      myTime: clock.myTime,
      isMyTurn: clock.isMyTurn,
      isBot,
      gameUrl: location.href,
      opponentAvatar: avatar?.src || '',
      isGameOver: Boolean(gameResult),
      gameResult
    };
  }

  let bridgePort;
  function connectBridge() {
    if (bridgePort) return;
    try {
      const port = chrome.runtime.connect({ name: 'chess-presence' });
      bridgePort = port;
      port.onDisconnect.addListener(() => {
        if (bridgePort === port) bridgePort = undefined;
        if (!window.__chessRpcPageLeaving) setTimeout(connectBridge, 300);
      });
    } catch {}
  }
  function sendState(payload) {
    connectBridge();
    try { bridgePort?.postMessage({ type: 'state', payload }); } catch { bridgePort = undefined; }
  }
  connectBridge();
  window.addEventListener('pagehide', () => {
    window.__chessRpcPageLeaving = true;
    sendState({ type: 'idle' });
  });

  function publish() {
    const board = firstMatch(boardSelectors);
    const routeLooksLikeGame = gamePath.test(location.pathname);
    const boardRect = board?.getBoundingClientRect();
    const hasVisibleClock = Boolean(boardRect && [...document.querySelectorAll(clockSelectors.join(','))].some((clock) => {
      if (!isVisible(clock) || !/\d{1,2}:\d{2}/.test(cleanText(clock.textContent))) return false;
      const rect = clock.getBoundingClientRect();
      return Math.abs(rect.left + rect.width / 2 - (boardRect.left + boardRect.width / 2)) < 700;
    }));
    const payload = board && (routeLooksLikeGame || hasVisibleClock) ? readGame(board) : { type: 'idle' };
    const key = JSON.stringify(payload);
    const now = Date.now();
    if (key !== lastKey || now - lastSentAt > 12000) {
      lastKey = key;
      lastSentAt = now;
      sendState(payload);
    }
  }

  publish();
  setInterval(publish, 1500);
  const observer = new MutationObserver(() => publish());
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'href'] });
  window.addEventListener('popstate', publish);
  window.addEventListener('hashchange', publish);
})();
