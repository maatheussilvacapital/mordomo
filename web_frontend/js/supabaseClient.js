const SUPABASE_URL = 'https://cjgbhyogagrkwjagjgdl.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNqZ2JoeW9nYWdya3dqYWdqZ2RsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjExNjM0OTEsImV4cCI6MjA3NjczOTQ5MX0.gKg58DEspCYDqOkfBxXA_iQ4RhE-R9z3xl9U05X16p0';

const { createClient } = supabase;
const _supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
