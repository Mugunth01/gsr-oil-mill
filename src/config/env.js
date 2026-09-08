// Public-safe runtime configuration. These values were already visible client-side
// in the original single-file app (as hardcoded consts); real protection is Supabase
// RLS (unchanged). They now come from Vite build-time env vars (see .env / .env.example)
// instead of being hardcoded, so the same source can be deployed to different
// environments (e.g. staging vs production) without editing code.

export const SUPABASE_URL        = import.meta.env.VITE_SUPABASE_URL;
export const SUPABASE_ANON_KEY   = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const ADMIN_EMAIL         = import.meta.env.VITE_ADMIN_EMAIL;
export const ADMIN_WHATSAPP      = import.meta.env.VITE_ADMIN_WHATSAPP; // Note: Ensure this is the correct international format for wa.me
export const EMAILJS_PUBLIC_KEY  = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;
export const EMAILJS_SERVICE     = import.meta.env.VITE_EMAILJS_SERVICE_ID;
export const EMAILJS_SALE_TPL    = import.meta.env.VITE_EMAILJS_TEMPLATE_SALE;
export const EMAILJS_ORDER_TPL   = import.meta.env.VITE_EMAILJS_TEMPLATE_ORDER;
