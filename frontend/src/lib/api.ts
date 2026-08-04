const API_BASE_URL = 'http://localhost:3031';

export interface ConversationSummary {
    id: number;
    name: string;
    model: string;
    updated_at: string;
    created_at: string;
}

export interface Message {
    id: number;
    role: 'user' | 'assistant';
    content: string;
    summarized: number;
    created_at: string;
}

export interface Conversation {
    id: number;
    name: string;
    model: string;
    systemPrompt: string;
    summary: string;
    createdAt: string;
    updatedAt: string;
    messages: Message[];
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${path}`, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
    });

    const data = await response.json();

    if (!response.ok) {
        const error = new Error(data?.detail || data?.error || `Request failed: ${response.status}`) as Error & { code?: string };
        error.code = data?.error;
        throw error;
    }

    return data as T;
}

export const getModels = () => request<{ models: string[] }>('/models');

export const listConversations = () =>
    request<{ conversations: ConversationSummary[] }>('/conversations');

export const getConversation = (id: number) =>
    request<Conversation>(`/conversations/${id}`);

export const createConversation = (params: { name?: string; model?: string; systemPrompt?: string }) =>
    request<Conversation>('/conversations', {
        method: 'POST',
        body: JSON.stringify(params),
    });

export const updateConversation = (
    id: number,
    params: { name?: string; model?: string; systemPrompt?: string }
) =>
    request<Conversation>(`/conversations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(params),
    });

export const deleteConversation = (id: number) =>
    request<{ success: true }>(`/conversations/${id}`, { method: 'DELETE' });

export const sendMessage = (id: number, text: string, model?: string) =>
    request<{ content: string; model: string; summarized: boolean }>(`/conversations/${id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ text, model }),
    });
