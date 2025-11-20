import { forwardRef } from "react";

interface Message {
    role: string;
    content: string;
}

interface MessageProps {
    msg: Message;
    isLast?: boolean;
}

{/* TODO: add AI and user 'names' to a UI .env */ }
// const assistantName = import.meta.env.ASSISTANT_NAME;

// Filter out content between (and including) `<tool_call>...<tool_call>`
const filterContent = (content: string): string => {
    return content.replace(/<think>[^]*?<\/think>/g, '');
};

const Message = forwardRef<HTMLDivElement, MessageProps>(({ msg, isLast }, ref) => {
    return (
        <div
            ref={isLast ? ref : null}
            className={`message ${msg.role}`}
        >
            <strong>{msg.role === "assistant" ? "Assistant: " : 'User: '}</strong>{filterContent(msg.content)}
            {/* <strong><span className="pl-4" /></strong>{filterContent(msg.content)} */}
        </div>
    );
});

export default Message