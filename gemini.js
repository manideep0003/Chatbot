/* ==========================================================================
   MANDY — Cloudflare Worker Gemini Client (Fetch API)
   All requests go through the Cloudflare Worker; API keys stay on the server.
   ========================================================================== */

(function (global) {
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
    const model = global.NexaStorage.getEffectiveModel(settings) || 'gemini-3.5-flash-lite';
    const payload = {
      model,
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
    // Support both raw Gemini generateContent responses and simplified { reply / text } wrappers
    if (json && typeof json.reply === 'string') return json.reply;
    if (json && typeof json.text === 'string') return json.text;

    const candidate = json && json.candidates && json.candidates[0];
    if (!candidate || !candidate.content || !Array.isArray(candidate.content.parts)) {
      return '';
    }
    return candidate.content.parts
      .map((p) => (typeof p.text === 'string' ? p.text : ''))
      .join('');
  }

  function parseWorkerError(status, bodyText) {
    let serverMsg = '';
    try {
      const parsed = JSON.parse(bodyText);
      if (parsed && typeof parsed.error === 'string') {
        serverMsg = parsed.error;
      } else if (parsed && parsed.error && parsed.error.message) {
        serverMsg = parsed.error.message;
      } else if (parsed && typeof parsed.message === 'string') {
        serverMsg = parsed.message;
      }
    } catch {
      // Fallback below
    }

    if (status === 400) {
      return serverMsg || 'Bad request (400). Please check your message format or model parameters.';
    }
    if (status === 401 || status === 403) {
      if (serverMsg && serverMsg.toLowerCase().includes('origin')) {
        return `Origin blocked by Cloudflare Worker (${window.location.origin}). Allow this origin in your Worker CORS settings.`;
      }
      return serverMsg || 'Access denied (403) by the Cloudflare Worker or Gemini API.';
    }
    if (status === 404) {
      return serverMsg || 'Gemini model not found (404). Update the model endpoint in your Cloudflare Worker to gemini-3.5-flash-lite.';
    }
    if (status === 429) {
      return 'Gemini API quota or rate limit exceeded (429). Please wait a moment and try again.';
    }
    if (status >= 500) {
      return serverMsg || `Service error (${status}). Please try again in a moment.`;
    }
    return serverMsg || `Worker returned HTTP ${status}.`;
  }

  async function generate({ messages, settings, signal }) {
    const workerUrl = global.NexaStorage.getWorkerUrl();
    const model = global.NexaStorage.getEffectiveModel(settings) || 'gemini-3.5-flash-lite';
    const payload = buildPayload(messages, settings);

    if (payload.contents.length === 0) {
      throw new Error('Please enter a message before sending.');
    }

    let res;
    try {
      res = await fetch(workerUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal
      });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      throw new Error('Network or CORS error while connecting to the MANDY Cloudflare Worker. Please check your connection.');
    }

    if (!res.ok) {
      const text = await res.text();
      const apiErr = new Error(parseWorkerError(res.status, text));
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

  async function testConnection(model) {
    const workerUrl = global.NexaStorage.getWorkerUrl();
    const targetModel = model || global.NexaStorage.getEffectiveModel(global.NexaStorage.getSettings());
    try {
      const res = await fetch(workerUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: targetModel,
          contents: [{ role: 'user', parts: [{ text: 'Respond with exactly: OK' }] }],
          generationConfig: { maxOutputTokens: 8, temperature: 0 }
        })
      });

      if (!res.ok) {
        const text = await res.text();
        return { ok: false, message: parseWorkerError(res.status, text) };
      }

      const json = await res.json();
      const reply = extractTextFromResponse(json).trim();
      if (!reply) {
        return { ok: false, message: 'Worker responded, but Gemini returned an empty reply.' };
      }
      return { ok: true, message: `Connected via Cloudflare Worker (${targetModel}).` };
    } catch (err) {
      return { ok: false, message: (err && err.message) || 'Network error while reaching Cloudflare Worker.' };
    }
  }

  global.NexaGemini = {
    generate,
    testConnection
  };
})(window);
