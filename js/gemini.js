/* ==========================================================================
   MANDY — Backend API Client (Fetch API)
   Communicates exclusively with the Node.js/Express backend.
   No Gemini API keys are stored, read, or transmitted by the frontend.
   ========================================================================== */

(function (global) {
  function resolveApiBase() {
    if (typeof global.NEXA_API_BASE === 'string' && global.NEXA_API_BASE.trim()) {
      return global.NEXA_API_BASE.trim().replace(/\/$/, '');
    }
    const loc = global.location;
    if (loc && loc.protocol.startsWith('http') && (loc.port === '5000' || !loc.port)) {
      return `${loc.origin}/api`;
    }
    return 'http://localhost:5000/api';
  }

  async function requestJson(endpoint, { method = 'GET', body, signal } = {}) {
    const base = resolveApiBase();
    const url = `${base}${endpoint}`;

    const fetchOptions = {
      method,
      headers: {
        'Content-Type': 'application/json'
      },
      signal
    };

    if (body !== undefined) {
      fetchOptions.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetch(url, fetchOptions);
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      const networkErr = new Error(
        'Cannot reach the MANDY backend server. Make sure it is running (npm start on port 5000).'
      );
      networkErr.code = 'BACKEND_UNREACHABLE';
      throw networkErr;
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      // Non-JSON response
    }

    if (!response.ok || (data && data.success === false)) {
      const msg =
        (data && data.error && data.error.message) ||
        `Server returned HTTP ${response.status}.`;
      const apiErr = new Error(msg);
      apiErr.status = response.status;
      apiErr.code = (data && data.error && data.error.code) || 'API_ERROR';
      throw apiErr;
    }

    return data;
  }

  function buildHistoryPayload(messages) {
    return (messages || [])
      .filter((m) => !m.isError && !m.isSetupCard)
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        content: m.content || '',
        attachments: m.role === 'user' ? m.attachments || [] : []
      }));
  }

  async function checkHealth(deep = false) {
    const qs = deep ? '?check=gemini' : '';
    return requestJson(`/health${qs}`, { method: 'GET' });
  }

  async function sendMessage({ conversationId, message, attachments, history, settings, signal }) {
    return requestJson('/chat', {
      method: 'POST',
      signal,
      body: {
        conversationId,
        message,
        attachments: attachments || [],
        history: buildHistoryPayload(history),
        systemInstruction: settings && settings.systemInstruction ? settings.systemInstruction : undefined,
        temperature:
          settings && typeof settings.temperature === 'number' ? settings.temperature : undefined
      }
    });
  }

  async function regenerate({ conversationId, history, settings, signal }) {
    return requestJson('/chat/regenerate', {
      method: 'POST',
      signal,
      body: {
        conversationId,
        history: buildHistoryPayload(history),
        systemInstruction: settings && settings.systemInstruction ? settings.systemInstruction : undefined,
        temperature:
          settings && typeof settings.temperature === 'number' ? settings.temperature : undefined
      }
    });
  }

  async function resetConversation(conversationId) {
    if (!conversationId) return { success: true };
    return requestJson('/chat/reset', {
      method: 'POST',
      body: { conversationId }
    });
  }

  async function testConnection() {
    try {
      const data = await checkHealth(true);
      if (data.gemini && data.gemini.reachable) {
        return { ok: true, message: data.gemini.message || `Connected to ${data.model}.` };
      }
      if (!data.geminiConfigured) {
        return {
          ok: false,
          message: 'Backend is running, but GEMINI_API_KEY is not set in server .env yet.'
        };
      }
      return {
        ok: false,
        message: (data.gemini && data.gemini.message) || 'Backend could not reach Gemini API.'
      };
    } catch (err) {
      return { ok: false, message: err.message || 'Backend server is unreachable.' };
    }
  }

  global.NexaGemini = {
    getApiBase: resolveApiBase,
    checkHealth,
    sendMessage,
    regenerate,
    resetConversation,
    testConnection
  };
})(window);
