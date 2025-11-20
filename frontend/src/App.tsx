import { useEffect, useRef, useState } from 'react';
import Message from './components/ui/message';
import { Label } from './components/ui/label';
import { ChatForm } from './components/form/chat-form';
import { ModeToggle } from './components/theme/mode-toggle';

const API_BASE_URL = 'http://localhost:3031';

const App = () => {
  const [messages, setMessages] = useState<{ role: string, content: string }[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [selectedModel, setSelectedModel] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('Default');
  const [error, setError] = useState<string | null>(null);

  const lastMsgRef = useRef<HTMLDivElement | null>(null);

  // Load available models on component mount
  useEffect(() => {
    const loadModels = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/models`);
        const data = await response.json();

        if (response.ok && data.models) {
          setModels(data.models);
          if (data.models.length > 0) {
            setSelectedModel(data.models[1]); // Select first model by default
          }
        } else {
          setError('Failed to load models');
        }
      } catch (err) {
        setError('Error loading models');
        console.error('Models loading error:', err);
      }
    };

    loadModels();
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

  // Load initial system prompt
  useEffect(() => {
    const loadSystemPrompt = async () => {
      try {
        const response = await fetch('http://localhost:3031/system-prompt');
        if (response.ok) {
          const data = await response.json();
          setSystemPrompt(data.prompt || '');
        }
      } catch (err) {
        console.error('Error loading system prompt:', err);
      }
    };

    loadSystemPrompt();
  }, []);


  // Update system prompt
  const updateSystemPrompt = async () => {
    if (!systemPrompt.trim()) return;

    try {
      const response = await fetch(`${API_BASE_URL}/system-prompt`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prompt: systemPrompt })
      });

      if (response.ok) {
        console.log('System prompt updated successfully');
      } else {
        const errorData = await response.json();
        console.error('Error updating system prompt:', errorData);
      }
    } catch (error) {
      console.error('Fetch error updating system prompt:', error);
    }
  };

  const sendMessage = async () => {
    if (!inputText.trim() || isLoading) return;

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: inputText,
          model: selectedModel
        })
      });

      const data = await response.json();

      if (response.ok) {
        setMessages(prev => [
          ...prev,
          { role: 'user', content: inputText },
          { role: 'assistant', content: data.content }
        ]);
        setInputText('');
      } else {
        console.error('Error:', data);
      }
    } catch (error) {
      console.error('Fetch error:', error);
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
      <h1>Assistant</h1>

      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative" role="alert">
          <strong className="font-bold">Error: </strong>
          <span className="block sm:inline">{error}</span>
        </div>
      )}

      <div className="mt-4">
        {models.length > 0 && (
          <div className="mb-3">
            <Label htmlFor="model-select">Model</Label>
            <select
              id="model-select"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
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
        <p className="mt-2 text-sm text-gray-600">
          Current system prompt: {systemPrompt || 'System Default'}
        </p>
      </div>

      <div className="chat-container">
        {messages.map((msg, index) => (
          <Message ref={lastMsgRef} key={index} msg={msg} isLast={index === messages.length - 1} />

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
  );
};

export default App;