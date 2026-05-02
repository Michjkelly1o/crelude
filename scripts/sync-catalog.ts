import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! // Anon key is fine for reading
);

async function syncTools() {
  console.log('Fetching tools from Supabase Table Editor...');
  
  const { data: tools, error } = await supabase
    .from('tools')
    .select('*')
    .order('displayName', { ascending: true });

  if (error) {
    console.error('Failed to fetch tools:', error);
    return;
  }

  const fileContent = `// AUTO-GENERATED FROM SUPABASE TABLE EDITOR
import type { CatalogTool } from './types';

export const ALL_CATALOG_TOOLS: CatalogTool[] = ${JSON.stringify(tools, null, 2)};
`;
  
  fs.writeFileSync('./lib/catalog/data.ts', fileContent);
  console.log(`Successfully synced ${tools?.length} tools to data.ts!`);
}

syncTools();