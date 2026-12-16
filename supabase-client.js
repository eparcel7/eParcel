import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
export const supabase = createClient(
  "https://ckhygmowbapqgzypmlhv.supabase.co",
  "sb_publishable_Q68lyd9xHP0wpzJH0uNBIA_6eaW1XsH",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);
