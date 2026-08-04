import { forwardRef } from "react";

interface Message {
    role: string;
    content: string;
}

interface MessageProps {
    msg: Message;
    isLast?: boolean;
    showSummaryDivider?: boolean;
    dividerLabel?: string;
}

const assistantName = import.meta.env.VITE_ASSISTANT_NAME || "Assistant";

// Filter out content between (and including) `<tool_call>...<tool_call>`
const filterContent = (content: string): string => {
    return content.replace(/<think>[^]*?<\/think>/g, '');
};

const Message = forwardRef<HTMLDivElement, MessageProps>(({ msg, isLast, showSummaryDivider, dividerLabel }, ref) => {
    return (
        <>
            {showSummaryDivider && (
                <div className="text-xs text-muted-foreground text-center my-2">
                    {dividerLabel || "— earlier context summarized —"}
                </div>
            )}
            <div
                ref={isLast ? ref : null}
                className={`message ${msg.role}`}
            >
                <strong>{msg.role === "assistant" ? `${assistantName}: ` : 'User: '}</strong>{filterContent(msg.content)}
                {/* <strong><span className="pl-4" /></strong>{filterContent(msg.content)} */}
            </div>
        </>
    );
});

export default Message