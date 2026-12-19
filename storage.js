/* ==========================================================================
   MANDY — Local Storage & Conversation Persistence (Static Frontend)
   ========================================================================== */

(function (global) {
  const KEYS = {
    conversations: 'nexa_ai_conversations_v1',
    settings: 'nexa_ai_settings_v1',
    sidebarCollapsed: 'nexa_ai_sidebar_collapsed_v1'
  };

  const configDefaultModel =
    global.MANDY_CONFIG && global.MANDY_CONFIG.DEFAULT_MODEL
      ? global.MANDY_CONFIG.DEFAULT_MODEL
      : 'gemini-3.5-flash-lite';

  const DEFAULT_SETTINGS = {
    apiKey: '',
    model: configDefaultModel,
    customModel: '',
    displayName: 'Creator',
    temperature: 0.7,
    systemInstruction:
      'You are MANDY, an incisive, creative, and deeply capable AI assistant powered by Google Gemini. Write clearly with refined structure, crisp Markdown formatting when helpful, and practical, direct answers.',
    streaming: true,
    theme: 'dark'
  };

  function generateId(prefix = 'id') {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return `${prefix}_${global.crypto.randomUUID().slice(0, 12)}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function safeReadJSON(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function safeWriteJSON(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn('MANDY storage write failed:', err);
      return false;
    }
  }

  const DEPRECATED_MODELS = new Set([
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.5-pro',
    'gemini-2.0-flash',
    'gemini-1.5-pro'
  ]);

  function getSettings() {
    const stored = safeReadJSON(KEYS.settings, {});
    const merged = { ...DEFAULT_SETTINGS, ...stored };
    if (DEPRECATED_MODELS.has(merged.model)) {
      merged.model = DEFAULT_SETTINGS.model;
      safeWriteJSON(KEYS.settings, merged);
    }
    return merged;
  }

  function saveSettings(next) {
    const merged = { ...DEFAULT_SETTINGS, ...next };
    safeWriteJSON(KEYS.settings, merged);
    return merged;
  }

  function getEffectiveApiKey(settings) {
    const localKey = settings && typeof settings.apiKey === 'string' ? settings.apiKey.trim() : '';
    if (localKey) return localKey;
    const configKey =
      global.MANDY_CONFIG && typeof global.MANDY_CONFIG.GEMINI_API_KEY === 'string'
        ? global.MANDY_CONFIG.GEMINI_API_KEY.trim()
        : '';
    return configKey;
  }

  function getEffectiveModel(settings) {
    if (!settings) return DEFAULT_SETTINGS.model;
    if (settings.model === 'custom' && settings.customModel && settings.customModel.trim()) {
      return settings.customModel.trim();
    }
    return settings.model || DEFAULT_SETTINGS.model;
  }

  function formatModelLabel(modelId) {
    const map = {
      'gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
      'gemini-3.5-flash': 'Gemini 3.5 Flash',
      'gemini-3.1-flash-lite': 'Gemini 3.1 Flash-Lite'
    };
    return map[modelId] || modelId;
  }

  function getConversations() {
    const list = safeReadJSON(KEYS.conversations, []);
    if (!Array.isArray(list)) return [];
    return list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  }

  function saveConversations(list) {
    if (safeWriteJSON(KEYS.conversations, list)) return true;
    const trimmed = list.map((conv) => ({
      ...conv,
      messages: (conv.messages || []).map((msg) => ({
        ...msg,
        attachments: (msg.attachments || []).map((att) =>
          att.kind === 'image' ? { name: att.name, mimeType: att.mimeType, kind: 'image', omitted: true } : att
        )
      }))
    }));
    return safeWriteJSON(KEYS.conversations, trimmed);
  }

  function deriveTitle(text) {
    const clean = (text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return 'New conversation';
    return clean.length > 46 ? `${clean.slice(0, 46).trimEnd()}…` : clean;
  }

  function groupConversationsByDate(conversations) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dayMs = 86400000;
    const startOfYesterday = startOfToday - dayMs;
    const startOfWeek = startOfToday - 7 * dayMs;

    const groups = [
      { label: 'Today', items: [] },
      { label: 'Yesterday', items: [] },
      { label: 'Previous 7 Days', items: [] },
      { label: 'Older', items: [] }
    ];

    for (const conv of conversations) {
      const ts = conv.updatedAt || conv.createdAt || Date.now();
      if (ts >= startOfToday) {
        groups[0].items.push(conv);
      } else if (ts >= startOfYesterday) {
        groups[1].items.push(conv);
      } else if (ts >= startOfWeek) {
        groups[2].items.push(conv);
      } else {
        groups[3].items.push(conv);
      }
    }

    return groups.filter((g) => g.items.length > 0);
  }

  function getSidebarCollapsed() {
    try {
      return global.localStorage.getItem(KEYS.sidebarCollapsed) === '1';
    } catch {
      return false;
    }
  }

  function setSidebarCollapsed(collapsed) {
    try {
      global.localStorage.setItem(KEYS.sidebarCollapsed, collapsed ? '1' : '0');
    } catch {
      // Ignore
    }
  }

  function exportConversationMarkdown(conv) {
    const lines = [
      `# ${conv.title || 'MANDY Conversation'}`,
      '',
      `_Exported on ${new Date().toLocaleString()} · Powered by Google Gemini_`,
      ''
    ];
    for (const msg of conv.messages || []) {
      const roleLabel = msg.role === 'user' ? '### You' : `### MANDY${msg.model ? ` (${msg.model})` : ''}`;
      lines.push(roleLabel, '', msg.content || '', '');
    }
    return lines.join('\n');
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  global.NexaStorage = {
    DEFAULT_SETTINGS,
    generateId,
    getSettings,
    saveSettings,
    getEffectiveApiKey,
    getEffectiveModel,
    formatModelLabel,
    getConversations,
    saveConversations,
    deriveTitle,
    groupConversationsByDate,
    getSidebarCollapsed,
    setSidebarCollapsed,
    exportConversationMarkdown,
    downloadFile
  };
})(window);

