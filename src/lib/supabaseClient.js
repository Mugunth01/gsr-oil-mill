// Supabase client singleton.
// NOTE: the original app loaded @supabase/supabase-js from a CDN <script> tag,
// which exposed a global `supabase.createClient(...)`. This migration uses the
// npm package + a named import instead (per migration Part 1: "prefer npm
// imports where a package exists") — the createClient call and its arguments
// are otherwise unchanged.

import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config/env';

export let sb = null;
try { sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY); } catch(e) { console.error('Supabase init failed', e); }
