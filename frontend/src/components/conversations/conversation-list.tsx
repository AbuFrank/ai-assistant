import { useState } from "react";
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
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editingValue, setEditingValue] = useState("");

    const startEditing = (e: React.MouseEvent, conversation: ConversationSummary) => {
        e.stopPropagation();
        setEditingId(conversation.id);
        setEditingValue(conversation.name);
    };

    const commitEditing = (conversation: ConversationSummary) => {
        const trimmed = editingValue.trim();
        if (trimmed && trimmed !== conversation.name) {
            onRename(conversation.id, trimmed);
        }
        setEditingId(null);
    };

    const cancelEditing = () => setEditingId(null);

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

                {conversations.map((conversation) => {
                    const isEditing = editingId === conversation.id;

                    return (
                        <div
                            key={conversation.id}
                            onClick={() => !isEditing && onSelect(conversation.id)}
                            className={cn(
                                "group flex items-center justify-between rounded-md px-2 py-1.5 cursor-pointer text-sm",
                                conversation.id === activeId
                                    ? "bg-accent text-accent-foreground"
                                    : "hover:bg-accent/50"
                            )}
                        >
                            {isEditing ? (
                                <input
                                    value={editingValue}
                                    onChange={(e) => setEditingValue(e.target.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    onBlur={() => commitEditing(conversation)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            commitEditing(conversation);
                                        } else if (e.key === "Escape") {
                                            e.preventDefault();
                                            cancelEditing();
                                        }
                                    }}
                                    autoFocus
                                    className="flex-1 min-w-0 bg-transparent border-b border-ring outline-none text-sm"
                                />
                            ) : (
                                <span
                                    className="truncate"
                                    onDoubleClick={(e) => startEditing(e, conversation)}
                                    title="Double-click to rename"
                                >
                                    {conversation.name}
                                </span>
                            )}

                            {!isEditing && (
                                <span className="hidden group-hover:flex gap-1 shrink-0">
                                    <button
                                        onClick={(e) => startEditing(e, conversation)}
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
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
