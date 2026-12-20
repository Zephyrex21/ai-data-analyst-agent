import { useEffect, useRef } from "react";
import { PROVIDER_OPTIONS, type ProviderId } from "../lib/providers";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface ProviderSelectorProps {
  value: ProviderId;
  onChange: (provider: ProviderId) => void;
  disabled?: boolean;
}

export function ProviderSelector({ value, onChange, disabled = false }: ProviderSelectorProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const selected = PROVIDER_OPTIONS.find((p) => p.id === value) ?? PROVIDER_OPTIONS[0];

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (detailsRef.current?.open && !detailsRef.current.contains(e.target as Node)) detailsRef.current.open = false;
    }
    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, []);

  function handleSelect(id: ProviderId) {
    if (disabled) return;
    onChange(id);
    if (detailsRef.current) {
      detailsRef.current.open = false;
      detailsRef.current.querySelector("summary")?.focus();
    }
  }

  return (
    <details ref={detailsRef} className="provider-dropdown relative" onKeyDown={(e) => {
      if (e.key === "Escape" && detailsRef.current?.open) {
        e.stopPropagation();
        detailsRef.current.open = false;
        detailsRef.current.querySelector("summary")?.focus();
      }
    }}>
      <summary aria-label="Model" aria-disabled={disabled} onClick={(e) => { if (disabled) e.preventDefault(); }} className="model-trigger">
        <span className="model-monogram">{selected.label.slice(0, 1)}</span>
        <span className="min-w-0"><strong className="font-medium text-xs">{selected.label}</strong><span className="text-[11px] text-[var(--color-text-muted)] ml-2 hidden sm:inline">{selected.model}</span></span>
        <WorkspaceIcon name="chevron" className="model-chevron" width={13} height={13}/>
      </summary>
      <div className="provider-menu model-menu absolute left-0 top-full mt-2 z-30">
        <p className="px-2 py-2 text-xs font-medium text-[var(--color-text-muted)]">Select model</p>
        <div role="group" aria-label="Available models">
          {PROVIDER_OPTIONS.map((option) => (
            <button type="button" key={option.id} aria-pressed={option.id === value} disabled={disabled} className="model-option" onClick={() => handleSelect(option.id)}>
              <span className="model-monogram">{option.label.slice(0, 1)}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{option.label}</span><span className="block text-[11px] text-[var(--color-text-muted)] truncate">{option.model}</span></span>
              {option.id === value ? <WorkspaceIcon name="check" width={16} height={16} className="text-[var(--color-accent)]"/> : <span className="text-[10px] text-[var(--color-text-muted)]">{option.tag}</span>}
            </button>
          ))}
        </div>
      </div>
    </details>
  );
}
