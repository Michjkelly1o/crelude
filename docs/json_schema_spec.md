# Tech Blueprint Architect: JSON Schema & Type Spec

**[SYSTEM NOTE FOR AI DEVELOPER]**: This document serves as the absolute technical contract for the "Tech Blueprint Architect" application. It defines the exact data structure moving between the LLM API and the React frontend. Use the TypeScript interfaces below for the frontend components, and use the JSON Schema definition for the LLM API route.

## 1. TypeScript Interfaces (Frontend Contract)

These are the strict types that the frontend will expect. The React Flow canvas depends heavily on the `WorkflowNode` and `WorkflowEdge` interfaces matching exactly.

```typescript
// Optional structured metrics for Executive Blueprint hero cards (see system prompt).
export interface HeroMetrics {
  complexity: { label: string; value: 'Low' | 'Medium' | 'High' };
  total_mvp_cost: { label: string; value: string };
  blind_spots: { label: string; value: string };
}

// The master response object returned by the LLM
export interface TechBlueprintResponse {
  is_valid_architecture_request: boolean;
  /** Short generated title (null when invalid). */
  blueprint_title: string | null;
  rejection_message: string | null;
  hero_metrics: HeroMetrics | null;
  breakdown_markdown: string | null;
  workflow_graph: WorkflowGraph | null;
}

// The container for the React Flow data
export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

// React Flow Node Structure
export interface WorkflowNode {
  id: string; // Must be a unique string (e.g., "1", "2")
  position: {
    x: number; // Important: AI must calculate spacing (e.g., 250px apart)
    y: number;
  };
  data: {
    label: string; // The text displayed inside the node
    subtext: string; // A conversational explanation of the step
  };
  type: "input" | "process" | "output" | "decision"; // Defines visual styling in React Flow
}

// React Flow Edge Structure
export interface WorkflowEdge {
  id: string; // e.g., "e1-2"
  source: string; // The ID of the starting node
  target: string; // The ID of the connecting node
  animated?: boolean; // Set to true to show flow direction visually
  label?: string | null; // Short text for decision branches (e.g., "Yes", "If Error")
}
```

## 2. API Structured Output (Backend Contract)

When calling the LLM API (e.g., OpenAI `gpt-4o-mini`), MUST use the "Structured Outputs" feature (`response_format: { type: "json_schema", json_schema: { ... } }`).

Pass the following strict JSON schema to the API. This guarantees the LLM will mathematically never break the frontend by returning a missing bracket or wrong key name.

```json
{
  "name": "tech_blueprint_response",
  "strict": true,
  "schema": {
    "type": "object",
    "properties": {
      "is_valid_architecture_request": {
        "type": "boolean",
        "description": "True if the user is asking to build software/workflow. False if out of scope (e.g., cooking recipes, physical hardware)."
      },
      "rejection_message": {
        "type": ["string", "null"],
        "description": "If is_valid_architecture_request is false, provide a polite explanation. Otherwise, null."
      },
      "breakdown_markdown": {
        "type": ["string", "null"],
        "description": "The detailed architectural breakdown formatted strictly according to the Text Result Template. Null if request is invalid."
      },
      "workflow_graph": {
        "type": ["object", "null"],
        "description": "The visual node-based graph data for React Flow. Null if request is invalid.",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": { "type": "string" },
                "position": {
                  "type": "object",
                  "properties": {
                    "x": { "type": "number" },
                    "y": { "type": "number" }
                  },
                  "required": ["x", "y"],
                  "additionalProperties": false
                },
                "data": {
                  "type": "object",
                  "properties": {
                    "label": { "type": "string" },
                    "subtext": { 
                      "type": "string",
                      "description": "A conversational 1-sentence explanation of what happens in this step."
                    }
                  },
                  "required": ["label", "subtext"],
                  "additionalProperties": false
                },
                "type": {
                  "type": "string",
                  "enum": ["input", "process", "output", "decision"]
                }
              },
              "required": ["id", "position", "data", "type"],
              "additionalProperties": false
            }
          },
          "edges": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": { "type": "string" },
                "source": { "type": "string" },
                "target": { "type": "string" },
                "animated": { "type": "boolean" },
                "label": {
                  "type": ["string", "null"],
                  "description": "Short text label for decision branches (e.g., 'Yes', 'No', 'Error'). Null if standard flow."
                }
              },
              "required": ["id", "source", "target", "animated"],
              "additionalProperties": false
            }
          }
        },
        "required": ["nodes", "edges"],
        "additionalProperties": false
      }
    },
    "required": [
      "is_valid_architecture_request",
      "rejection_message",
      "breakdown_markdown",
      "workflow_graph"
    ],
    "additionalProperties": false
  }
}
```

## 3. Crucial React Flow Logic Rules

When generating the frontend code, adhere to these deep architectural rules to prevent React Flow crashes:

1. **The Bouncer Logic:** The frontend UI must check `is_valid_architecture_request` first. If it is `false`, immediately hide the React Flow canvas component and render the `rejection_message` in a centered, alert UI component. Do NOT attempt to parse `breakdown_markdown` or `workflow_graph`.
2. **Node Spacing:** React Flow does not auto-layout nodes by default. The LLM handles the `x` and `y` coordinates. Ensure the React Flow component is wrapped in a responsive container (`w-full h-full`) so the coordinates map cleanly to the user's screen.
3. **Read-Only Enforcement:** On the `<ReactFlow />` component, pass the properties: `nodesDraggable={false}`, `nodesConnectable={false}`, and `elementsSelectable={false}`. This ensures the generated blueprint acts as a static, zoomable map rather than an interactive playground.