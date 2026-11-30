(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const messages = $('messages');
  const chatForm = $('chatForm');
  const input = $('userInput');
  const sendButton = $('sendButton');
  const agree = $('agree');
  const access = $('aiAccessForm');
  const passcode = $('passcode');
  const accessError = $('aiAccessError');
  const crisisNotice = $('crisisNotice');
  const aiFallback = $('aiFallback');
  const fallbackAdapter = window.MiraclePawAIFallback;
  const triageAdapter = window.MiraclePawTriage;
  const status = $('connectionStatus');
  const demoTurnLimit = 20;
  const history = []; // In-memory only: not stored in localStorage or on our server.
  let demoPasscode = '';
  let sending = false;
  let count = 0;
  let fixedTurnMode = false;
  let activeRequest = null;
  const requestTimeoutMs = 30000;

  const triageUnavailable = '爪爪暫時未能安全處理呢句；免費本地陪伴仍然可以使用。';

  function addMessage(role, text) {
    const row = document.createElement('div');
    row.className = `message ${role}`;
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.textContent = text; // textContent avoids DOM/HTML injection from model responses.
    row.appendChild(bubble);
    if (role !== 'system') {
      const footer = document.createElement('small');
      footer.textContent = role === 'assistant' ? '爪爪' : '你';
      row.appendChild(footer);
    }
    messages.appendChild(row);
    messages.scrollTop = messages.scrollHeight;
    return row;
  }

  function setBusy(value, finalStatus = '') {
    sending = value;
    input.disabled = value;
    sendButton.disabled = input.disabled;
    if (value) status.textContent = '爪爪諗緊點樣回覆你…';
    else if (finalStatus) status.textContent = finalStatus + (fixedTurnMode && count >= demoTurnLimit ? ' · 今次試玩到達上限' : '');
    else if (fixedTurnMode && count >= demoTurnLimit) status.textContent = '今次 AI 試玩到達上限；本地危機支援同免費陪伴仍然可以使用';
    else if (!agree.checked) status.textContent = '試玩前請先確認成年及使用虛構資料';
    else if (!demoPasscode) status.textContent = '首次傳送 AI 訊息時需要團隊密碼';
    else status.textContent = '已準備傳送，首次訊息將驗證連線';
  }

  function showCrisis() {
    crisisNotice.hidden = false;
    $('petSpeech').textContent = '我喺度陪你 🤍';
  }

  function addHistory(user, assistant) {
    history.push({ role: 'user', content: user }, { role: 'assistant', content: assistant });
    if (history.length > 12) history.splice(0, history.length - 12);
  }

  async function send(text) {
    const message = text.trim();
    if (sending || !message) return;
    if (!agree.checked) {
      input.value = message;
      status.textContent = '請先確認你係成年人，並只用虛構資料試玩';
      agree.focus();
      return;
    }
    if (aiFallback) aiFallback.hidden = true;

    // Browser copy is generated from the existing server triage source and parity-tested.
    // The server still independently checks every request; browser routing grants no authorization.
    let local;
    try { local = triageAdapter?.triageInput(message, history.slice(-12)); } catch { local = null; }
    if (!local || typeof local.blockGeneration !== 'boolean') {
      addMessage('assistant', triageUnavailable);
      $('connectionStatus').textContent = 'AI 暫時唔可用 · 免費本地陪伴仍然可以使用';
      return;
    }
    if (local.blockGeneration) {
      hideAccess();
      addMessage('user', message);
      input.value = '';
      addMessage('assistant', local.reply);
      addHistory(message, local.reply);
      showCrisis();
      $('connectionStatus').textContent = '危機支援資訊已顯示';
      return;
    }
    if (!demoPasscode) {
      input.value = message;
      showAccess();
      return;
    }
    if (fixedTurnMode && count >= demoTurnLimit) {
      addMessage('assistant', '今次 AI 試玩已到上限；請唔好連續重試。免費本地陪伴同危機支援仍然可以使用。');
      status.textContent = '今次 AI 試玩到達上限；本地危機支援同免費陪伴仍然可以使用';
      return;
    }
    count += 1;
    const userRow = addMessage('user', message);
    input.value = '';
    input.style.height = 'auto';

    setBusy(true);
    const pending = document.createElement('div');
    pending.className = 'message assistant';
    const bubble = document.createElement('div');
    bubble.className = 'bubble typing';
    bubble.setAttribute('aria-label', '爪爪正在思考');
    bubble.innerHTML = '<i></i><i></i><i></i>';
    pending.appendChild(bubble);
    messages.appendChild(pending);
    messages.scrollTop = messages.scrollHeight;

    const controller = new AbortController();
    activeRequest = controller;
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
    let finalStatus = '';
    try {
      const response = await fetch('/api/presentation-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Demo-Passcode': demoPasscode },
        body: JSON.stringify({ message, history: history.slice(-12) }),
        cache: 'no-store',
        signal: controller.signal,
      });
      // No retry. A bare 429 or malformed response must never expose model text.
      const result = response.ok ? await response.json().catch(() => null) : null;
      if (activeRequest !== controller) return;
      if (controller.signal.aborted) throw new Error('Request timed out');
      if (response.status === 401) {
        demoPasscode = '';
        count -= 1;
        pending.remove();
        userRow.remove();
        input.value = message;
        finalStatus = '請重新輸入團隊試玩密碼';
        showAccess('密碼唔正確，請再試。');
        return;
      }
      const decision = fallbackAdapter?.classify(response.status, result);
      if (!decision || !decision.showModelText) {
        throw new Error(response.status === 429
          ? 'AI 試玩請求太密集；唔需要連續重試。'
          : 'AI 暫時未能提供已確認嘅回覆。');
      }
      if (!decision.crisis) fixedTurnMode = !['private-alpha', 'always-on'].includes(result?.quotaMode);
      pending.remove();
      addMessage('assistant', decision.text);
      addHistory(message, decision.text);
      if (decision.crisis) {
        showCrisis();
        finalStatus = '危機支援資訊已顯示';
      } else {
        $('petSpeech').textContent = '多謝你同我分享 🌼';
        finalStatus = result?.source === 'deepseek' ? 'DeepSeek 已回覆' : '已收到伺服器回覆';
      }
    } catch (error) {
      if (activeRequest !== controller) return;
      finalStatus = 'AI 暫時唔可用 · 免費本地陪伴仍然可以使用';
      pending.remove();
      if (aiFallback) aiFallback.hidden = false;
      // Error messages are fixed locally; never display upstream bodies.
      const decision = fallbackAdapter?.classify(0, null, true);
      addMessage('assistant', decision?.text || '爪爪仍然喺度陪你。你可以繼續使用免費本地陪伴。');
    } finally {
      clearTimeout(timeout);
      if (activeRequest === controller) {
        activeRequest = null;
        setBusy(false, finalStatus);
        if (access.hidden) input.focus();
      }
    }
  }

  function showAccess(error = '') {
    access.hidden = false;
    accessError.textContent = error;
    accessError.hidden = !error;
    passcode.focus();
  }

  function hideAccess() {
    access.hidden = true;
    passcode.value = '';
    accessError.hidden = true;
    accessError.textContent = '';
  }

  access.addEventListener('submit', event => {
    event.preventDefault();
    if (access.hidden || !agree.checked || sending) return;
    if (passcode.value.length < 12) {
      showAccess('請輸入至少 12 位嘅團隊試玩密碼。');
      return;
    }
    if (!input.value.trim()) {
      hideAccess();
      input.focus();
      return;
    }
    demoPasscode = passcode.value; // Held in page memory and checked by the server on every request.
    hideAccess();
    void send(input.value);
  });
  $('cancelAiAccess').addEventListener('click', () => { hideAccess(); input.focus(); });
  agree.addEventListener('change', () => {
    if (!agree.checked) {
      demoPasscode = '';
      const previousRequest = activeRequest;
      activeRequest = null;
      previousRequest?.abort();
      messages.querySelector?.('.typing')?.parentElement?.remove();
      hideAccess();
    }
    setBusy(false);
  });
  setBusy(false);

  chatForm.addEventListener('submit', (event) => {
    event.preventDefault();
    send(input.value);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      send(input.value);
    }
  });
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 116)}px`;
  });
  document.querySelectorAll('[data-prompt]').forEach((button) => {
    button.addEventListener('click', () => send(button.dataset.prompt));
  });

  function reassureNoOuting() {
    $('stepStatus').textContent = '今日唔出去完全可以。爪爪一樣陪住你。';
    $('petSpeech').textContent = '今日休息都得 🫶';
    // A refusal must not trigger an unwanted network message or use AI credits.
    // Local reassurance is always available, even before demo passcode entry.
    addMessage('assistant', '今日留喺度都完全可以，唔需要交功課。爪爪一樣陪住你 🤍');
  }
  $('skipStep').addEventListener('click', reassureNoOuting);
  document.querySelectorAll('[data-local-companion]').forEach((button) =>
    button.addEventListener('click', reassureNoOuting)
  );
  $('petHello').addEventListener('click', () => {
    // Optional fictional encounter; the module enforces admission and crisis pause.
    window.MiraclePawPetSocial?.open();
  });
  $('resetChat').addEventListener('click', () => {
    const previousRequest = activeRequest;
    activeRequest = null;
    previousRequest?.abort();
    sending = false;
    input.value = '';
    hideAccess();
    history.length = 0;
    count = 0;
    fixedTurnMode = false;
    messages.replaceChildren();
    addMessage('assistant', '你好呀，我係爪爪！🍀 新一段對話開始啦。');
    crisisNotice.hidden = true;
    if (aiFallback) aiFallback.hidden = true;
    demoPasscode = '';
    $('agree').checked = false;
    agree.dispatchEvent(new Event('change'));
    $('petSpeech').textContent = 'Hi～ 我係爪爪！';
    agree.focus();
  });
})();
