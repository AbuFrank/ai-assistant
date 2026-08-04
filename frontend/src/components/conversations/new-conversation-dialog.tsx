import { useEffect, useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Label } from "../ui/label";

export const NewConversationDialog = ({
    open,
    onOpenChange,
    models,
    defaultModel,
    onCreate,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    models: string[];
    defaultModel?: string;
    onCreate: (params: { name: string; model: string; systemPrompt: string }) => Promise<void>;
}) => {
    const [name, setName] = useState("");
    const [model, setModel] = useState("");
    const [systemPrompt, setSystemPrompt] = useState("");
    const [isCreating, setIsCreating] = useState(false);

    useEffect(() => {
        if (open) {
            setName("");
            setModel(defaultModel || models[0] || "");
            setSystemPrompt("");
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const handleCreate = async () => {
        setIsCreating(true);
        try {
            await onCreate({
                name: name.trim(),
                model,
                systemPrompt: systemPrompt.trim(),
            });
            onOpenChange(false);
        } finally {
            setIsCreating(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>New conversation</DialogTitle>
                    <DialogDescription>
                        Set up a name, model, and character/system prompt. You can change any of this later.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="new-convo-name">Name</Label>
                        <Input
                            id="new-convo-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="New Conversation"
                            autoFocus
                        />
                    </div>

                    {models.length > 0 && (
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="new-convo-model">Model</Label>
                            <select
                                id="new-convo-model"
                                value={model}
                                onChange={(e) => setModel(e.target.value)}
                                className="w-full p-2 border rounded-md bg-transparent"
                            >
                                {models.map((m) => (
                                    <option key={m} value={m}>
                                        {m}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="new-convo-prompt">System prompt</Label>
                        <Textarea
                            id="new-convo-prompt"
                            value={systemPrompt}
                            onChange={(e) => setSystemPrompt(e.target.value)}
                            placeholder="Describe the character, scenario, or assistant behavior..."
                            className="min-h-32"
                        />
                        <p className="text-xs text-muted-foreground">
                            Required — this is what defines the character/persona for this conversation.
                        </p>
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isCreating}>
                        Cancel
                    </Button>
                    <Button onClick={handleCreate} disabled={isCreating || !systemPrompt.trim()}>
                        {isCreating ? "Creating..." : "Create"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
