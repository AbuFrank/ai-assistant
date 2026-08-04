import { Pencil, Trash2 } from "lucide-react";
import { Button } from "../ui/button";
import { cn } from "@/lib/utils";
import type { ConversationSummary } from "@/lib/api";

export const ConversationList = ({
    conversations,
    activeId,
    onSelect,
    onCreate,
    onRename,
    onDelete,
}: {
    conversations: ConversationSummary[];
    activeId: number | null;
    onSelect: (id: number) => void;
    onCreate: () => void;
    onRename: (id: number, name: string) => void;
    onDelete: (id: number) => void;
}) => {
    const handleRename = (e: React.MouseEvent, conversation: ConversationSummary) => {
        e.stopPropagation();
        const name = window.prompt("Rename conversation", conversation.name);
        if (name && name.trim() && name.trim() !== conversation.name) {
            onRename(conversation.id, name.trim());
        }
    };

    const handleDelete = (e: React.MouseEvent, conversation: ConversationSummary) => {
        e.stopPropagation();
        if (window.confirm(`Delete "${conversation.name}"? This can't be undone.`)) {
            onDelete(conversation.id);
        }
    };

    return (
        <div className="flex flex-col gap-2 w-64 shrink-0 border-r pr-4">
            <div className="flex items-center justify-between">
                <h2 className="font-semibold">Conversations</h2>
                <Button size="sm" onClick={onCreate}>New</Button>
            </div>

            <div className="flex flex-col gap-1 overflow-y-auto">
                {conversations.length === 0 && (
                    <p className="text-sm text-muted-foreground">No conversations yet.</p>
                )}

                {conversations.map((conversation) => (
                    <div
                        key={conversation.id}
                        onClick={() => onSelect(conversation.id)}
                        className={cn(
                            "group flex items-center justify-between rounded-md px-2 py-1.5 cursor-pointer text-sm",
                            conversation.id === activeId
                                ? "bg-accent text-accent-foreground"
                                : "hover:bg-accent/50"
                        )}
                    >
                        <span className="truncate">{conversation.name}</span>
                        <span className="hidden group-hover:flex gap-1 shrink-0">
                            <button
                                onClick={(e) => handleRename(e, conversation)}
                                className="text-muted-foreground hover:text-foreground"
                                title="Rename"
                            >
                                <Pencil className="size-3.5" />
                            </button>
                            <button
                                onClick={(e) => handleDelete(e, conversation)}
                                className="text-muted-foreground hover:text-destructive"
                                title="Delete"
                            >
                                <Trash2 className="size-3.5" />
                            </button>
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
};
