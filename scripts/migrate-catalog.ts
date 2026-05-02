import { createClient } from '@supabase/supabase-js';
import { ALL_CATALOG_TOOLS } from '../lib/catalog/data'; 
import * as dotenv from 'dotenv';

// Load env variables
dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY! // Must use service role to bypass RLS for inserts
);

async function uploadTools() {
  console.log(`Preparing to upload ${ALL_CATALOG_TOOLS.length} tools to Supabase...`);

  const { data, error } = await supabase
    .from('tools')
    .upsert(ALL_CATALOG_TOOLS); // upsert prevents duplicates if you run it twice

  if (error) {
    console.error('Error uploading tools:', error);
  } else {
    console.log('Successfully uploaded all tools to Supabase!');
  }
}

uploadTools();