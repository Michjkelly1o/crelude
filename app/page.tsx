'use client';

import { useState, useRef, useEffect } from 'react';
import { toast } from 'sonner';
import { DottedSurface } from '@/components/ui/dotted-surface';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { InputForm } from '@/components/InputForm';
import { BlueprintLoadingSkeleton } from '@/components/BlueprintLoadingSkeleton';
import { ResultTabs } from '@/components/ResultTabs';
import { OutOfScopeCard } from '@/components/OutOfScopeCard';
import { useBlueprints } from '@/lib/hooks/useBlueprints';
import { GUARDRAIL_MESSAGES } from '@/lib/guardrails/messages';
import type { Blueprint, BlueprintFormValues } from '@/lib/types';

type ViewState = 'home' | 'loading' | 'result' | 'rejected' | 'error';

type PendingGenerationState = {
  clientId: string;
  preview: string;
  values: BlueprintFormValues;
};

export default function HomePage() {
  const { blueprints, add, star, rename, remove } = useBlueprints();
  const [view, setView] = useState<ViewState>('home');
  const viewRef = useRef<ViewState>(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const [pendingGeneration, setPendingGeneration] = useState<PendingGenerationState | null>(null);
  const [currentBlueprint, setCurrentBlueprint] = useState<Blueprint | null>(null);
  const [rejectionMessage, setRejectionMessage] = useState('');
  const [guardrailMessage, setGuardrailMessage] = useState('');
  const [formValues, setFormValues] = useState<BlueprintFormValues>({
    inputText: '',
    comfortLevel: 'visual',
    primaryGoal: 'personal',
  });

  async function handleGenerate(values: BlueprintFormValues) {
    if (pendingGeneration) {
      toast.message('A blueprint is still generating. Wait for it to finish before starting another.');
      return;
    }

    setFormValues(values);
    const clientId = crypto.randomUUID();
    const trimmed = values.inputText.trim();
    const preview = trimmed.length > 96 ? `${trimmed.slice(0, 96)}…` : trimmed;
    setPendingGeneration({ clientId, preview, values });
    setView('loading');

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });

      const data: unknown = await res.json();

      if (!res.ok) {
        const payload = data as { error?: string; code?: string };
        const errMsg =
          typeof payload.error === 'string' && payload.error.length > 0
            ? payload.error
            : GUARDRAIL_MESSAGES.SERVER_ERROR;
        if (payload.code) {
          setPendingGeneration(null);
          if (viewRef.current === 'loading') {
            setGuardrailMessage(errMsg);
            setView('error');
          } else {
            toast.error(errMsg);
          }
          return;
        }
        throw new Error(errMsg);
      }

      const blueprint = data as Blueprint;

      if (!blueprint.is_valid) {
        const msg =
          blueprint.rejection_message ??
          'This falls outside the scope of web/AI/workflow projects.';
        setPendingGeneration(null);
        if (viewRef.current === 'loading') {
          setRejectionMessage(msg);
          setView('rejected');
        } else {
          toast.error(msg);
        }
        return;
      }

      setPendingGeneration(null);
      add(blueprint);
      if (viewRef.current === 'loading') {
        setCurrentBlueprint(blueprint);
        setView('result');
      } else {
        toast.success(`Blueprint ready: “${blueprint.title}”. Open it from the sidebar.`);
      }
    } catch (err) {
      console.error('Blueprint generation failed:', err);
      setPendingGeneration(null);
      const message =
        err instanceof Error
          ? err.message
          : 'Generation failed. Check your OpenAI API key and try again.';
      toast.error(message);
      if (viewRef.current === 'loading') {
        setView('home');
      }
    }
  }

  function handleBlueprintSelect(blueprint: Blueprint) {
    setCurrentBlueprint(blueprint);
    setView('result');
  }

  function handleSelectPendingGeneration() {
    setView('loading');
  }

  function handleNewBlueprint() {
    setView('home');
    setCurrentBlueprint(null);
    setGuardrailMessage('');
  }

  function handleEditRegenerate() {
    if (currentBlueprint) {
      setFormValues({
        inputText: currentBlueprint.input_text,
        comfortLevel: currentBlueprint.comfort_level as 'visual' | 'scripter',
        primaryGoal: currentBlueprint.primary_goal as 'personal' | 'saas',
      });
    }
    setView('home');
    setCurrentBlueprint(null);
  }

  const generationBusy = !!pendingGeneration;

  return (
    <div className="flex h-svh min-h-0 overflow-hidden">
      {(view === 'home' || view === 'rejected' || view === 'error') && <DottedSurface />}
      <AppSidebar
        blueprints={blueprints}
        pendingGeneration={
          pendingGeneration
            ? { id: pendingGeneration.clientId, preview: pendingGeneration.preview }
            : null
        }
        selectedPending={view === 'loading' && !!pendingGeneration}
        onSelectPending={handleSelectPendingGeneration}
        currentBlueprintId={currentBlueprint?.id}
        onSelect={handleBlueprintSelect}
        onStar={star}
        onRename={rename}
        onDelete={remove}
        onNewBlueprint={handleNewBlueprint}
      />

      {/* Match collapsed sidebar rail width (3.05rem) so content clears the fixed rail */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-transparent pl-[3.05rem]">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {view === 'home' && (
            <InputForm
              onSubmit={handleGenerate}
              initialValues={formValues}
              isLoading={generationBusy}
            />
          )}
          {view === 'loading' && <BlueprintLoadingSkeleton />}
          {view === 'result' && currentBlueprint && (
            <div className="flex min-h-0 flex-1 flex-col">
              <ResultTabs
                blueprint={currentBlueprint}
                onEditRegenerate={handleEditRegenerate}
              />
            </div>
          )}
          {view === 'rejected' && (
            <OutOfScopeCard message={rejectionMessage} onTryAgain={handleNewBlueprint} />
          )}
          {view === 'error' && (
            <OutOfScopeCard
              title="Couldn’t generate blueprint"
              message={guardrailMessage}
              onTryAgain={handleNewBlueprint}
              footerText={null}
            />
          )}
        </div>
      </div>
    </div>
  );
}
