import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";

export const ChatForm = ({
    inputText,
    setInputText,
    selectedModel,
    isLoading,
    sendMessage,
    handleKeyPress
}: {
    inputText: string;
    setInputText: (text: string) => void;
    selectedModel: string;
    setSelectedModel: (model: string) => void;
    models: string[];
    isLoading: boolean;
    sendMessage: () => void;
    handleKeyPress: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
}) => {
    return (
        <form className="grid w-full gap-3">
            <Label htmlFor="prompt">Your message</Label>
            <Textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Type your message..."
                id="prompt"
                onKeyDown={handleKeyPress}
                disabled={isLoading}
            />
            <button
                type="button"
                onClick={sendMessage}
                disabled={isLoading || !inputText.trim() || !selectedModel}
                className={`px-4 py-2 rounded-md ${isLoading || !inputText.trim() || !selectedModel
                    ? 'bg-gray-300 cursor-not-allowed'
                    : 'bg-blue-500 hover:bg-blue-600 text-white'
                    }`}
            >
                {isLoading ? 'Sending...' : 'Send'}
            </button>
        </form>
    );
};