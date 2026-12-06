// Generic Supabase table helpers (unchanged from the original app).

import { sb } from './supabaseClient';



// ══════════ DB HELPERS ══════════
export async function dbGet(table, filter={}, options={}) {
  try { let q = sb.from(table).select(options.select||'*'); for (const [k,v] of Object.entries(filter)) q=q.eq(k,v); if (options.order) q=q.order(options.order,{ascending:options.asc??false}); if (options.limit) q=q.limit(options.limit); const {data,error}=await q; if(error)throw error; return data||[]; } catch(e){console.error('dbGet',table,e);return[];}
}
export async function dbInsert(table, row, select='*') {
  try { const {data,error}=await sb.from(table).insert(row).select(select).single(); if(error)throw error; return data; } catch(e){console.error('dbInsert',table,e);return null;}
}
export async function dbUpdate(table, id, updates) {
  try { const {error}=await sb.from(table).update(updates).eq('id',id); if(error)throw error; return true; } catch(e){console.error('dbUpdate',table,e);return null;}
}
export async function dbDelete(table, id) {
  try { const {error}=await sb.from(table).delete().eq('id',id); if(error)throw error; return true; } catch(e){console.error('dbDelete',table,e);return null;}
}
