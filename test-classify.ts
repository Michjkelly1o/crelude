// Minimal shape needed by the classifier. This test-only file used to
// declare `any`; typed properly so `--fix` no longer flags it.
interface WorkflowPlanItem {
  node_type?: string;
  id?: string;
  title?: string;
  intent?: string;
}
type PhaseRank = number;

function classifyStepPhase(item: WorkflowPlanItem): PhaseRank {
  if (item.node_type === 'input') return 0;
  if (item.node_type === 'output') return 9;

  const text = `${item.id} ${item.title} ${item.intent ?? ''}`.toLowerCase();

  if (/\b(auth|login|sign.?up|sign.?in|authenticat|verif|session|credential|identity|register|onboard)\b/.test(text)) return 1;

  if (/\b(payment|billing|checkout|subscription|stripe|lemon[\s-]?squee?z|paddle|pay(?:ment|wall|gate)?|purchase|tier|upgrade|gate|paywall|monetiz|revenue)\b/.test(text)) return 2;

  if (/\b(scrape|scraping|crawl|crawling|collect|ingest|fetch.?data|data.?collect|extract|harvest|apify|firecrawl)\b/.test(text)) return 3;

  if (/\b(ai|generat\w*|llm|model|inference|content.?plan|content.?creat\w*|gpt|deepseek|openai|anthropic|claude|gemini|completion|predict|build.?content|analyz|transform|caption|hashtag|post.?idea|suggest|recommend|compose|draft|craft)\b/.test(text)) return 4;

  if (/\b(store|storage|save|persist|database|db|airtable|supabase|record|insert|write|cache|archive|index)\b/.test(text)) return 5;

  if (/\b(integrat\w*|automat\w*|sync|webhook|zapier|n8n|make\.?com|trigger|workflow|connect|dispatch|orchestrat\w*)\b/.test(text)) return 6;

  if (/\b(monitor|analyt|observ|log|sentry|deploy|ci.?cd|release|metric|track|dashboar)\b/.test(text)) return 7;

  if (/\b(notif\w*|email|send(?:ing)?|alert|message|resend|sendgrid|twilio|sms|push|deliver\w*|mail|dispatch)\b/.test(text)) return 8;

  return 99;
}

const p1 = classifyStepPhase({ id: 'auth', title: 'User Authentication', intent: '...', node_type: 'process' });
const p2 = classifyStepPhase({ id: 'payment', title: 'Payment Processing', intent: 'Process user payments through Lemon Squeezy', node_type: 'process' });
const p3 = classifyStepPhase({ id: 'gen', title: 'Content Generation', intent: '...', node_type: 'process' });
const p4 = classifyStepPhase({ id: 'store', title: 'Store in Database', intent: '...', node_type: 'process' });
const p5 = classifyStepPhase({ id: 'auto', title: 'Automation and Integration', intent: '...', node_type: 'process' });
const p6 = classifyStepPhase({ id: 'deliver', title: 'Deliver Content Plan', intent: '...', node_type: 'process' });

console.log({ auth: p1, payment: p2, gen: p3, store: p4, auto: p5, deliver: p6 });
