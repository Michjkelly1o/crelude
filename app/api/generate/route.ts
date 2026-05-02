/**
 * POST `/api/generate` — one HTTP round-trip; runs the full split pipeline, then validation, repair, and persistence shape.
 *
 * Error JSON: `{ error, code }` (copy from `lib/guardrails/messages.ts`):
 * - `400` + `BAD_REQUEST` — body failed `generateRequestBodySchema`
 * - `422` + `INPUT_TOO_LONG` | `INPUT_BLOCKED` — `checkPromptInjection`
 * - `422` + `OUTPUT_INVALID` — `runSplitBlueprintPipeline` failed, step-4 vs graph mismatch, or `blueprintSchema` rejected the candidate
 * - `503` + `OPENAI_KEY_MISSING` — `OPENAI_API_KEY` not set (use `.env.local` locally)
 * - `502` + `OPENAI_UPSTREAM` — OpenAI API error (auth, rate limit, invalid schema, etc.)
 * - `500` + `SERVER_ERROR` — unexpected server error
 *
 * Success: optional header `Server-Timing: pipeline;dur=…` (ms for `runSplitBlueprintPipeline` only).
 */
import { APIError } from 'openai';
import { NextResponse } from 'next/server';

import { runSplitBlueprintPipeline } from '@/lib/pipeline';
import { GUARDRAIL_MESSAGES } from '@/lib/guardrails/messages';
import { checkPromptInjection } from '@/lib/guardrails/prompt-injection';
import {
  blueprintSchema,
  generateRequestBodySchema,
} from '@/lib/schemas/blueprint';
import type { WorkflowGraph } from '@/lib/types';
import {
  getStep4LockedCanonicalStack,
  getWorkflowToolNodeLabels,
  logCatalogPostGenerateAlignment,
} from '@/lib/catalog/post-generate-alignment';
import { validateStep4WorkflowToolAlignment } from '@/lib/catalog/validate-step4-graph';
import { alignWorkflowToolLabelsToCanonicalStack, zeroWorkflowNodePositions } from '@/lib/workflow-normalize';
import { repairWorkflowGraph } from '@/lib/workflow-repair';

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: GUARDRAIL_MESSAGES.BAD_REQUEST, code: 'BAD_REQUEST' },
        { status: 400 }
      );
    }

    const bodyParsed = generateRequestBodySchema.safeParse(body);
    if (!bodyParsed.success) {
      return Response.json(
        { error: GUARDRAIL_MESSAGES.BAD_REQUEST, code: 'BAD_REQUEST' },
        { status: 400 }
      );
    }

    const { inputText, comfortLevel, primaryGoal } = bodyParsed.data;

    const injection = checkPromptInjection(inputText);
    if (!injection.ok) {
      const isLength = injection.reason === 'length';
      return Response.json(
        {
          error: isLength ? GUARDRAIL_MESSAGES.INPUT_TOO_LONG : GUARDRAIL_MESSAGES.INPUT_BLOCKED,
          code: isLength ? 'INPUT_TOO_LONG' : 'INPUT_BLOCKED',
        },
        { status: 422 }
      );
    }

    if (!process.env.OPENAI_API_KEY?.trim()) {
      return Response.json(
        { error: GUARDRAIL_MESSAGES.OPENAI_KEY_MISSING, code: 'OPENAI_KEY_MISSING' },
        { status: 503 }
      );
    }

    const tPipeline = performance.now();
    const run = await runSplitBlueprintPipeline({
      inputText,
      comfortLevel,
      primaryGoal,
    });
    const pipelineMs = Math.round(performance.now() - tPipeline);

    if (!run.ok) {
      console.warn('[/api/generate] pipeline failed:', run.reason);
      return Response.json(
        { error: GUARDRAIL_MESSAGES.OUTPUT_INVALID, code: 'OUTPUT_INVALID' },
        { status: 422 }
      );
    }

    const aiResponse = run.merged;
    const parsedJson = run.rawForAlignment;

    const graphAligned: WorkflowGraph | null =
      aiResponse.is_valid_architecture_request && aiResponse.workflow_graph && run.canonicalStack.length > 0
        ? alignWorkflowToolLabelsToCanonicalStack(
            aiResponse.workflow_graph as WorkflowGraph,
            run.canonicalStack
          )
        : (aiResponse.workflow_graph as WorkflowGraph | null);

    const graphInv = validateStep4WorkflowToolAlignment({
      isValid: aiResponse.is_valid_architecture_request,
      raw: parsedJson,
      workflow: graphAligned,
      canonicalStack:
        aiResponse.is_valid_architecture_request && run.canonicalStack.length > 0
          ? run.canonicalStack
          : null,
    });
    if (!graphInv.ok) {
      console.warn('[/api/generate] step_4 vs workflow tool invariant', graphInv.reason);
      return Response.json(
        { error: GUARDRAIL_MESSAGES.OUTPUT_INVALID, code: 'OUTPUT_INVALID' },
        { status: 422 }
      );
    }

    if (aiResponse.is_valid_architecture_request && graphAligned) {
      logCatalogPostGenerateAlignment({
        step4Mentions: getStep4LockedCanonicalStack(parsedJson),
        workflowToolLabels: getWorkflowToolNodeLabels(graphAligned),
      });
    }

    const fallbackTitle =
      inputText.slice(0, 60).trim() + (inputText.length > 60 ? '…' : '');
    const generatedTitle =
      aiResponse.is_valid_architecture_request && aiResponse.blueprint_title?.trim()
        ? aiResponse.blueprint_title.trim()
        : null;

    const workflow_json =
      aiResponse.is_valid_architecture_request && graphAligned
        ? zeroWorkflowNodePositions(repairWorkflowGraph(graphAligned))
        : { nodes: [], edges: [] };

    const blueprintCandidate = {
      id: crypto.randomUUID(),
      session_id: 'demo-session',
      title: generatedTitle ?? fallbackTitle,
      input_text: inputText,
      comfort_level: comfortLevel,
      primary_goal: primaryGoal,
      text_result: aiResponse.breakdown_markdown ?? aiResponse.rejection_message ?? '',
      hero_metrics: aiResponse.is_valid_architecture_request ? aiResponse.hero_metrics : null,
      architect_advisory: aiResponse.is_valid_architecture_request
        ? (() => {
            const a = aiResponse.architect_advisory;
            if (a == null) return null;
            const t = a.trim();
            return t.length > 0 ? t : null;
          })()
        : null,
      workflow_json,
      is_starred: false,
      is_valid: aiResponse.is_valid_architecture_request,
      rejection_message: aiResponse.rejection_message ?? null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const blueprintFinal = blueprintSchema.safeParse(blueprintCandidate);
    if (!blueprintFinal.success) {
      console.warn('[/api/generate] blueprintSchema:', blueprintFinal.error.format());
      return Response.json(
        { error: GUARDRAIL_MESSAGES.OUTPUT_INVALID, code: 'OUTPUT_INVALID' },
        { status: 422 }
      );
    }

    return NextResponse.json(blueprintFinal.data, {
      headers: {
        'Server-Timing': `pipeline;dur=${pipelineMs}`,
      },
    });
  } catch (err) {
    console.error('[/api/generate] Error:', err);
    if (err instanceof APIError) {
      const fromApi =
        typeof err.message === 'string'
          ? err.message.replace(/^\d{3}\s+/, '').trim()
          : 'OpenAI request failed.';
      const message =
        err.status === 401
          ? 'OpenAI returned 401: check that OPENAI_API_KEY is valid for this project.'
          : err.status === 429
            ? 'OpenAI rate limit reached. Please wait a moment and try again.'
            : fromApi;
      const status = typeof err.status === 'number' && err.status >= 400 ? err.status : 502;
      return Response.json({ error: message, code: 'OPENAI_UPSTREAM' }, { status });
    }
    return Response.json(
      { error: GUARDRAIL_MESSAGES.SERVER_ERROR, code: 'SERVER_ERROR' },
      { status: 500 }
    );
  }
}
