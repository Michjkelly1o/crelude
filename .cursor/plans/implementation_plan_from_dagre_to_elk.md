# ELK.js Migration — Workflow Diagram Layout Engine

Replace the synchronous Dagre layout with the ELK.js layered algorithm, isolated in a Web Worker, with real DOM pre-measurement, explicit port mapping, opacity-toggle loading state, and full backward compatibility.

> **`elkjs@0.11.1` is already in `package.json`** — no install needed. No new packages.

---

## All Design Decisions — Resolved

| # | Question | Decision |
|---|---|---|
| Decision branch handles | EAST port = "Yes", SOUTH port = "No" | Explicit ports on `WorkflowDecisionNode.tsx` |
| Layout shift / 2-pass | Single pass, real DOM measurements, opacity toggle | Mount at `opacity:0`, measure, ELK, set positions, `opacity:1` |
| ELK package | `elkjs` (already installed) | Confirmed — no new dependency |

---

## Architecture Overview

```
WorkflowDiagram mounts
  ↓
Render all nodes at position (0,0)           ← invisible, opacity: 0
React Flow measures each node (DOM layout)
  ↓
useElkLayout hook reads node.measured.width/height
Build ELKGraph with real dimensions
Send to Web Worker via postMessage
  ↓
Worker: elk.layout(graph) → resolves Promise
Worker: postMessage({ positions[] })
  ↓
setNodes() with real ELK coordinates
Container: opacity transitions 0 → 1 (CSS)   ← smooth fade, zero shift
fitView() triggered
```

No estimated sizes. No layout shift. No main thread blocking.

---

## Proposed Changes

---

### [MODIFY] `next.config.ts`

**First change** — required for Web Worker compatibility in Next.js webpack bundler:

```typescript
const nextConfig: NextConfig = {
  webpack: (config) => {
    config.output.globalObject = 'self'; // required for Web Workers
    return config;
  },
};
```

---

### [NEW] `workers/elk-layout.worker.ts`

Web Worker isolation — ELK never runs on the main thread.

**Responsibilities:**
- Import `elkjs/lib/elk.bundled.js` (self-contained UMD, works in worker context without module resolution)
- Listen for `postMessage({ requestId, graph: ELKGraph })`
- Await `elk.layout(graph)` — blocking inside the worker, non-blocking on main thread
- Post back `{ requestId, positions: { id, x, y }[], error? }`

**ELK algorithm config (baked into worker):**
```json
{
  "algorithm": "layered",
  "elk.direction": "RIGHT",
  "elk.edgeRouting": "ORTHOGONAL",
  "elk.layered.spacing.nodeNodeBetweenLayers": "130",
  "elk.spacing.nodeNode": "80",
  "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
  "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
  "elk.padding": "[top=60, bottom=60, left=60, right=60]"
}
```

---

### [NEW] `lib/elk/elk-graph-builder.ts`

Converts a `WorkflowGraph` + measured React Flow node dimensions into a valid ELK JSON graph.

#### Two-phase layout strategy

**Phase 1 — ELK (primary nodes only):**
ELK receives only primary nodes (INPUT, PROCESS, OUTPUT, DECISION). It calculates exact X/Y positions using true measured heights/widths. ELK handles all complex topology: decision branches, merging paths, parallel sequences.

**Phase 2 — Manual math (tool nodes):**
Tool nodes are positioned deterministically below their parent primary node:
- Centered horizontally under the primary
- Evenly spaced (sorted by `dependencySlotSortIndex`)
- Y = `primary.y + primary.measured.height + TOOL_GAP_BELOW (28px)`

> **Why two-phase?** ELK's layered algorithm creates rank layers. Tool "satellite" nodes don't belong in the flow sequence — injecting them causes rank confusion and places them as intermediate steps. The current visual hierarchy (tools hanging below their parents) is correct and is better achieved via post-layout math.

#### ELK port registration

**Per primary/process node:**

| React Flow Handle ID | ELK Port ID | ELK Port Side |
|---|---|---|
| `flow-target` | `<nodeId>:flow-target` | `WEST` |
| `flow-source` | `<nodeId>:flow-source` | `EAST` |
| `dep-model` | `<nodeId>:dep-model` | `SOUTH` |
| `dep-memory` | `<nodeId>:dep-memory` | `SOUTH` |
| `dep-vector` | `<nodeId>:dep-vector` | `SOUTH` |
| `dep-tool` | `<nodeId>:dep-tool` | `SOUTH` |
| `dep-storage` | `<nodeId>:dep-storage` | `SOUTH` |
| `dep-payment` | `<nodeId>:dep-payment` | `SOUTH` |
| `dep-auth` | `<nodeId>:dep-auth` | `SOUTH` |
| `dep-integration` | `<nodeId>:dep-integration` | `SOUTH` |
| `dep-other` | `<nodeId>:dep-other` | `SOUTH` |

**Per DECISION node — explicit branch ports:**

| React Flow Handle ID | ELK Port ID | ELK Port Side | Meaning |
|---|---|---|---|
| `flow-target` | `<nodeId>:flow-target` | `WEST` | Incoming flow |
| `flow-source` | `<nodeId>:flow-source` | `EAST` | "Yes" / primary branch |
| `flow-source-alt` | `<nodeId>:flow-source-alt` | `SOUTH` | "No" / alternative branch |

**Per tool node:**

| React Flow Handle ID | ELK Port ID | ELK Port Side |
|---|---|---|
| `dep-source` | `<toolId>:dep-source` | `NORTH` |

#### ELK edge format
- Flow edges: `source:<nodeId>:flow-source → target:<nodeId>:flow-target`
- Alt branch edges: `source:<nodeId>:flow-source-alt → target:<nodeId>:flow-target`
- Dependency edges: NOT passed to ELK (handled in Phase 2 via manual math)

---

### [NEW] `hooks/useElkLayout.ts`

Custom hook managing the full lifecycle:

```typescript
function useElkLayout(graph: WorkflowGraph): {
  nodes: Node[];
  edges: Edge[];
  layoutStatus: 'hidden' | 'measuring' | 'computing' | 'ready' | 'error';
}
```

**State machine:**

```
'hidden'     → nodes at (0,0), opacity:0, mount worker
'measuring'  → React Flow measures nodes (useEffect on nodesState)
             → read node.measured.width / node.measured.height
             → build ELKGraph with real dims → postMessage to worker
'computing'  → worker running elk.layout()
             → on worker message: apply positions
'ready'      → positions set, opacity transitions to 1
             → fitView() fires
'error'      → worker threw: fall back to sequential manual layout
```

**Measurement read pattern:**
```typescript
const { getNodes } = useReactFlow();
useEffect(() => {
  const measured = getNodes().filter(n => n.measured?.width);
  if (measured.length === allNodes.length) {
    // All nodes measured — build ELK graph
    triggerElkLayout(measured);
    setLayoutStatus('computing');
  }
}, [nodes]); // fires after React Flow measures
```

**Worker lifecycle:**
- Created once on mount via `new Worker(new URL('../workers/elk-layout.worker.ts', import.meta.url))`
- Terminated on unmount (`worker.terminate()`)
- `requestId` used to ignore stale responses if graph changes before worker responds

---

### [NEW] `lib/elk/elk-port-utils.ts`

Shared utilities:
- `buildElkPorts(nodeType, incomingDepSlots)` — returns ELK port array for a given node
- `isDecisionNode(type)` — identifies decision nodes for alt-branch port injection
- `TOOL_GAP_BELOW`, `TOOL_W`, `TOOL_GAP_X` — canonical spacing constants (single source of truth, used by both diagram and elk builder)

---

### [MODIFY] `components/WorkflowDiagram.tsx`

**Remove:**
- `import dagre from 'dagre'`
- `applyDagreLayout()`, `buildLayoutedGraph()`
- All hardcoded size constants (`PRIMARY_W`, `PRIMARY_H_*`, `DECISION_*`, `TOOL_*`)
- Synchronous `useMemo` layout call

**Add:**
- `useElkLayout(graph)` hook — consumes `nodes`, `edges`, `layoutStatus`
- Loading overlay: shown when `layoutStatus === 'computing'` or `'measuring'`
- **Opacity toggle pattern:**
  ```tsx
  <div
    style={{
      opacity: layoutStatus === 'ready' ? 1 : 0,
      transition: layoutStatus === 'ready' ? 'opacity 0.35s ease' : 'none',
      pointerEvents: layoutStatus === 'ready' ? 'auto' : 'none',
    }}
  >
    <ReactFlow ... />
  </div>
  ```
- `fitView` fires once via `useEffect` when `layoutStatus === 'ready'`

**Preserve (unchanged):**
- All `nodeTypes` registration (`input`, `process`, `output`, `decision`, `tool`, `default`)
- All edge styling (flow/dependency stroke, dashed lines, arrow markers, `zIndex`)
- `defaultEdgeOptions`, `colorMode`, `Controls`, `Background`
- `panOnScroll`, `nodesDraggable: true`, `nodesConnectable: false`
- Legend text at bottom

---

### [MODIFY] `components/workflow/WorkflowDecisionNode.tsx`

**Add second source handle** for the alternative ("No") branch:

```tsx
{/* Primary / Yes branch — exits EAST */}
<Handle
  type="source"
  position={Position.Right}
  id="flow-source"
  className="..."
/>

{/* Alternative / No branch — exits SOUTH */}
<Handle
  type="source"
  position={Position.Bottom}
  id="flow-source-alt"
  className="..."
  style={{ bottom: -5, left: '50%', transform: 'translateX(-50%)' }}
/>
```

This is the universal flowchart UX standard — EAST = primary path (Yes/Paid/Proceed), SOUTH = alternative path (No/Free/Paywall). ELK routes both as clean orthogonal lines from the moment they leave the diamond.

**Update `WorkflowDiagram.tsx`** to use `flow-source-alt` as `sourceHandle` for labeled branch edges where `edge.label === 'No'` or `edge.label === 'Free'` or `edge.label === 'Fail'`.

---

### [MODIFY] `components/workflow/WorkflowBaseNode.tsx`

**Fix "Dependency" label** (line 85): The `<span>Dependency</span>` hardcoded text is visible in the rendered diagram when dependency slots are present. Replace with slot chip labels:

```tsx
{slots.map((slot) => (
  <span key={slot} className="text-[10px] text-muted-foreground/60 capitalize">
    {slot}
  </span>
))}
```

Or remove entirely — the dashed lines from tool nodes are self-evident.

**No handle structure changes needed** — existing handle IDs (`flow-target`, `flow-source`, `dep-<slot>`) already match the ELK port IDs in the builder.

---

### [DELETE — post-verification cleanup]

After confirming ELK works end-to-end:
- Remove `import dagre from 'dagre'` from `WorkflowDiagram.tsx`
- Run `npm uninstall dagre @types/dagre` to clean bundle

---

## Category Expansion Readiness

### Current 10 categories — workflow phase mapping

| Catalog Category | Phase Rank | ELK Layer |
|---|---|---|
| `ui_dev_tools` | 0 — INPUT | Layer 0 |
| `frontend_and_hosting` | 0 INPUT / 9 OUTPUT | Layer 0 or last |
| `authentication` | 1 — AUTH | Layer 1 |
| `payments` | 2 — PAYMENT GATE (decision) | Layer 2 |
| `ai_and_llms` | 4 — AI PROCESS | Layer 4 |
| `database_and_backend` | 5 — STORAGE | Layer 5 |
| `workflow_automation` | 6 — INTEGRATION | Layer 6 |
| `analytics_and_monitoring` | 7 — OBSERVE | Layer 7 |
| `email_and_messaging` | 8 — NOTIFICATION | Layer 8 |
| `cms_and_content` | 4 or 5 | Context-dependent |

### Upcoming 2 new categories — already handled

**`core_dev_tools`** (GitHub, Docker, CI/CD, Sentry):
- Phase rank: **7 — OBSERVE/DEPLOY**
- `classifyStepPhase()` already matches `deploy`, `monitor`, `ci-cd`, `sentry`
- New dependency slot needed: `devops` → add to `WORKFLOW_DEPENDENCY_SLOTS` + `HANDLE_BY_SLOT` in `workflow-contract.ts`
- New ELK port: `dep-devops` on `SOUTH` side

**`data_and_scraping`** (Apify, Firecrawl, Crawl4AI):
- Phase rank: **3 — DATA COLLECT** (before AI, feeds it)
- `classifyStepPhase()` already matches `scrape`, `crawl`, `ingest`, `apify`, `firecrawl`
- New dependency slot needed: `data` → add to `WORKFLOW_DEPENDENCY_SLOTS` + `HANDLE_BY_SLOT`
- New ELK port: `dep-data` on `SOUTH` side

> **Zero diagram refactoring needed** for these additions. The `elk-graph-builder.ts` iterates `WORKFLOW_DEPENDENCY_SLOTS` dynamically — new slots auto-register as SOUTH ports. The phase classifier already handles the keywords.

---

## Compatibility Guarantees

- **Backward compat**: All existing blueprints render correctly — `buildElkGraph` respects `repairWorkflowGraph()` output including legacy `default` node types
- **Error fallback**: If worker errors → `layoutStatus = 'error'` → sequential manual positioning (nodes placed left-to-right at fixed Y, no overlap)
- **No pipeline changes**: Zero server-side changes — Dagre → ELK is purely a frontend layout swap
- **No Zod changes**: All schemas unchanged
- **No API changes**: `WorkflowGraph`, `WorkflowNode`, `WorkflowEdge` types unchanged

---

## Files Summary

| File | Action |
|---|---|
| `next.config.ts` | MODIFY — webpack globalObject fix |
| `workers/elk-layout.worker.ts` | NEW — Web Worker, elkjs bundled |
| `lib/elk/elk-graph-builder.ts` | NEW — WorkflowGraph → ELK JSON |
| `lib/elk/elk-port-utils.ts` | NEW — port builders + spacing constants |
| `hooks/useElkLayout.ts` | NEW — async hook, state machine, worker bridge |
| `components/WorkflowDiagram.tsx` | MODIFY — replace dagre, add opacity toggle |
| `components/workflow/WorkflowDecisionNode.tsx` | MODIFY — add `flow-source-alt` SOUTH handle |
| `components/workflow/WorkflowBaseNode.tsx` | MODIFY — fix "Dependency" label |

---

## Verification Plan

### Automated
- `npx tsc --noEmit` — zero errors after all changes
- `npm run test` — existing Vitest suite passes

### Manual test cases (post-implementation)

| Test | Expected Result |
|---|---|
| Content calendar prompt (main test) | Payment = decision diamond, Yes→right, No→down, left-to-right flow |
| Simple 3-step prompt | Clean linear horizontal layout |
| Decision branch prompt | Two orthogonal branches from diamond, no edge overlap |
| 10+ tool prompt | Tools spread below their parent primary, no overlap |
| Dark mode toggle | Edge colors and node backgrounds correct |
| Browser resize | `fitView` adapts, no orphaned nodes |
| Load existing blueprint | Backward compat, renders without error |
| Main thread performance | DevTools: no long tasks >50ms during layout |

### Performance check
Open DevTools → Performance → Record → trigger blueprint generation → confirm no long tasks on main thread during ELK computation (all heavy math runs in worker).
