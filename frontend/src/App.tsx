import { useEffect, useRef, useState } from 'react';
import Message from './components/ui/message';
import { Label } from './components/ui/label';
import { ChatForm } from './components/form/chat-form';
import { ModeToggle } from './components/theme/mode-toggle';
import { ConversationList } from './components/conversations/conversation-list';
import { NewConversationDialog } from './components/conversations/new-conversation-dialog';
import * as api from './lib/api';
import type { ConversationSummary, Message as ApiMessage, NumCtxLimits } from './lib/api';

const App = () => {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ApiMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [numCtxLimits, setNumCtxLimits] = useState<NumCtxLimits | null>(null);
  const [selectedModel, setSelectedModel] = useState('');
  const [numCtx, setNumCtx] = useState(0);
  const [systemPrompt, setSystemPrompt] = useState('');
  const [hasMemorySummary, setHasMemorySummary] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isNewConversationOpen, setIsNewConversationOpen] = useState(false);

  const lastMsgRef = useRef<HTMLDivElement | null>(null);
  const bootstrappedRef = useRef(false);

  // Load available models on component mount
  useEffect(() => {
    api.getModels()
      .then((data) => {
        setModels(data.models || []);
        setNumCtxLimits(data.numCtxLimits || null);
      })
      .catch((err) => {
        setError('Error loading models');
        console.error('Models loading error:', err);
      });
  }, []);

  // Load conversations on mount; select the most recent one, or create the first one.
  // Guarded against StrictMode's dev-mode double-invoke, which would otherwise
  // create two conversations and silently swap the active one out from under you.
  useEffect(() => {
    if (bootstrappedRef.current) return;
    bootstrappedRef.current = true;

    api.listConversations()
      .then(async ({ conversations }) => {
        setConversations(conversations);
        if (conversations.length > 0) {
          await selectConversation(conversations[0].id);
        } else {
          await createAndSelectConversation();
        }
      })
      .catch((err) => {
        setError('Error loading conversations');
        console.error('Conversations loading error:', err);
      });
  }, []);

  useEffect(() => {
    // Scroll to the last .message element
    if (lastMsgRef.current) {
      lastMsgRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'end'
      });
    }
  }, [messages]);

  const selectConversation = async (id: number) => {
    try {
      const conversation = await api.getConversation(id);
      setActiveConversationId(id);
      setMessages(conversation.messages);
      setSystemPrompt(conversation.systemPrompt);
      setSelectedModel(conversation.model);
      setNumCtx(conversation.numCtx);
      setHasMemorySummary(Boolean(conversation.summary));
    } catch (err) {
      setError('Error loading conversation');
      console.error('Select conversation error:', err);
    }
  };

  const createAndSelectConversation = async (params: { name?: string; model?: string; systemPrompt?: string; numCtx?: number } = {}) => {
    try {
      const conversation = await api.createConversation(params);
      setConversations((prev) => [
        {
          id: conversation.id,
          name: conversation.name,
          model: conversation.model,
          updated_at: conversation.updatedAt,
          created_at: conversation.createdAt,
        },
        ...prev,
      ]);
      setActiveConversationId(conversation.id);
      setMessages(conversation.messages);
      setSystemPrompt(conversation.systemPrompt);
      setSelectedModel(conversation.model);
      setNumCtx(conversation.numCtx);
      setHasMemorySummary(Boolean(conversation.summary));
    } catch (err) {
      setError('Error creating conversation');
      console.error('Create conversation error:', err);
    }
  };

  const handleCreateConversation = async (params: { name: string; model: string; systemPrompt: string; numCtx: number }) => {
    await createAndSelectConversation(params);
  };

  const handleRenameConversation = async (id: number, name: string) => {
    try {
      await api.updateConversation(id, { name });
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));
    } catch (err) {
      setError('Error renaming conversation');
      console.error('Rename conversation error:', err);
    }
  };

  const handleDeleteConversation = async (id: number) => {
    try {
      await api.deleteConversation(id);
      const remaining = conversations.filter((c) => c.id !== id);
      setConversations(remaining);

      if (id === activeConversationId) {
        if (remaining.length > 0) {
          await selectConversation(remaining[0].id);
        } else {
          await createAndSelectConversation();
        }
      }
    } catch (err) {
      setError('Error deleting conversation');
      console.error('Delete conversation error:', err);
    }
  };

  // Update system prompt
  const updateSystemPrompt = async () => {
    if (!systemPrompt.trim() || !activeConversationId) return;

    try {
      await api.updateConversation(activeConversationId, { systemPrompt });
      const conversation = await api.getConversation(activeConversationId);
      setMessages(conversation.messages);
      setHasMemorySummary(Boolean(conversation.summary));
    } catch (err) {
      setError('Error updating system prompt');
      console.error('Update system prompt error:', err);
    }
  };

  const handleModelChange = (model: string) => {
    setSelectedModel(model);
    if (activeConversationId) {
      api.updateConversation(activeConversationId, { model }).catch((err) => {
        console.error('Update model error:', err);
      });
    }
  };

  // A conversation can reference a model that's no longer installed (or none
  // at all). A <select> whose value matches no option *displays* the first
  // option while state keeps the stale value, and re-picking that displayed
  // option fires no onChange — so the UI shows one model but sends another.
  // Snap to an installed model and persist it.
  useEffect(() => {
    if (activeConversationId && models.length > 0 && !models.includes(selectedModel)) {
      handleModelChange(models[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversationId, models, selectedModel]);

  const handleNumCtxChange = (nextNumCtx: number) => {
    setNumCtx(nextNumCtx);
    if (activeConversationId) {
      api.updateConversation(activeConversationId, { numCtx: nextNumCtx }).catch((err) => {
        setError('Error updating context size');
        console.error('Update num_ctx error:', err);
      });
    }
  };

  const sendMessage = async () => {
    if (!inputText.trim() || isLoading || !activeConversationId) return;

    const text = inputText;
    setInputText('');
    setIsLoading(true);

    try {
      await api.sendMessage(activeConversationId, text, selectedModel);
      const conversation = await api.getConversation(activeConversationId);
      setMessages(conversation.messages);
      setHasMemorySummary(Boolean(conversation.summary));
      setConversations((prev) =>
        prev
          .map((c) => (c.id === activeConversationId ? { ...c, updated_at: conversation.updatedAt } : c))
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      );
    } catch (err) {
      setInputText(text);
      if ((err as { code?: string })?.code === 'MISSING_CONFIG') {
        setError('Set a model and system prompt for this conversation before sending a message.');
      } else {
        setError('Error sending message');
        console.error('Send message error:', err);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="app mb-6 gap-6 p-5">
      <ModeToggle />
      <h1>{import.meta.env.VITE_ASSISTANT_NAME || "Assistant"}</h1>

      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative" role="alert">
          <strong className="font-bold">Error: </strong>
          <span className="block sm:inline">{error}</span>
        </div>
      )}

      <div className="flex gap-6 mt-4 items-start">
        <ConversationList
          conversations={conversations}
          activeId={activeConversationId}
          onSelect={selectConversation}
          onCreate={() => setIsNewConversationOpen(true)}
          onRename={handleRenameConversation}
          onDelete={handleDeleteConversation}
        />

        <NewConversationDialog
          open={isNewConversationOpen}
          onOpenChange={setIsNewConversationOpen}
          models={models}
          defaultModel={selectedModel}
          numCtxLimits={numCtxLimits || undefined}
          onCreate={handleCreateConversation}
        />

        <div className="flex-1 min-w-0">
          {models.length > 0 && (
            <div className="mb-3">
              <Label htmlFor="model-select">Model</Label>
              <select
                id="model-select"
                value={selectedModel}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full p-2 border rounded-md"
              >
                {models.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="mb-3">
            <Label htmlFor="num-ctx-input">Context size (tokens)</Label>
            <input
              id="num-ctx-input"
              type="number"
              min={numCtxLimits?.min}
              max={numCtxLimits?.max}
              step={512}
              value={numCtx}
              onChange={(e) => handleNumCtxChange(Number(e.target.value))}
              className="w-full p-2 border rounded-md"
            />
            {numCtxLimits && (
              <p className="text-xs text-muted-foreground">
                Bigger uses more GPU VRAM per turn. Allowed range: {numCtxLimits.min.toLocaleString()}–{numCtxLimits.max.toLocaleString()} tokens.
              </p>
            )}
          </div>

          {/* System Prompt Section */}
          <div className="mb-4 p-4 border rounded-md">
            <h2 className="text-lg font-semibold mb-2">System Prompt</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="Enter system prompt..."
                className="flex-1 p-2 border rounded-md"
              />
              <button
                onClick={updateSystemPrompt}
                className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600"
              >
                Update
              </button>
            </div>
          </div>

          <div className="chat-container">
            {(messages ?? []).map((msg, index) => (
              <Message
                ref={lastMsgRef}
                key={msg.id}
                msg={msg}
                isLast={index === messages.length - 1}
                showSummaryDivider={index > 0 && messages[index - 1].summarized === 1 && msg.summarized === 0}
                dividerLabel={hasMemorySummary ? "— earlier context summarized —" : "— system prompt changed, context reset —"}
              />
            ))}
          </div>
          <ChatForm
            inputText={inputText}
            setInputText={setInputText}
            selectedModel={selectedModel}
            setSelectedModel={setSelectedModel}
            models={models}
            isLoading={isLoading}
            sendMessage={sendMessage}
            handleKeyPress={handleKeyPress}
          />
        </div>
      </div>
    </div>
  );
};

export default App;
