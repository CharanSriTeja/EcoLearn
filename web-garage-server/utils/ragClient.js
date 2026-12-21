// web-garage-server/utils/ragClient.js

function getRagBaseUrl() {
  return (process.env.RAG_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
}

async function ragRequest(path, { method = 'GET', userId = null, body = undefined, timeoutMs } = {}) {
  const baseUrl = getRagBaseUrl();
  const effectiveTimeout = timeoutMs || Number(process.env.RAG_TIMEOUT_MS) || 30000;
  const headers = { 'Content-Type': 'application/json' };

  if (process.env.RAG_API_KEY) {
    headers['x-rag-key'] = process.env.RAG_API_KEY;
  }
  if (userId) {
    headers['x-user-id'] = String(userId);
  }

  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(effectiveTimeout),
    });
  } catch (networkErr) {
    const err = new Error(
      'EcoGuide AI assistant is currently unavailable. Please make sure the RAG service is running.'
    );
    err.statusCode = 503;
    err.cause = networkErr;
    throw err;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.detail || data.error || 'EcoGuide AI assistant could not process the request.');
    err.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
    throw err;
  }

  return data;
}

module.exports = {
  getRagBaseUrl,
  ragRequest,
};
