'use client';

import { useState, useRef, useEffect } from 'react';
import { actionToast } from '@/components/ui/alert-banner';
import { Calendar, Receipt } from 'lucide-react';

import { Divider } from '@/components/ui/divider';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { PromptInput } from '@/components/PromptInput';
import { ExampleCard } from '@/components/ExampleCard';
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

const EXAMPLES = [
  {
    id: 'coach',
    icon: Calendar,
    title: 'Coach Booking',
    description: 'A tool for coaches to manage their schedule and clients.',
    prompt: 'I want to build a coach booking app where users can book sessions, pay via Stripe, and receive email confirmations via Resend. The coach should be able to manage their availability.'
  },
  {
    id: 'invoice',
    icon: Receipt,
    title: 'Invoice Reminder',
    description: 'Automated invoice tracking and payment reminders.',
    prompt: 'Build an invoice reminder system that tracks pending invoices from LemonSqueezy, sends automated WhatsApp reminders to clients, and updates a Google Sheet with payment status.'
  }
];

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
      actionToast.message('A blueprint is still generating. Wait for it to finish before starting another.');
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
            actionToast.error(errMsg);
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
          actionToast.error(msg);
        }
        return;
      }

      setPendingGeneration(null);
      add(blueprint);
      actionToast.success('Blueprint generated', {
        description:
          'The requested blueprint has been successfully created and saved.',
      });
      if (viewRef.current === 'loading') {
        setCurrentBlueprint(blueprint);
        setView('result');
      }
    } catch (err) {
      console.error('Blueprint generation failed:', err);
      setPendingGeneration(null);
      const message =
        err instanceof Error
          ? err.message
          : 'Generation failed. Check your OpenAI API key and try again.';
      actionToast.error(message);
      if (viewRef.current === 'loading') {
        setView('home');
      }
    }
  }

  function handleBlueprintSelect(blueprint: Blueprint) {
    setCurrentBlueprint(blueprint);
    setView('result');
  }

  function handleNewBlueprint() {
    setView('home');
    setCurrentBlueprint(null);
    setGuardrailMessage('');
    setFormValues({
      inputText: '',
      comfortLevel: 'visual',
      primaryGoal: 'personal',
    });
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

  function handleDeleteBlueprint(id: string) {
    remove(id);
    if (currentBlueprint?.id === id) {
      handleNewBlueprint();
    }
  }

  function applyExample(prompt: string) {
    setFormValues(prev => ({ ...prev, inputText: prompt }));
  }

  const generationBusy = !!pendingGeneration;

  return (
    <main className="flex h-svh bg-stone-25 p-3 gap-3 overflow-hidden">
      <AppSidebar
        blueprints={blueprints}
        pendingGeneration={pendingGeneration}
        currentBlueprintId={currentBlueprint?.id}
        isHome={view === 'home'}
        onSelect={handleBlueprintSelect}
        onStar={star}
        onRename={rename}
        onDelete={handleDeleteBlueprint}
        onNewBlueprint={handleNewBlueprint}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <div className="flex-1 flex flex-col overflow-y-auto">
          {view === 'home' && (
            <div className="flex flex-col items-center justify-center min-h-full py-20 px-6 gap-8">
              <div className="flex flex-col items-center text-center gap-4">
                <h1 className="text-hero font-heading font-normal leading-[4rem] text-stone-800">
                  What workflow should we <br></br>breakdown today?
                </h1>
              </div>

              <PromptInput
                onSubmit={handleGenerate}
                initialValues={formValues}
                isLoading={generationBusy}
              />

              <Divider text="Try an example" className="w-[640px] max-w-full" />

              <div className="w-[640px] max-w-full flex gap-4">
                {EXAMPLES.map((ex) => (
                  <ExampleCard
                    key={ex.id}
                    icon={ex.icon}
                    title={ex.title}
                    description={ex.description}
                    onClick={() => applyExample(ex.prompt)}
                    disabled={generationBusy}
                  />
                ))}
              </div>
            </div>
          )}

          {view === 'loading' && (
            <div className="p-8">
              <BlueprintLoadingSkeleton />
            </div>
          )}

          {view === 'result' && currentBlueprint && (
            <div className="flex min-h-0 flex-1 flex-col">
              <ResultTabs
                blueprint={currentBlueprint}
                onEditRegenerate={handleEditRegenerate}
                onStar={star}
                onRename={rename}
                onDelete={handleDeleteBlueprint}
              />
            </div>
          )}

          {view === 'rejected' && (
            <div className="flex items-center justify-center min-h-full p-8">
              <OutOfScopeCard message={rejectionMessage} onTryAgain={handleNewBlueprint} />
            </div>
          )}

          {view === 'error' && (
            <div className="flex items-center justify-center min-h-full p-8">
              <OutOfScopeCard
                title="Couldn&apos;t generate blueprint"
                message={guardrailMessage}
                onTryAgain={handleNewBlueprint}
                footerText={null}
              />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
