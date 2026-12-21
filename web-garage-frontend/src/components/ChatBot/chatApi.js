import api from '../../utils/api';

export const WELCOME_MESSAGE = {
  id: 'welcome',
  text: "Hello! I'm EcoGuide, your NCERT & environmental science assistant. Ask me anything!",
  sender: 'bot',
  sources: [],
  followUps: [],
  created_at: null,
};

export function mapDbMessageToUi(msg) {
  const isUser = msg?.role === 'human' || msg?.role === 'user' || msg?.sender === 'user';
  return {
    id: msg.id,
    text: msg.content ?? msg.text ?? '',
    sender: isUser ? 'user' : 'bot',
    sources: Array.isArray(msg.sources) ? msg.sources : [],
    followUps: Array.isArray(msg.followUps) ? msg.followUps : [],
    created_at: msg.created_at || null,
  };
}

export function sortConversationsByRecent(conversations) {
  if (!Array.isArray(conversations)) return [];
  return [...conversations].sort((a, b) => {
    const aTime = new Date(a?.updated_at || a?.created_at || 0).getTime();
    const bTime = new Date(b?.updated_at || b?.created_at || 0).getTime();
    return bTime - aTime;
  });
}

export function formatTimestamp(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);

  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export async function fetchConversations() {
  const response = await api.get('/conversations');
  const list = Array.isArray(response.data?.conversations)
    ? response.data.conversations
    : Array.isArray(response.data)
      ? response.data
      : [];
  return sortConversationsByRecent(list);
}

export async function createConversation(title) {
  const payload = title ? { title } : {};
  const response = await api.post('/conversations', payload);
  return response.data;
}

export async function fetchConversationMessages(conversationId) {
  const response = await api.get(`/conversations/${encodeURIComponent(conversationId)}/messages`);
  const rawMessages = Array.isArray(response.data?.messages) ? response.data.messages : [];
  return {
    conversation: response.data?.conversation || null,
    messages: rawMessages.map(mapDbMessageToUi),
  };
}

export async function deleteConversation(conversationId) {
  const response = await api.delete(`/conversations/${encodeURIComponent(conversationId)}`);
  return response.data;
}

export async function sendChatMessage({ message, conversationId, history = [] }) {
  const response = await api.post('/chat', {
    message,
    conversation_id: conversationId || undefined,
    history,
  });
  return response.data || {};
}

export async function streamChatMessage({
  message,
  conversationId,
  history = [],
  signal,
  onEvent,
}) {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };

  if (typeof window !== 'undefined') {
    const token = window.localStorage.getItem('token');
    if (token) {
      headers['x-auth-token'] = token;
    }
  }

  const response = await fetch(`${baseUrl}/chat/stream`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message,
      conversation_id: conversationId || undefined,
      history,
    }),
    signal,
  });

  if (response.status === 401 && typeof window !== 'undefined') {
    window.localStorage.removeItem('token');
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(
      errPayload.error ||
        errPayload.detail ||
        `Request failed with status ${response.status}`
    );
  }

  if (!response.body || typeof response.body.getReader !== 'function') {
    return sendChatMessage({ message, conversationId, history });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let donePayload = null;

  const processBlock = (rawBlock) => {
    const dataLines = [];
    for (const line of rawBlock.split(/\r?\n/)) {
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) return;

    const payloadText = dataLines.join('\n');
    let parsed;
    try {
      parsed = JSON.parse(payloadText);
    } catch {
      return;
    }

    if (parsed.type === 'error') {
      throw new Error(parsed.error || 'Streaming failed.');
    }
    if (parsed.type === 'done') {
      donePayload = parsed;
    }
    if (typeof onEvent === 'function') {
      onEvent(parsed);
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        if (block.trim()) {
          processBlock(block);
        }
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const block of buffer.split(/\r?\n\r?\n/)) {
        if (block.trim()) {
          processBlock(block);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  return donePayload || {};
}
