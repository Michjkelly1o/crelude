# **Dynamic Workflow Engine Implementation Plan**

**Date:** May 2, 2026

**Context:** This document outlines the architectural overhaul required to make the Lovable workflow diagram generation 100% dynamic, context-aware, visually accurate, and strictly aligned with the deterministic catalog stack.

This strategy combines the immediate pipeline safety fixes identified by the Cursor Agent with the robust Schema Enforcement Strategy and Semantic Fallbacks to guarantee flawless diagram generation across all user prompts and edge cases.

## **1\. Problem Context & The Current Flaws**

The current architecture, while structurally clean in separating generation from validation, suffers from several critical bottlenecks that cause incorrect, orphaned, or visually misleading diagram layouts:

1. **The "Scrambling" Bug (Alignment Failure):** Currently, when workflow-normalize.ts aligns the LLM-generated graph with the deterministic stack, it matches nodes by their sorted array index rather than their unique semantic ID. This scrambles the diagram, forcing tools onto incorrect process steps (e.g., swapping a database tool with a payment tool on the 'Checkout' node).  
2. **The Orphaned Tool Risk (Flat Schema):** Step C instructs the LLM to generate independent tool nodes, primary nodes, and the edges connecting them as flat arrays. This leaves too much room for hallucination; the LLM frequently forgets to draw an edge, leaving tools disconnected.  
3. **Rigid Positional Repair:** When workflow-repair.ts catches an orphaned tool, it blindly attaches it to the first available node (often the 'Input' node). This ruins logical diagrams, as an authentication tool might belong on step 2, not step 1\.  
4. **Visually Ambiguous Decision Trees:** Branching logic (decision nodes) renders exactly like standard process steps, and their edges lack textual labels (e.g., "Yes" or "No"), making complex workflows impossible to read.  
5. **Arbitrary Density Limits:** Hardcoded limits (25 nodes, 40 edges, 3 tools per node) force the LLM to artificially split logical steps, breaking the true system narrative for complex SaaS architectures.

## **2\. The Core Architectural Philosophy**

To resolve these flaws, the pipeline must shift from **"LLM-Generated Topology"** to **"Deterministic Skeleton \+ LLM Orchestration"**.

1. **The Database Dictates *What*:** The canonical stack provides the exact, locked array of tool nodes.  
2. **The LLM Dictates *When*:** The LLM is only responsible for creating the primary process nodes and assigning the locked tool IDs to those steps.  
3. **The Server Dictates *How*:** The backend compiles these assignments into React Flow edges, guaranteeing mathematical correctness before the client ever sees the data.

## **3\. Implementation Roadmap (Prioritized Execution)**

### **Priority 0: Stop the Scrambling Bug (Server-Side Alignment)**

**Goal:** Ensure tools injected or aligned by the server retain their correct semantic identity.

* **File:** lib/workflow-normalize.ts  
* **Action:** Refactor normalizeWorkflowToolLabelsToCanonicalStack.  
* **Logic:**  
  * Stop re-labeling nodes based on sequential sorting.  
  * Match existing LLM tool nodes against the canonical stack by resolving their keys/labels (data.label or id).  
  * **Inject** missing keys from the stack.  
  * **Drop** unrecognized duplicates or hallucinated tools.  
  * *Crucial:* When injecting a missing tool, do *not* automatically attach it to primaryNodes\[0\]. Use the new **Semantic Fallback Logic** (detailed in Priority 3\) to attach it to the most contextually relevant node.

### **Priority 1: Unify and Expand Graph Limits (Scalability)**

**Goal:** Stop artificially truncating large or complex SaaS diagrams.

* **Files:** lib/pipeline/prompts.ts, lib/schemas/blueprint.ts, lib/workflow-repair.ts, lib/workflow-normalize.ts  
* **Action:** Globally increase limits.  
  * MAX\_NODES: Increase from 25 to 50\.  
  * MAX\_EDGES: Increase from 40 to 75\.  
* **Action:** Update Dagre layout configurations in WorkflowDiagram.tsx to allow dynamic vertical height calculations for nodes, supporting more than 3 tools per primary node without UI overlap.

### **Priority 2: Implement the Nested Schema Strategy (Consistency)**

**Goal:** Make it mathematically impossible for the LLM to generate an orphaned tool edge.

* **Files:** lib/pipeline/response-schemas.ts, lib/pipeline/generate-blueprint.ts, lib/pipeline/prompts.ts  
* **Action 1 (Schema):** Update PIPELINE\_STEP\_C\_JSON\_SCHEMA. The LLM should no longer output a flat array of edges. Instead, the primary node definition must include a nested array: tools\_used: \[string\].  
  {  
    "nodes": \[  
      {  
        "id": "step\_1",  
        "type": "process",  
        "label": "Authenticate User",  
        "tools\_used": \["tool\_clerk", "tool\_supabase"\]  
      }  
    \]  
  }

* **Action 2 (Backend Compilation):** In generate-blueprint.ts, map the tools\_used arrays to automatically generate the WorkflowEdge objects required by React Flow (where source \= tool ID, target \= primary node ID).  
* **Action 3 (Prompt Alignment):** Update Step C's system prompt to explain this new constraint: *"You will receive a locked list of tool IDs. You must create the primary workflow steps and assign those tool IDs directly into the tools\_used array of the step where they execute."*

*(Note: Integrating "Option B" from the Cursor agent—where Step B outputs a lightweight workflow\_plan to guide Step C—is highly recommended to ensure the text breakdown and the diagram share the exact same narrative spine).*

### **Priority 3: Implement Semantic Fallbacks (Logical Correctness)**

**Goal:** When the server must inject a missing tool or repair a broken edge, it must place the tool logically, not just at the first available position.

* **File:** lib/workflow-repair.ts  
* **Action:** Replace pickFallbackPrimary with a semantic keyword dictionary mapped to the 13 canonical categories.  
* **Logic:** Scan the label and subtext of all primary nodes in the generated graph.  
  * If injecting an authentication tool: Attach to the first node containing "login", "signup", "auth", "session".  
  * If injecting a payments tool: Attach to nodes containing "checkout", "pay", "billing".  
  * If injecting a database\_and\_backend tool: Attach to nodes containing "save", "store", "database".  
  * If injecting a data\_and\_scraping tool: Attach to nodes containing "scrape", "extract", "crawl".  
* **Fallback of the Fallback:** If no keywords match, fall back to structural roles: UI/Hosting tools default to output nodes, heavy processing tools default to large process nodes.

### **Priority 4: UI Polish for Branching Logic (Dynamic Readability)**

**Goal:** Make complex decisions (like handling successful vs. failed payments) visually distinct and readable.

* **Files:** lib/types.ts, lib/pipeline/prompts.ts, components/WorkflowDiagram.tsx  
* **Action 1 (Types):** Add an optional label string property to the WorkflowEdge interface.  
* **Action 2 (Prompt):** Instruct the LLM to provide labels (e.g., "If Premium") when connecting decision nodes to their subsequent paths.  
* **Action 3 (UI Component):** Create a new WorkflowDecisionNode.tsx component that renders as a diamond (or visually distinct shape) to separate it from standard process rectangles. Register this new type in nodeTypes within WorkflowDiagram.tsx.

## **4\. Conclusion**

By executing this implementation plan, the Lovable workflow architecture will transform from a fragile, LLM-dependent drawing tool into a strictly typed, deterministic orchestration engine.

The schema will force compliance, the semantic fallbacks will handle edge cases gracefully, and the UI will cleanly render complex, large-scale architectures without visual bugs.