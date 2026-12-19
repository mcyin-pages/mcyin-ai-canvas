import { PROMPT_TEMPLATES } from "../../../lib/constants";

export function SidePanelPromptsTab({ onCreatePromptNode }: { onCreatePromptNode: (prompt: string) => void }) {
  return (
    <div className="space-y-1.5">
      {PROMPT_TEMPLATES.map((template) => (
        <button
          key={template.id}
          type="button"
          onClick={() => onCreatePromptNode(template.prompt)}
          data-testid={`prompt-template-${template.id}`}
          className="focus-ring block w-full rounded-xl border border-ink-700/75 bg-ink-850/70 px-2.5 py-2.5 text-left transition hover:border-brand-300/35 hover:bg-ink-850"
        >
          <span className="block text-[12px] font-semibold text-sand-100">{template.title}</span>
          <span className="mt-0.5 block text-[10.5px] text-sand-500">{template.description}</span>
        </button>
      ))}
    </div>
  );
}