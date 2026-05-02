import { createClient } from '@supabase/supabase-js';
import type { Blueprint, WorkflowGraph } from './types';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ── CRUD helpers ──────────────────────────────────────────────

export async function saveBlueprint(data: {
  sessionId: string;
  title: string;
  inputText: string;
  comfortLevel: string;
  primaryGoal: string;
  textResult: string;
  workflowJson: WorkflowGraph | null;
}): Promise<{ blueprint: Blueprint | null; error: Error | null }> {
  const { data: blueprint, error } = await supabase
    .from('blueprints')
    .insert({
      session_id: data.sessionId,
      title: data.title,
      input_text: data.inputText,
      comfort_level: data.comfortLevel,
      primary_goal: data.primaryGoal,
      text_result: data.textResult,
      workflow_json: data.workflowJson ?? {},
    })
    .select()
    .single();

  return { blueprint: blueprint as Blueprint | null, error: error as Error | null };
}

export async function getRecentBlueprints(
  sessionId: string
): Promise<{ blueprints: Blueprint[]; error: Error | null }> {
  const { data, error } = await supabase
    .from('blueprints')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false });

  return { blueprints: (data as Blueprint[]) ?? [], error: error as Error | null };
}

export async function updateBlueprint(
  id: string,
  updates: { title?: string; is_starred?: boolean }
): Promise<{ blueprint: Blueprint | null; error: Error | null }> {
  const { data, error } = await supabase
    .from('blueprints')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();

  return { blueprint: data as Blueprint | null, error: error as Error | null };
}

export async function deleteBlueprint(
  id: string
): Promise<{ error: Error | null }> {
  const { error } = await supabase.from('blueprints').delete().eq('id', id);
  return { error: error as Error | null };
}
