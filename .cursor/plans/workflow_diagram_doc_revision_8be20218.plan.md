---
name: Workflow diagram doc revision
overview: "Consolidated implementation spec for the dynamic workflow engine lives in implementation_plan_diagramworkflow.md (non-breaking storage, two-layer Zod, compile step, alignment checklist)."
todos:
  - id: rewrite-doc-sections
    content: Rewrite implementation_plan_diagramworkflow.md with goals, non-goals, non-breaking contract, ID/slot rules, workflow_plan shape + fallback, compile step + mermaid, coordinated caps checklist, phased validation, corrected UI/types notes, expanded verification + rollback
    status: completed
  - id: alignment-checklist
    content: Add explicit pre-merge Alignment checklist (prompts, Zod, OpenAI schema, normalize, repair, API order, openai.ts parity)
    status: completed
isProject: false
---

# Status: completed

The authoritative spec is **[implementation_plan_diagramworkflow.md](./implementation_plan_diagramworkflow.md)**.

It includes:

- Non-breaking `WorkflowGraph` persistence and `tools_used` compile-only flow
- **Two-layer validation** (intermediate OpenAI schema vs final `workflowGraphSchema`)
- Catalog vs **custom** `tools_used` examples
- Pipeline vs **API route** responsibilities
- Coordinated caps, edge budget, and `maxItems` caveat
- Phased rollout (diagram core vs optional architect-rules / catalog enrichment)
- Pre-merge alignment checklist and verification/rollback

No application code was changed—documentation only.
