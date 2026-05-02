# **Tech Blueprint Architect: Hybrid Architecture Implementation Plan**

## **1\. The Architectural Shift: From Prompts to Deterministic Rules**

Relying entirely on LLM prompt engineering for software architecture is fundamentally brittle. As the application scales, adding more rules to a prompt leads to "LLM fatigue"—the AI forgets earlier instructions, hallucinates tools, or creates conflicting logic.

To achieve enterprise-grade stability, we are migrating to a **Hybrid Architecture**:

* **Step A (The LLM) \= Strict Intent Parsing (NER):** The AI acts purely as a Named Entity Recognizer. Its only job is to map the human's messy text into our verified VALID\_CATALOG\_TOOL\_IDS. It does zero "thinking" or "architecting."  
* **Step B (The Code) \= Deterministic Rulebook:** The TypeScript backend acts as the true Lead Architect. It enforces the laws of software physics (dependencies, conflicts, and budget optimizations) using deterministic, math-based logic.

### **The "Superpower": Capability-Based Routing**

To ensure infinite scalability, the backend Rulebook will **never** hardcode specific tool IDs (like stripe or auth-js). Instead, it routes based on **Capabilities** (like payment-gateway or auth-self-hosted).

* *Why this matters:* When a new tool (e.g., paddle) is added to the catalog next month, developers only need to add "payment-gateway" to its capabilities array in data.ts. The rulebook will automatically recognize it and apply all relevant Commerce rules. No logic files need to be touched.

### **Alias Resolution**

To prevent the LLM from dropping tools due to typos or common names (e.g., "NextAuth" instead of "Auth.js"), we will introduce an aliases array directly into the tool definitions in data.ts. The lookup engine will dynamically check these aliases. So it will help me to maintain the tools and aliases in 1 place.

## **2\. Cursor Agent Instructions (Code Action Steps)**

**Cursor Agent:** Please read the following instructions carefully and update the corresponding files in the codebase.

### **Action 1: Lobotomize the Step A Prompt (lib/pipeline/prompts.ts)**

We must strip the AI of its "Senior CTO" persona to stop it from auto-completing architectures (hallucinating). We must also explicitly whitelist No-Code tools so it stops rejecting them.

* Update PIPELINE\_STEP\_A\_SYSTEM to position the AI as a "strict Data Extraction Parser".  
* Tell it to do "zero thinking, zero optimizing, and zero auto-completing".  
* Add a specific note: NOTE: No-code platforms, visual builders, and spreadsheet-databases (like Airtable, Notion, Retool, Make) ARE valid software topics. Do NOT reject them.  
* Instruct it NOT to deduplicate (pass all requested tools to the backend).

### **Action 2: Upgrade the Rulebook & Fix Bugs (lib/pipeline/architect-rules.ts)**

* **Update DEPENDENCY\_RULES:** Implement the capability-based prerequisite engine.  
* **Update CONFLICT\_RULES:** Implement the capability-based conflict engine.  
* **Fix MVP Cost Rule:** In the isMvpLeanScope block, stop checking if estimatedCost.min \<= 0\. Instead, check if the tool's profiles() includes enterprise-ready and does NOT include mvp-friendly.  
* **Fix Datadog Double-Note Bug:** Update the dedupFlag function. It currently flags tools that were already removed by the MVP Cost Optimizer. Update it to accept the current flags array, parse it for COST\_OPTIMIZED tools, and ignore those tools when generating the DEDUPLICATED flag.

**Reference Template for Rules (architect-rules.ts):**

const DEPENDENCY\_RULES \= \[  
  {   
    triggerAnyCapabilities: \['media-processing', 'video-hosting'\],   
    requiredAnyCapabilities: \['object-storage'\],   
    defaultToolId: 'cloudflare-r2',  
    context: 'for scalable media processing and asset storage'  
  },  
  {   
    triggerAnyCapabilities: \['auth-self-hosted'\],   
    requiredAnyCapabilities: \['sql-db', 'nosql-db'\],   
    defaultToolId: 'supabase',  
    context: 'to securely store user credentials for self-hosted authentication'  
  },  
  {   
    triggerAnyCapabilities: \['payment-gateway'\],   
    requiredAnyCapabilities: \['email-transactional'\],   
    defaultToolId: 'resend',  
    context: 'to reliably send transactional receipts and billing notifications'  
  }  
\] as const;

const CONFLICT\_RULES \= \[  
  {   
    category: 'database\_and\_backend',   
    lhsCapability: 'sql-db',   
    rhsCapability: 'nosql-db',   
    strongIntentRegex: /\\b(polyglot|hybrid\\s+db|both\\s+sql\\s+and\\s+nosql|dual\\s+database)\\b/i   
  },  
\] as const;

### **Action 3: Implement Deterministic Safety Nets (lib/pipeline/generate-blueprint.ts)**

If the LLM falsely flags a prompt as "invalid" but successfully extracts valid tools (e.g., it sees "Airtable" and gets confused), we must override it.

* Inside runSplitBlueprintPipelineOnce, right after parsing stepA, add a deterministic override:

  if (\!stepA.is\_valid\_architecture\_request && (stepA.canonical\_stack.length \> 0 || stepA.dropped\_user\_tools.length \> 0)) {  
    console.warn('\[pipeline\] Deterministic override: LLM rejected, but valid tools were found. Forcing is\_valid to true.');  
    stepA.is\_valid\_architecture\_request \= true;  
  }

### **Action 4: Implement Alias Lookup (lib/catalog/lookup.ts & lib/catalog/types.ts)**

* Ensure the CatalogTool interface in types.ts has an optional aliases?: string\[\] property.  
* Update getToolById (or the equivalent lookup function) to check the input against the tool's id, displayName, and the aliases array. Normalize all strings (lowercase, strip special characters) before comparing.

## **3\. Maintenance Documentation: How to Add Tools in the Future**

Once this architecture is implemented, **you will never need to touch the logic files (prompts.ts, architect-rules.ts) to add a standard tool.**

To add a new tool to the system, you only edit **data.ts**. You must carefully define three properties:

1. **capabilities: string\[\] (The Router)**  
   * This is how the backend rules engine recognizes the tool.  
   * Example: If you add paddle, give it the "payment-gateway" capability. The rulebook will automatically inject transactional emails (Resend) if it sees this tag.  
2. **ruleProfiles: string\[\] (The Optimizer)**  
   * This tells the engine how to treat the tool based on the user's scale/budget.  
   * Example: Tagging a tool "enterprise-ready" means the engine will automatically swap it for a cheaper alternative if the user requests a "Solo MVP".  
3. **aliases: string\[\] (The Catcher)**  
   * Include common typos, alternative names, or legacy names.  
   * Example: aliases: \["next-auth", "nextauth", "authjs"\]. This prevents the LLM from dropping the tool if the user uses a colloquial name.

## **4\. Quality Assurance: Expected Results**

After implementing this plan, testing the engine with these 5 prompts must yield the following deterministic outcomes:

### **Test 1: The E-commerce Overlap**

* **Prompt:** "I am building an e-commerce store. I want to use Stripe, Lemon Squeezy, and Paddle to process my payments, plus Next.js for the frontend."  
* **Expected Result:** The LLM extracts all 4 tools. The Rulebook's Deduplication logic removes Lemon Squeezy and Paddle. It **does not** hallucinate other tools (like Make.com).  
* **Note Output:** "Streamlined overlap: Removed Lemon Squeezy, Paddle to keep one best-fit tool per category."

### **Test 2: The TikTok Clone (Missing Infra)**

* **Prompt:** "I want to build a TikTok clone for dogs. I will use Next.js for the app and Mux for all the video hosting."  
* **Expected Result:** The LLM stops injecting "Vercel" or "Supabase" because it's no longer trying to complete the architecture. It extracts only Next.js and Mux. The Rulebook sees Mux (video-hosting capability) and dynamically injects Cloudflare R2 based on DEPENDENCY\_RULES.  
* **Note Output:** "Filled infrastructure gaps: Added Cloudflare R2 for scalable media processing and asset storage."

### **Test 3: The CRM Platform (Database Conflict)**

* **Prompt:** "I am building a CRM platform. I need to store user data, so let's use Supabase, Firebase, and Clerk for auth"  
* **Expected Result:** The LLM no longer silently deletes Firebase. It passes both databases. The Rulebook's CONFLICT\_RULES detects the sql-db vs nosql-db collision and drops one.  
* **Note Output:** "Prevented conflicts: Standardized on Supabase over Firebase to prevent mixed data models."

### **Test 4: The Solo MVP (Cost Optimization)**

* **Prompt:** "I am a solo developer building a lean MVP habit tracker. I want to use Next.js, Clerk, Supabase, and Datadog for monitoring."  
* **Expected Result:** Datadog's $0 tier no longer fools the engine. The Rulebook detects its enterprise-ready profile and swaps it for Sentry/PostHog. The dedupFlag fix ensures we do not print a duplicate "Removed: Datadog" message.  
* **Note Output:** "Optimized for budget: Swapped Datadog for Sentry to fit a lean MVP scope."

### **Test 5: The Internal Dashboard (False Rejections)**

* **Prompt:** "I am building an internal dashboard. I want to use Retool, Supabase, Airtable, Notion, and Zapier."  
* **Expected Result:** Airtable and Notion are no longer rejected as "non-software". The deterministic override in generate-blueprint.ts forces the pipeline to proceed. Airtable and Notion are gracefully dropped as unmapped/unsupported tools with a proper explanation.  
* **Note Output:** "Unsupported or overlapping tools: We omitted Airtable, Notion because they fall outside our verified catalog..."