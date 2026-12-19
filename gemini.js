/* ==========================================================================
   MANDY — Direct Google Gemini REST API Client (Fetch API)
   Zero backend required · Uses generateContent REST endpoint directly.
   ========================================================================== */

(function (global) {
  const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

  function buildContents(messages) {
    const contents = [];

    for (const msg of messages || []) {
      if (msg.isError || msg.isSetupCard) continue;

      const role = msg.role === 'assistant' || msg.role === 'model' ? 'model' : 'user';
      const parts = [];

      if (role === 'user' && Array.isArray(msg.attachments)) {
        for (const att of msg.attachments) {
          if (att.kind === 'image' && att.base64 && att.mimeType) {
            parts.push({
              inlineData: {
                mimeType: att.mimeType,
                data: att.base64
              }
            });
          } else if (att.kind === 'text' && typeof att.textContent === 'string') {
            parts.push({
              text: `\n\n--- Attached file: ${att.name} ---\n${att.textContent}\n--- End of ${att.name} ---\n`
            });
          }
        }
      }

      if (typeof msg.content === 'string' && msg.content.trim()) {
        parts.push({ text: msg.content });
      }

      if (parts.length > 0) {
        contents.push({ role, parts });
      }
    }

    return contents;
  }

  function buildPayload(messages, settings) {
    const payload = {
      contents: buildContents(messages),
      generationConfig: {
        temperature:
          settings && typeof settings.temperature === 'number' ? settings.temperature : 0.7
      }
    };

    if (settings && settings.systemInstruction && settings.systemInstruction.trim()) {
      payload.systemInstruction = {
        parts: [{ text: settings.systemInstruction.trim() }]
      };
    }

    return payload;
  }

  function extractTextFromResponse(json) {
    const candidate = json && json.candidates && json.candidates[0];
    if (!candidate || !candidate.content || !Array.isArray(candidate.content.parts)) {
      return '';
    }
    return candidate.content.parts
      .map((p) => (typeof p.text === 'string' ? p.text : ''))
      .join('');
  }

  function parseApiError(status, bodyText) {
    let serverMsg = '';
    try {
      const parsed = JSON.parse(bodyText);
      serverMsg = parsed && parsed.error && parsed.error.message ? parsed.error.message : '';
    } catch {
      // Fallback below
    }

    if (status === 400) {
      return serverMsg || 'Bad request (400). Please check your message format, API key, or model parameters.';
    }
    if (status === 401 || status === 403) {
      return serverMsg || 'Access denied (403). Your Gemini API key was rejected or lacks permission for this model.';
    }
    if (status === 404) {
      return serverMsg || 'Model not found (404). Make sure the model is set to gemini-3.5-flash-lite in Settings.';
    }
    if (status === 429) {
      return 'Gemini API quota or rate limit exceeded (429). Please wait a moment and try again.';
    }
    if (status >= 500) {
      return `Google Gemini server error (${status}). Please try again in a moment.`;
    }
    return serverMsg || `Gemini API returned HTTP ${status}.`;
  }

  async function generate({ messages, settings, signal }) {
    const apiKey = global.NexaStorage.getEffectiveApiKey(settings);
    if (!apiKey) {
      const err = new Error('MISSING_API_KEY');
      err.code = 'MISSING_API_KEY';
      throw err;
    }

    const model = global.NexaStorage.getEffectiveModel(settings) || 'gemini-3.5-flash-lite';
    const payload = buildPayload(messages, settings);
    if (payload.contents.length === 0) {
      throw new Error('Please enter a message before sending.');
    }

    const url = `${BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal
      });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      throw new Error('Network error while connecting to Google Gemini. Please check your internet connection.');
    }

    if (!res.ok) {
      const text = await res.text();
      const apiErr = new Error(parseApiError(res.status, text));
      apiErr.status = res.status;
      if (res.status === 429) apiErr.code = 'RATE_LIMITED';
      throw apiErr;
    }

    const json = await res.json();
    const reply = extractTextFromResponse(json).trim();
    if (!reply) {
      const finishReason = json && json.candidates && json.candidates[0] && json.candidates[0].finishReason;
      if (finishReason === 'SAFETY') {
        throw new Error('MANDY could not respond because the prompt or output triggered Gemini safety filters.');
      }
      throw new Error('Gemini returned an empty response. Please try rephrasing your question.');
    }

    return { reply, model };
  }

  async function testConnection(apiKey, model) {
    const cleanKey = (apiKey || '').trim() || global.NexaStorage.getEffectiveApiKey();
    if (!cleanKey) {
      return { ok: false, message: 'Enter your Gemini API key first.' };
    }

    const targetModel = model || global.NexaStorage.getEffectiveModel(global.NexaStorage.getSettings());
    try {
      const url = `${BASE_URL}/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(cleanKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Respond with exactly: OK' }] }],
          generationConfig: { maxOutputTokens: 8, temperature: 0 }
        })
      });

      if (!res.ok) {
        const text = await res.text();
        return { ok: false, message: parseApiError(res.status, text) };
      }

      return { ok: true, message: `Connected successfully to ${targetModel}.` };
    } catch (err) {
      return { ok: false, message: (err && err.message) || 'Network error while reaching Gemini API.' };
    }
  }

  global.NexaGemini = {
    generate,
    testConnection
  };
})(window);

