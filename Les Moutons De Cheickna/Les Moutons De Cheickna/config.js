// ▼▼ À REMPLIR avec les informations de ton projet Supabase ▼▼
const SUPABASE_URL = "https://osyeqbtdaskqlqbblsot.supabase.co";
const SUPABASE_CLE = "sb_publishable_b05S28WaNUzpEN3Wh1NV8w_EymIbaJa";
// ▲▲ Clé "publishable" ou "anon" seulement, JAMAIS la clé secrète ▲▲

const connecte = !SUPABASE_URL.startsWith("TON_");
const db = !connecte ? null : supabase.createClient(SUPABASE_URL, SUPABASE_CLE);