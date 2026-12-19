/* ==========================================================================
   MANDY — Main Application Controller
   ========================================================================== */

(function () {
  const Storage = window.NexaStorage;
  const Markdown = window.NexaMarkdown;
  const Gemini = window.NexaGemini;
  const Orb = window.NexaOrb;

  // App State
  const state = {
    settings: Storage.getSettings(),
    conversations: Storage.getConversations(),
    activeChatId: null,
    searchQuery: '',
    pendingAttachments: [],
    isStreaming: false,
    abortController: null,
    userNearBottom: true,
    editingMessageId: null,
    recognition: null,
    isListening: false,
    orbController: null,
    backendHealth: {
      online: false,
      geminiConfigured: false,
      model: null
    }
  };

  // Cached DOM References
  const dom = {};
  const ids = [
    'appShell', 'sidebar', 'sidebarBackdrop', 'brandHomeBtn', 'sidebarCollapseBtn',
    'newChatBtn', 'searchInput', 'searchClearBtn', 'historyContainer',
    'openSettingsBtn', 'sidebarStatusDot', 'themeToggleBtn', 'themeToggleLabel',
    'themeColorMeta', 'appearanceControl', 'profileBtn', 'profileAvatar',
    'profileName', 'profileModelLabel', 'mobileMenuBtn', 'chatTitleBtn',
    'chatTitleText', 'geminiStatusBadge', 'geminiBadgeText', 'geminiBadgeDot',
    'exportChatBtn', 'workspaceScroll', 'welcomeView',
    'chatView', 'messagesList', 'scrollBottomBtn', 'composerCard',
    'attachmentsBar', 'fileInput', 'attachBtn', 'messageInput', 'micBtn',
    'sendBtn', 'settingsModal', 'closeSettingsBtn', 'cancelSettingsBtn',
    'saveSettingsBtn', 'apiKeyInput', 'toggleApiKeyVisBtn', 'testApiKeyBtn',
    'apiTestStatus', 'modelSelect', 'customModelGroup', 'customModelInput',
    'displayNameInput', 'temperatureSlider', 'temperatureValue',
    'systemPromptInput', 'streamingToggle', 'exportAllBtn', 'clearAllChatsBtn',
    'toastStack'
  ];

  // SVG Icon Templates
  const ICONS = {
    nexaSpark: `<svg viewBox="0 0 24 24" fill="none"><path d="M12 2.5C12.5 8.1 15.9 11.5 21.5 12C15.9 12.5 12.5 15.9 12 21.5C11.5 15.9 8.1 12.5 2.5 12C8.1 11.5 11.5 8.1 12 2.5Z" fill="var(--accent)"/></svg>`,
    chatBubble: `<svg class="history-item__icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4.2A1.7 1.7 0 014.2 2.5h7.6a1.7 1.7 0 011.7 1.7v5.4a1.7 1.7 0 01-1.7 1.7H6.8l-3 2.2v-2.2H4.2a1.7 1.7 0 01-1.7-1.7V4.2z"/></svg>`,
    pencil: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M11.2 2.8a1.4 1.4 0 012 2L5.6 12.4l-2.9.9.9-2.9 7.6-7.6z"/></svg>`,
    trash: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5h10M6 4.5V3.2h4v1.3M4.8 4.5l.6 8.3h5.2l.6-8.3"/></svg>`,
    copy: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><rect x="5.2" y="5.2" width="8.2" height="8.2" rx="1.8"/><path d="M10.7 5.2V3.8A1.3 1.3 0 009.4 2.5H3.8a1.3 1.3 0 00-1.3 1.3v5.6a1.3 1.3 0 001.3 1.3h1.4"/></svg>`,
    check: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 8.4l3 3 6.6-6.8"/></svg>`,
    regen: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M13 8a5 5 0 11-1.5-3.5L13 6"/><path d="M13 2.8V6H9.8"/></svg>`,
    thumbUp: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M5.2 7.2V13H3a.8.8 0 01-.8-.8V8a.8.8 0 01.8-.8h2.2zM5.2 7.2l2.6-4.4a1.2 1.2 0 012.2.7l-.5 2.7h3.2a1.3 1.3 0 011.2 1.6l-.8 4.2a1.3 1.3 0 01-1.3 1H5.2"/></svg>`,
    thumbDown: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M10.8 8.8V3H13a.8.8 0 01.8.8V8a.8.8 0 01-.8.8h-2.2zM10.8 8.8l-2.6 4.4a1.2 1.2 0 01-2.2-.7l.5-2.7H3.3a1.3 1.3 0 01-1.2-1.6l.8-4.2a1.3 1.3 0 011.3-1h6.6"/></svg>`,
    closeX: `<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7"/></svg>`,
    file: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 2h5.2l3.4 3.4V13a1 1 0 01-1 1H4.2a1 1 0 01-1-1V3a1 1 0 011-1z"/><path d="M9.2 2v3.6h3.6"/></svg>`
  };

  /* ------------------------------------------------------------------------
     Initialization
     ------------------------------------------------------------------------ */
  function init() {
    for (const id of ids) {
      dom[id] = document.getElementById(id);
    }

    // Apply saved appearance before first paint of views
    applyTheme(state.settings.theme || 'dark');

    // Initialize animated canvas orb
    state.orbController = Orb.init('nexaOrbCanvas', 'orbStage');

    // Apply initial sidebar preference (compact rail on tablet)
    const isTablet = window.innerWidth >= 769 && window.innerWidth <= 1024;
    if (Storage.getSidebarCollapsed() || isTablet) {
      dom.appShell.classList.add('sidebar-collapsed');
    }

    // Adapt shortcut hint for platform (Ctrl+K on Windows/Linux, ⌘K on macOS)
    const kbdHint = document.querySelector('.new-chat-btn__kbd');
    if (kbdHint && !/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)) {
      kbdHint.textContent = 'Ctrl+K';
    }

    syncProfileAndStatusUI();
    renderHistory();
    renderMainView();
    bindEvents();
    autoResizeTextarea();
    refreshBackendHealth();
  }

  async function refreshBackendHealth() {
    try {
      const data = await Gemini.checkHealth(false);
      state.backendHealth = {
        online: Boolean(data && data.status === 'ok'),
        geminiConfigured: Boolean(data && data.geminiConfigured),
        model: data && data.model ? data.model : null
      };
    } catch {
      state.backendHealth = {
        online: false,
        geminiConfigured: false,
        model: null
      };
    }
    syncProfileAndStatusUI();
  }

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function getActiveConversation() {
    return state.conversations.find((c) => c.id === state.activeChatId) || null;
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.innerHTML = `<span class="toast-dot"></span><span>${Markdown.escapeHtml(message)}</span>`;
    dom.toastStack.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), 240);
    }, 2600);
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    return new Promise((resolve) => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // Ignore
      }
      ta.remove();
      resolve();
    });
  }

  function isMobileViewport() {
    return window.innerWidth <= 768;
  }

  function resolveTheme(pref) {
    if (pref === 'system') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    }
    return pref === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(pref) {
    const mode = resolveTheme(pref);
    document.documentElement.setAttribute('data-theme', mode);
    if (dom.themeColorMeta) {
      dom.themeColorMeta.setAttribute('content', mode === 'dark' ? '#0F1115' : '#F8FAFC');
    }

    const sunIcon = dom.themeToggleBtn && dom.themeToggleBtn.querySelector('.theme-icon-sun');
    const moonIcon = dom.themeToggleBtn && dom.themeToggleBtn.querySelector('.theme-icon-moon');
    if (sunIcon && moonIcon) {
      sunIcon.classList.toggle('hidden', mode === 'dark');
      moonIcon.classList.toggle('hidden', mode !== 'dark');
    }
    if (dom.themeToggleLabel) {
      dom.themeToggleLabel.textContent = mode === 'dark' ? 'Light Mode' : 'Dark Mode';
    }

    if (dom.appearanceControl) {
      dom.appearanceControl.querySelectorAll('.segmented-btn').forEach((btn) => {
        const active = btn.dataset.themeChoice === pref;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-checked', String(active));
      });
    }

    if (state.orbController && typeof state.orbController.repaint === 'function') {
      state.orbController.repaint();
    }
  }

  function syncProfileAndStatusUI() {
    const { displayName } = state.settings;
    const modelId = state.backendHealth.model || Storage.getEffectiveModel(state.settings);
    const modelLabel = Storage.formatModelLabel(modelId);
    const isReady = Boolean(state.backendHealth.online && state.backendHealth.geminiConfigured);

    const cleanName = (displayName || 'Creator').trim() || 'Creator';
    dom.profileName.textContent = cleanName;
    dom.profileAvatar.textContent = cleanName.charAt(0).toUpperCase();
    dom.profileModelLabel.textContent = modelLabel;
    dom.geminiBadgeText.textContent = modelLabel;

    const statusTitle = isReady
      ? `Backend connected · ${modelLabel}`
      : state.backendHealth.online
        ? 'Backend running · Add GEMINI_API_KEY in .env'
        : 'Backend offline · Start server on port 5000';

    dom.sidebarStatusDot.classList.toggle('is-ready', isReady);
    dom.sidebarStatusDot.title = statusTitle;
    dom.geminiBadgeDot.classList.toggle('is-ready', isReady);
    dom.geminiStatusBadge.title = statusTitle;
  }

  function updateSendButtonState() {
    if (state.isStreaming) {
      dom.sendBtn.disabled = false;
      dom.sendBtn.classList.add('is-streaming');
      dom.sendBtn.setAttribute('aria-label', 'Stop generating');
      dom.sendBtn.title = 'Stop generating';
      dom.sendBtn.querySelector('.send-btn__icon-send').classList.add('hidden');
      dom.sendBtn.querySelector('.send-btn__icon-stop').classList.remove('hidden');
    } else {
      const hasText = dom.messageInput.value.trim().length > 0;
      const hasFiles = state.pendingAttachments.length > 0;
      dom.sendBtn.disabled = !(hasText || hasFiles);
      dom.sendBtn.classList.remove('is-streaming');
      dom.sendBtn.setAttribute('aria-label', 'Send message');
      dom.sendBtn.title = 'Send message (Enter)';
      dom.sendBtn.querySelector('.send-btn__icon-send').classList.remove('hidden');
      dom.sendBtn.querySelector('.send-btn__icon-stop').classList.add('hidden');
    }
  }

  function autoResizeTextarea() {
    const el = dom.messageInput;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 196)}px`;
    updateSendButtonState();
  }

  function scrollToBottom(force = false) {
    if (!force && !state.userNearBottom) return;
    dom.workspaceScroll.scrollTop = dom.workspaceScroll.scrollHeight;
  }

  function updateScrollBottomBtn() {
    const el = dom.workspaceScroll;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    state.userNearBottom = distance < 140;
    const conv = getActiveConversation();
    dom.scrollBottomBtn.classList.toggle('hidden', !conv || distance < 220);
  }

  /* ------------------------------------------------------------------------
     Sidebar & Conversation History
     ------------------------------------------------------------------------ */
  function toggleSidebar() {
    if (isMobileViewport()) {
      const open = dom.appShell.classList.toggle('mobile-drawer-open');
      dom.sidebarBackdrop.classList.toggle('is-visible', open);
    } else {
      const collapsed = dom.appShell.classList.toggle('sidebar-collapsed');
      Storage.setSidebarCollapsed(collapsed);
    }
  }

  function closeMobileDrawer() {
    dom.appShell.classList.remove('mobile-drawer-open');
    dom.sidebarBackdrop.classList.remove('is-visible');
  }

  function filterConversations() {
    const q = state.searchQuery.trim().toLowerCase();
    if (!q) return state.conversations;
    return state.conversations.filter((conv) => {
      if ((conv.title || '').toLowerCase().includes(q)) return true;
      return (conv.messages || []).some((m) => (m.content || '').toLowerCase().includes(q));
    });
  }

  function renderHistory() {
    const filtered = filterConversations();
    dom.searchClearBtn.classList.toggle('hidden', !state.searchQuery.trim());

    if (filtered.length === 0) {
      dom.historyContainer.innerHTML = state.searchQuery.trim()
        ? `<div class="history-empty"><div class="history-empty__title">No matches</div>Try a different search keyword.</div>`
        : `<div class="history-empty"><div class="history-empty__title">No conversations yet</div>Your chats with MANDY will appear here grouped by date.</div>`;
      return;
    }

    const groups = Storage.groupConversationsByDate(filtered);
    const html = groups
      .map((group) => {
        const itemsHtml = group.items
          .map((conv) => {
            const activeClass = conv.id === state.activeChatId ? 'is-active' : '';
            return (
              `<div class="history-item ${activeClass}" data-chat-id="${Markdown.escapeHtml(conv.id)}" role="button" tabindex="0">` +
                ICONS.chatBubble +
                `<span class="history-item__title">${Markdown.escapeHtml(conv.title || 'New conversation')}</span>` +
                `<span class="history-item__actions">` +
                  `<button type="button" class="history-action-btn" data-action="rename-chat" data-chat-id="${Markdown.escapeHtml(conv.id)}" title="Rename" aria-label="Rename conversation">${ICONS.pencil}</button>` +
                  `<button type="button" class="history-action-btn delete" data-action="delete-chat" data-chat-id="${Markdown.escapeHtml(conv.id)}" title="Delete" aria-label="Delete conversation">${ICONS.trash}</button>` +
                `</span>` +
              `</div>`
            );
          })
          .join('');
        return `<div class="history-group"><div class="history-group__label">${group.label}</div>${itemsHtml}</div>`;
      })
      .join('');

    dom.historyContainer.innerHTML = html;
  }

  function startNewChat() {
    abortActiveStream();
    state.activeChatId = null;
    state.editingMessageId = null;
    closeMobileDrawer();
    renderHistory();
    renderMainView();
    dom.messageInput.focus();
  }

  function openConversation(chatId) {
    if (chatId === state.activeChatId) {
      closeMobileDrawer();
      return;
    }
    abortActiveStream();
    state.activeChatId = chatId;
    state.editingMessageId = null;
    closeMobileDrawer();
    renderHistory();
    renderMainView();
    requestAnimationFrame(() => scrollToBottom(true));
  }

  function renameConversation(chatId) {
    const conv = state.conversations.find((c) => c.id === chatId);
    if (!conv) return;
    const nextTitle = window.prompt('Rename conversation:', conv.title || 'New conversation');
    if (nextTitle === null) return;
    const cleaned = nextTitle.trim();
    if (!cleaned) return;
    conv.title = cleaned;
    conv.updatedAt = Date.now();
    Storage.saveConversations(state.conversations);
    renderHistory();
    if (state.activeChatId === chatId) {
      dom.chatTitleText.textContent = cleaned;
    }
    showToast('Conversation renamed', 'success');
  }

  function deleteConversation(chatId) {
    const idx = state.conversations.findIndex((c) => c.id === chatId);
    if (idx === -1) return;
    state.conversations.splice(idx, 1);
    Storage.saveConversations(state.conversations);

    // Clear conversation history on backend (non-blocking)
    Gemini.resetConversation(chatId).catch(() => {});

    if (state.activeChatId === chatId) {
      abortActiveStream();
      state.activeChatId = null;
    }
    renderHistory();
    renderMainView();
    showToast('Conversation deleted');
  }

  /* ------------------------------------------------------------------------
     Main View & Message Rendering
     ------------------------------------------------------------------------ */
  function renderMainView() {
    const conv = getActiveConversation();
    if (!conv) {
      dom.welcomeView.classList.remove('hidden');
      dom.chatView.classList.add('hidden');
      dom.chatTitleBtn.classList.add('hidden');
      dom.exportChatBtn.classList.add('hidden');
      dom.scrollBottomBtn.classList.add('hidden');
      if (state.orbController) state.orbController.resume();
      return;
    }

    if (state.orbController) state.orbController.pause();
    dom.welcomeView.classList.add('hidden');
    dom.chatView.classList.remove('hidden');
    dom.chatTitleBtn.classList.remove('hidden');
    dom.exportChatBtn.classList.remove('hidden');
    dom.chatTitleText.textContent = conv.title || 'New conversation';

    renderMessagesList(conv);
  }

  function buildMessageHtml(msg, isThinking = false) {
    if (msg.role === 'user') {
      if (state.editingMessageId === msg.id) {
        return (
          `<article class="message message--user" data-msg-id="${Markdown.escapeHtml(msg.id)}">` +
            `<div class="edit-msg-box">` +
              `<textarea data-edit-textarea="${Markdown.escapeHtml(msg.id)}" aria-label="Edit message">${Markdown.escapeHtml(msg.content || '')}</textarea>` +
              `<div class="edit-msg-actions">` +
                `<button type="button" class="ghost-btn" data-action="cancel-edit">Cancel</button>` +
                `<button type="button" class="primary-btn" data-action="save-edit" data-msg-id="${Markdown.escapeHtml(msg.id)}">Save &amp; resend</button>` +
              `</div>` +
            `</div>` +
          `</article>`
        );
      }

      const attHtml = Array.isArray(msg.attachments) && msg.attachments.length > 0
        ? `<div class="user-attachments">${msg.attachments
            .map((att) => {
              if (att.kind === 'image' && att.base64 && att.mimeType) {
                return `<img class="msg-att-img" src="data:${Markdown.escapeHtml(att.mimeType)};base64,${att.base64}" alt="${Markdown.escapeHtml(att.name)}" />`;
              }
              return `<span class="msg-att-file">${ICONS.file}<span>${Markdown.escapeHtml(att.name)}</span></span>`;
            })
            .join('')}</div>`
        : '';

      const bubbleHtml = msg.content && msg.content.trim()
        ? `<div class="user-bubble">${Markdown.escapeHtml(msg.content)}</div>`
        : '';

      return (
        `<article class="message message--user" data-msg-id="${Markdown.escapeHtml(msg.id)}">` +
          `<div class="user-bubble-wrap">` +
            attHtml +
            bubbleHtml +
            `<div class="message-hover-meta">` +
              `<button type="button" class="msg-action-btn" data-action="copy-msg" data-msg-id="${Markdown.escapeHtml(msg.id)}" title="Copy message">${ICONS.copy}<span>Copy</span></button>` +
              `<button type="button" class="msg-action-btn" data-action="edit-msg" data-msg-id="${Markdown.escapeHtml(msg.id)}" title="Edit & resend">${ICONS.pencil}<span>Edit</span></button>` +
            `</div>` +
          `</div>` +
        `</article>`
      );
    }

    // Assistant Setup Card (when no API key configured)
    if (msg.isSetupCard) {
      return (
        `<article class="message message--assistant" data-msg-id="${Markdown.escapeHtml(msg.id)}">` +
          `<div class="assistant-row">` +
            `<div class="assistant-avatar">${ICONS.nexaSpark}</div>` +
            `<div class="assistant-body">` +
              `<div class="assistant-header"><span class="assistant-name">MANDY</span><span class="assistant-model-pill">Setup required</span></div>` +
              `<div class="inline-card">` +
                `<div class="inline-card__title">Connect your Google Gemini API key</div>` +
                `<p class="inline-card__desc">Paste your API key below to unlock live Gemini streaming. It stays locally in your browser's <code>localStorage</code> and your prompt will run automatically.</p>` +
                `<form class="inline-card__form" data-action="inline-key-form" data-msg-id="${Markdown.escapeHtml(msg.id)}">` +
                  `<input type="password" class="setting-input" placeholder="AIzaSy..." autocomplete="off" spellcheck="false" required />` +
                  `<button type="submit" class="primary-btn">Save &amp; Send</button>` +
                `</form>` +
                `<p class="setting-helper" style="margin-top:10px;">Need a free key? <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Create one in Google AI Studio ↗</a></p>` +
              `</div>` +
            `</div>` +
          `</div>` +
        `</article>`
      );
    }

    // Assistant Error Card
    if (msg.isError) {
      return (
        `<article class="message message--assistant" data-msg-id="${Markdown.escapeHtml(msg.id)}">` +
          `<div class="assistant-row">` +
            `<div class="assistant-avatar">${ICONS.nexaSpark}</div>` +
            `<div class="assistant-body">` +
              `<div class="assistant-header"><span class="assistant-name">MANDY</span><span class="assistant-model-pill">Error</span></div>` +
              `<div class="inline-card inline-card--error">` +
                `<div class="inline-card__title">MANDY couldn't reach Gemini</div>` +
                `<p class="inline-card__desc">${Markdown.escapeHtml(msg.content || 'An unexpected error occurred.')}</p>` +
                `<div style="display:flex;gap:8px;flex-wrap:wrap;">` +
                  `<button type="button" class="primary-btn" data-action="regen-msg" data-msg-id="${Markdown.escapeHtml(msg.id)}">Retry request</button>` +
                  `<button type="button" class="ghost-btn" data-action="open-settings">Check API settings</button>` +
                `</div>` +
              `</div>` +
            `</div>` +
          `</div>` +
        `</article>`
      );
    }

    // Normal Assistant Message (or streaming / thinking state)
    const modelPill = msg.model ? `<span class="assistant-model-pill">${Markdown.escapeHtml(msg.model)}</span>` : '';
    let contentHtml = '';
    if (isThinking && !msg.content) {
      contentHtml = `<div class="typing-indicator" aria-label="MANDY is thinking"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></div>`;
    } else {
      contentHtml = `<div class="markdown-content">${Markdown.render(msg.content || '')}${isThinking ? '<span class="streaming-cursor"></span>' : ''}</div>`;
    }

    const actionsHtml = isThinking
      ? ''
      : (
        `<div class="message-actions always-visible">` +
          `<button type="button" class="msg-action-btn" data-action="copy-msg" data-msg-id="${Markdown.escapeHtml(msg.id)}" title="Copy response" aria-label="Copy response">${ICONS.copy}<span>Copy</span></button>` +
          `<button type="button" class="msg-action-btn" data-action="regen-msg" data-msg-id="${Markdown.escapeHtml(msg.id)}" title="Regenerate response" aria-label="Regenerate response">${ICONS.regen}<span>Regenerate</span></button>` +
          `<button type="button" class="msg-action-btn ${msg.feedback === 'up' ? 'is-active-up' : ''}" data-action="feedback-up" data-msg-id="${Markdown.escapeHtml(msg.id)}" title="Helpful response" aria-label="Thumbs up">${ICONS.thumbUp}</button>` +
          `<button type="button" class="msg-action-btn ${msg.feedback === 'down' ? 'is-active-down' : ''}" data-action="feedback-down" data-msg-id="${Markdown.escapeHtml(msg.id)}" title="Needs improvement" aria-label="Thumbs down">${ICONS.thumbDown}</button>` +
        `</div>`
      );

    return (
      `<article class="message message--assistant" data-msg-id="${Markdown.escapeHtml(msg.id)}">` +
        `<div class="assistant-row">` +
          `<div class="assistant-avatar ${isThinking ? 'is-thinking' : ''}">${ICONS.nexaSpark}</div>` +
          `<div class="assistant-body">` +
            `<div class="assistant-header"><span class="assistant-name">MANDY</span>${modelPill}</div>` +
            contentHtml +
            actionsHtml +
          `</div>` +
        `</div>` +
      `</article>`
    );
  }

  function renderMessagesList(conv) {
    const html = (conv.messages || [])
      .map((msg) => buildMessageHtml(msg, false))
      .join('');
    dom.messagesList.innerHTML = html;
  }

  function updateAssistantMessageDom(msg, isThinking) {
    const existing = dom.messagesList.querySelector(`[data-msg-id="${msg.id}"]`);
    const markup = buildMessageHtml(msg, isThinking);
    if (existing) {
      const temp = document.createElement('div');
      temp.innerHTML = markup;
      existing.replaceWith(temp.firstElementChild);
    } else {
      dom.messagesList.insertAdjacentHTML('beforeend', markup);
    }
  }

  /* ------------------------------------------------------------------------
     Sending, Streaming, Regenerating & Editing
     ------------------------------------------------------------------------ */
  function abortActiveStream() {
    if (state.abortController) {
      state.abortController.abort();
      state.abortController = null;
    }
    state.isStreaming = false;
    updateSendButtonState();
  }

  async function sendMessage(overrideText = null, options = {}) {
    if (state.isStreaming && !options.allowReplace) return;

    const text = overrideText !== null ? String(overrideText).trim() : dom.messageInput.value.trim();
    const attachments = overrideText !== null ? (options.attachments || []) : [...state.pendingAttachments];

    if (!text && attachments.length === 0) return;

    // Ensure active conversation exists
    let conv = getActiveConversation();
    if (!conv) {
      conv = {
        id: Storage.generateId('chat'),
        title: Storage.deriveTitle(text || (attachments[0] ? attachments[0].name : 'New conversation')),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: []
      };
      state.conversations.unshift(conv);
      state.activeChatId = conv.id;
    }

    // Clear composer if sending from input box
    if (overrideText === null) {
      dom.messageInput.value = '';
      state.pendingAttachments = [];
      renderPendingAttachments();
      autoResizeTextarea();
    }

    // Append user turn
    const userMsg = {
      id: Storage.generateId('msg'),
      role: 'user',
      content: text,
      attachments,
      timestamp: Date.now()
    };
    conv.messages.push(userMsg);
    conv.updatedAt = Date.now();
    Storage.saveConversations(state.conversations);

    renderHistory();
    renderMainView();
    state.userNearBottom = true;
    scrollToBottom(true);

    await runAssistantTurn(conv);
  }

  async function runAssistantTurn(conv, options = {}) {
    const { isRegenerate = false, lastUserMessage = null } = options;
    const modelId = state.backendHealth.model || Storage.getEffectiveModel(state.settings);
    const modelLabel = Storage.formatModelLabel(modelId);

    // Build history context prior to this assistant turn
    const allCleanMessages = conv.messages.filter((m) => !m.isError && !m.isSetupCard);
    const lastMsg = lastUserMessage || allCleanMessages[allCleanMessages.length - 1];
    const priorHistory = isRegenerate
      ? allCleanMessages
      : allCleanMessages.slice(0, -1);

    const assistantMsg = {
      id: Storage.generateId('msg'),
      role: 'assistant',
      content: '',
      model: modelLabel,
      feedback: null,
      timestamp: Date.now()
    };
    conv.messages.push(assistantMsg);

    state.isStreaming = true;
    state.abortController = new AbortController();
    updateSendButtonState();
    updateAssistantMessageDom(assistantMsg, true);
    scrollToBottom(true);

    const animateTextReveal = async (fullText, signal) => {
      if (state.settings.streaming === false || fullText.length < 30) {
        assistantMsg.content = fullText;
        updateAssistantMessageDom(assistantMsg, false);
        scrollToBottom(false);
        return;
      }

      const step = Math.max(4, Math.ceil(fullText.length / 75));
      for (let i = step; i < fullText.length; i += step) {
        if (signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        assistantMsg.content = fullText.slice(0, i);
        updateAssistantMessageDom(assistantMsg, true);
        scrollToBottom(false);
        await new Promise((r) => setTimeout(r, 16));
      }
      assistantMsg.content = fullText;
      updateAssistantMessageDom(assistantMsg, false);
      scrollToBottom(false);
    };

    try {
      const responseData = isRegenerate
        ? await Gemini.regenerate({
            conversationId: conv.id,
            history: priorHistory,
            settings: state.settings,
            signal: state.abortController.signal
          })
        : await Gemini.sendMessage({
            conversationId: conv.id,
            message: lastMsg ? lastMsg.content : '',
            attachments: lastMsg ? lastMsg.attachments || [] : [],
            history: priorHistory,
            settings: state.settings,
            signal: state.abortController.signal
          });

      if (responseData.model) {
        assistantMsg.model = Storage.formatModelLabel(responseData.model);
        state.backendHealth.online = true;
        state.backendHealth.geminiConfigured = true;
        state.backendHealth.model = responseData.model;
        syncProfileAndStatusUI();
      }

      const finalText = responseData.reply || '_No text was returned by Gemini._';
      await animateTextReveal(finalText, state.abortController.signal);

      conv.updatedAt = Date.now();
      Storage.saveConversations(state.conversations);
    } catch (err) {
      if (err.name === 'AbortError') {
        if (assistantMsg.content.trim()) {
          assistantMsg.content += '\n\n_Generation stopped._';
          Storage.saveConversations(state.conversations);
          updateAssistantMessageDom(assistantMsg, false);
        } else {
          conv.messages = conv.messages.filter((m) => m.id !== assistantMsg.id);
          Storage.saveConversations(state.conversations);
          renderMessagesList(conv);
        }
        showToast('Generation stopped');
      } else {
        assistantMsg.isError = true;
        assistantMsg.content = err.message || 'Could not complete the request.';
        Storage.saveConversations(state.conversations);
        updateAssistantMessageDom(assistantMsg, false);
        showToast(err.code === 'RATE_LIMITED' ? 'MANDY rate limit reached' : 'MANDY request failed', 'error');
        refreshBackendHealth();
      }
    } finally {
      state.isStreaming = false;
      state.abortController = null;
      updateSendButtonState();
    }
  }

  async function regenerateFromMessage(msgId) {
    if (state.isStreaming) return;
    const conv = getActiveConversation();
    if (!conv) return;

    const idx = conv.messages.findIndex((m) => m.id === msgId);
    if (idx <= 0) return;

    // Remove this assistant message and anything after it, then ask backend to regenerate
    conv.messages = conv.messages.slice(0, idx);
    Storage.saveConversations(state.conversations);
    renderMessagesList(conv);
    await runAssistantTurn(conv, { isRegenerate: true });
  }

  async function saveEditedMessage(msgId) {
    const conv = getActiveConversation();
    if (!conv) return;
    const ta = dom.messagesList.querySelector(`[data-edit-textarea="${msgId}"]`);
    if (!ta) return;
    const nextText = ta.value.trim();
    if (!nextText) return;

    const idx = conv.messages.findIndex((m) => m.id === msgId);
    if (idx === -1) return;

    conv.messages[idx].content = nextText;
    conv.messages = conv.messages.slice(0, idx + 1);
    conv.updatedAt = Date.now();
    state.editingMessageId = null;
    Storage.saveConversations(state.conversations);
    renderMessagesList(conv);
    await runAssistantTurn(conv);
  }

  /* ------------------------------------------------------------------------
     File Attachments (Images & Text/Code Files)
     ------------------------------------------------------------------------ */
  function readFileAsAttachment(file) {
    return new Promise((resolve, reject) => {
      const maxSize = 6 * 1024 * 1024; // 6 MB safety cap
      if (file.size > maxSize) {
        reject(new Error(`${file.name} exceeds 6 MB limit.`));
        return;
      }

      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          const base64 = dataUrl.split(',')[1] || '';
          resolve({
            id: Storage.generateId('att'),
            kind: 'image',
            name: file.name,
            mimeType: file.type,
            base64
          });
        };
        reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
        reader.readAsDataURL(file);
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          resolve({
            id: Storage.generateId('att'),
            kind: 'text',
            name: file.name,
            mimeType: file.type || 'text/plain',
            textContent: String(reader.result || '').slice(0, 60000)
          });
        };
        reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
        reader.readAsText(file);
      }
    });
  }

  function renderPendingAttachments() {
    if (state.pendingAttachments.length === 0) {
      dom.attachmentsBar.classList.add('hidden');
      dom.attachmentsBar.innerHTML = '';
      updateSendButtonState();
      return;
    }

    dom.attachmentsBar.classList.remove('hidden');
    dom.attachmentsBar.innerHTML = state.pendingAttachments
      .map((att) => {
        const thumb =
          att.kind === 'image'
            ? `<img class="att-chip__thumb" src="data:${Markdown.escapeHtml(att.mimeType)};base64,${att.base64}" alt="" />`
            : ICONS.file;
        return (
          `<span class="att-chip">` +
            thumb +
            `<span class="att-chip__name">${Markdown.escapeHtml(att.name)}</span>` +
            `<button type="button" class="att-chip__remove" data-action="remove-att" data-att-id="${att.id}" aria-label="Remove ${Markdown.escapeHtml(att.name)}">${ICONS.closeX}</button>` +
          `</span>`
        );
      })
      .join('');
    updateSendButtonState();
  }

  async function handleFileSelection(fileList) {
    const files = Array.from(fileList || []);
    for (const file of files) {
      if (state.pendingAttachments.length >= 5) {
        showToast('Maximum 5 attachments per message', 'error');
        break;
      }
      try {
        const att = await readFileAsAttachment(file);
        state.pendingAttachments.push(att);
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
    dom.fileInput.value = '';
    renderPendingAttachments();
  }

  /* ------------------------------------------------------------------------
     Voice Input (Web Speech API)
     ------------------------------------------------------------------------ */
  function toggleVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice input is not supported in this browser', 'error');
      return;
    }

    if (state.isListening && state.recognition) {
      state.recognition.stop();
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = navigator.language || 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;

    const baseText = dom.messageInput.value ? `${dom.messageInput.value.trim()} ` : '';

    recognition.onstart = () => {
      state.isListening = true;
      dom.micBtn.classList.add('is-listening');
      showToast('Listening... speak now');
    };

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      dom.messageInput.value = baseText + transcript;
      autoResizeTextarea();
    };

    recognition.onerror = (event) => {
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        showToast(`Voice error: ${event.error}`, 'error');
      }
    };

    recognition.onend = () => {
      state.isListening = false;
      state.recognition = null;
      dom.micBtn.classList.remove('is-listening');
      dom.messageInput.focus();
    };

    state.recognition = recognition;
    try {
      recognition.start();
    } catch {
      state.isListening = false;
      dom.micBtn.classList.remove('is-listening');
    }
  }

  /* ------------------------------------------------------------------------
     Settings Modal
     ------------------------------------------------------------------------ */
  function openSettingsModal() {
    const s = state.settings;
    // API key lives securely in the backend .env (never in browser storage)
    dom.apiKeyInput.value = '';
    dom.apiKeyInput.disabled = true;
    dom.apiKeyInput.placeholder = 'Managed securely in server .env';
    dom.toggleApiKeyVisBtn.disabled = true;
    dom.toggleApiKeyVisBtn.textContent = 'Server';

    const presetModels = ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash', 'gemini-1.5-pro'];
    const activeModel = state.backendHealth.model || s.model;
    if (presetModels.includes(activeModel)) {
      dom.modelSelect.value = activeModel;
      dom.customModelGroup.classList.add('hidden');
    } else {
      dom.modelSelect.value = 'custom';
      dom.customModelInput.value = activeModel || '';
      dom.customModelGroup.classList.remove('hidden');
    }

    dom.displayNameInput.value = s.displayName || 'Creator';
    dom.temperatureSlider.value = typeof s.temperature === 'number' ? s.temperature : 0.7;
    dom.temperatureValue.textContent = Number(dom.temperatureSlider.value).toFixed(1);
    dom.systemPromptInput.value = s.systemInstruction || '';
    dom.streamingToggle.checked = s.streaming !== false;
    applyTheme(s.theme || 'dark');
    dom.apiTestStatus.classList.add('hidden');
    dom.apiTestStatus.textContent = '';

    dom.settingsModal.classList.remove('hidden');
    closeMobileDrawer();
  }

  function closeSettingsModal() {
    dom.settingsModal.classList.add('hidden');
  }

  function saveSettingsFromModal() {
    const modelChoice = dom.modelSelect.value;
    const nextSettings = {
      model: modelChoice,
      customModel: dom.customModelInput.value.trim(),
      displayName: dom.displayNameInput.value.trim() || 'Creator',
      temperature: parseFloat(dom.temperatureSlider.value),
      systemInstruction: dom.systemPromptInput.value.trim(),
      streaming: dom.streamingToggle.checked,
      theme: state.settings.theme || 'light'
    };

    state.settings = Storage.saveSettings(nextSettings);
    syncProfileAndStatusUI();
    closeSettingsModal();
    showToast('Settings saved', 'success');
  }

  async function runConnectionTest() {
    dom.apiTestStatus.className = 'api-test-status is-pending';
    dom.apiTestStatus.textContent = 'Checking MANDY server and Gemini API...';
    dom.apiTestStatus.classList.remove('hidden');
    dom.testApiKeyBtn.disabled = true;

    const result = await Gemini.testConnection();
    dom.testApiKeyBtn.disabled = false;
    dom.apiTestStatus.className = `api-test-status ${result.ok ? 'is-ok' : 'is-err'}`;
    dom.apiTestStatus.textContent = result.message;
    refreshBackendHealth();
  }

  /* ------------------------------------------------------------------------
     Event Delegation & Listeners
     ------------------------------------------------------------------------ */
  function bindEvents() {
    // Sidebar controls
    dom.sidebarCollapseBtn.addEventListener('click', toggleSidebar);
    dom.mobileMenuBtn.addEventListener('click', toggleSidebar);
    dom.sidebarBackdrop.addEventListener('click', closeMobileDrawer);
    dom.brandHomeBtn.addEventListener('click', startNewChat);
    dom.newChatBtn.addEventListener('click', startNewChat);

    // History Search
    dom.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderHistory();
    });
    dom.searchClearBtn.addEventListener('click', () => {
      state.searchQuery = '';
      dom.searchInput.value = '';
      renderHistory();
      dom.searchInput.focus();
    });

    // History List Delegation
    dom.historyContainer.addEventListener('click', (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        e.stopPropagation();
        const chatId = actionBtn.dataset.chatId;
        if (actionBtn.dataset.action === 'rename-chat') renameConversation(chatId);
        if (actionBtn.dataset.action === 'delete-chat') deleteConversation(chatId);
        return;
      }
      const item = e.target.closest('.history-item');
      if (item && item.dataset.chatId) {
        openConversation(item.dataset.chatId);
      }
    });

    dom.historyContainer.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.classList.contains('history-item')) {
        openConversation(e.target.dataset.chatId);
      }
    });

    // Topbar actions
    dom.chatTitleBtn.addEventListener('click', () => {
      if (state.activeChatId) renameConversation(state.activeChatId);
    });
    dom.exportChatBtn.addEventListener('click', () => {
      const conv = getActiveConversation();
      if (!conv) return;
      const md = Storage.exportConversationMarkdown(conv);
      const slug = (conv.title || 'mandy-chat').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
      Storage.downloadFile(`${slug || 'mandy-chat'}.md`, md, 'text/markdown;charset=utf-8');
      showToast('Exported conversation as Markdown', 'success');
    });

    // Settings triggers
    dom.themeToggleBtn.addEventListener('click', () => {
      const currentResolved = resolveTheme(state.settings.theme || 'light');
      const nextTheme = currentResolved === 'dark' ? 'light' : 'dark';
      state.settings = Storage.saveSettings({ ...state.settings, theme: nextTheme });
      applyTheme(nextTheme);
    });
    dom.appearanceControl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-theme-choice]');
      if (!btn) return;
      const choice = btn.dataset.themeChoice;
      state.settings = Storage.saveSettings({ ...state.settings, theme: choice });
      applyTheme(choice);
    });
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if ((state.settings.theme || 'light') === 'system') applyTheme('system');
      });
    }
    dom.openSettingsBtn.addEventListener('click', openSettingsModal);
    dom.profileBtn.addEventListener('click', openSettingsModal);
    dom.geminiStatusBadge.addEventListener('click', openSettingsModal);
    dom.closeSettingsBtn.addEventListener('click', closeSettingsModal);
    dom.cancelSettingsBtn.addEventListener('click', closeSettingsModal);
    dom.saveSettingsBtn.addEventListener('click', saveSettingsFromModal);
    dom.settingsModal.addEventListener('click', (e) => {
      if (e.target === dom.settingsModal) closeSettingsModal();
    });

    dom.toggleApiKeyVisBtn.addEventListener('click', () => {
      const isHidden = dom.apiKeyInput.type === 'password';
      dom.apiKeyInput.type = isHidden ? 'text' : 'password';
      dom.toggleApiKeyVisBtn.textContent = isHidden ? 'Hide' : 'Show';
    });
    dom.testApiKeyBtn.addEventListener('click', runConnectionTest);

    dom.modelSelect.addEventListener('change', () => {
      dom.customModelGroup.classList.toggle('hidden', dom.modelSelect.value !== 'custom');
    });
    dom.temperatureSlider.addEventListener('input', () => {
      dom.temperatureValue.textContent = Number(dom.temperatureSlider.value).toFixed(1);
    });

    dom.exportAllBtn.addEventListener('click', () => {
      Storage.downloadFile(
        `mandy-history-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(state.conversations, null, 2),
        'application/json'
      );
      showToast('Exported all conversations', 'success');
    });

    dom.clearAllChatsBtn.addEventListener('click', () => {
      if (!state.conversations.length) {
        showToast('History is already empty');
        return;
      }
      if (!window.confirm('Delete all conversations permanently? Your API key and settings will be preserved.')) {
        return;
      }
      abortActiveStream();
      // Reset all conversations on the backend cleanly
      for (const c of state.conversations) {
        Gemini.resetConversation(c.id).catch(() => {});
      }
      state.conversations = [];
      state.activeChatId = null;
      Storage.saveConversations([]);
      renderHistory();
      renderMainView();
      closeSettingsModal();
      showToast('All conversations cleared');
    });

    // Messages List Event Delegation
    dom.messagesList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const msgId = btn.dataset.msgId;

      if (action === 'copy-code') {
        const block = btn.closest('.code-block');
        const raw = block ? block.getAttribute('data-code') || '' : '';
        // Decode HTML entities cleanly using temporary textarea
        const decoder = document.createElement('textarea');
        decoder.innerHTML = raw;
        copyToClipboard(decoder.value).then(() => {
          btn.classList.add('is-copied');
          btn.innerHTML = `${ICONS.check}<span>Copied</span>`;
          setTimeout(() => {
            btn.classList.remove('is-copied');
            btn.innerHTML = `${ICONS.copy}<span>Copy</span>`;
          }, 1600);
        });
        return;
      }

      if (action === 'open-settings') {
        openSettingsModal();
        return;
      }

      const conv = getActiveConversation();
      if (!conv) return;
      const msg = conv.messages.find((m) => m.id === msgId);

      if (action === 'copy-msg' && msg) {
        copyToClipboard(msg.content || '').then(() => {
          btn.classList.add('is-copied');
          const label = btn.querySelector('span');
          if (label) label.textContent = 'Copied';
          setTimeout(() => {
            btn.classList.remove('is-copied');
            if (label) label.textContent = 'Copy';
          }, 1500);
        });
      } else if (action === 'regen-msg') {
        regenerateFromMessage(msgId);
      } else if ((action === 'feedback-up' || action === 'feedback-down') && msg) {
        const nextVal = action === 'feedback-up' ? 'up' : 'down';
        msg.feedback = msg.feedback === nextVal ? null : nextVal;
        Storage.saveConversations(state.conversations);
        updateAssistantMessageDom(msg, false);
        if (msg.feedback === 'up') showToast('Thanks for the positive feedback', 'success');
        if (msg.feedback === 'down') showToast('Feedback noted — try regenerating');
      } else if (action === 'edit-msg') {
        state.editingMessageId = msgId;
        renderMessagesList(conv);
        const ta = dom.messagesList.querySelector(`[data-edit-textarea="${msgId}"]`);
        if (ta) {
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      } else if (action === 'cancel-edit') {
        state.editingMessageId = null;
        renderMessagesList(conv);
      } else if (action === 'save-edit') {
        saveEditedMessage(msgId);
      }
    });

    // Legacy inline key submit redirected to backend settings (never stores key in browser)
    dom.messagesList.addEventListener('submit', (e) => {
      const form = e.target.closest('[data-action="inline-key-form"]');
      if (!form) return;
      e.preventDefault();
      showToast('Add GEMINI_API_KEY in server .env and restart the backend', 'info');
      openSettingsModal();
    });

    // Composer Input & Controls
    dom.messageInput.addEventListener('input', autoResizeTextarea);
    dom.messageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!state.isStreaming) sendMessage();
      }
    });

    dom.sendBtn.addEventListener('click', () => {
      if (state.isStreaming) {
        abortActiveStream();
      } else {
        sendMessage();
      }
    });

    dom.attachBtn.addEventListener('click', () => dom.fileInput.click());
    dom.fileInput.addEventListener('change', (e) => handleFileSelection(e.target.files));
    dom.attachmentsBar.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-action="remove-att"]');
      if (!removeBtn) return;
      const attId = removeBtn.dataset.attId;
      state.pendingAttachments = state.pendingAttachments.filter((a) => a.id !== attId);
      renderPendingAttachments();
    });

    // Paste images directly into composer
    dom.messageInput.addEventListener('paste', (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const files = items
        .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
        .map((it) => it.getAsFile())
        .filter(Boolean);
      if (files.length > 0) {
        handleFileSelection(files);
      }
    });

    dom.micBtn.addEventListener('click', toggleVoiceInput);

    // Scroll management
    dom.workspaceScroll.addEventListener('scroll', updateScrollBottomBtn, { passive: true });
    dom.scrollBottomBtn.addEventListener('click', () => {
      state.userNearBottom = true;
      dom.workspaceScroll.scrollTo({ top: dom.workspaceScroll.scrollHeight, behavior: 'smooth' });
    });

    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        startNewChat();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        startNewChat();
      } else if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
      } else if (e.key === 'Escape') {
        if (!dom.settingsModal.classList.contains('hidden')) {
          closeSettingsModal();
        } else if (dom.appShell.classList.contains('mobile-drawer-open')) {
          closeMobileDrawer();
        } else if (state.isStreaming) {
          abortActiveStream();
        }
      }
    });
  }

  // Boot once DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
