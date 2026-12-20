# Optional Google OAuth and saved history

The application works without authentication. To enable saved question history:

1. Create a Supabase project and enable Google as an authentication provider.
2. Configure the Google OAuth client and allowed redirect URLs for local and deployed environments.
3. Apply [the conversation-history migration](supabase/migrations/001_conversation_history.sql) with the Supabase SQL editor. It creates the history table and row-level security policies.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your local environment and in Vercel.
5. Restart or redeploy the app.

Use the public anon key, **not** a service-role secret. If either variable is missing, authentication controls remain hidden. Sign-in uses PKCE and returns the user to the analysis workspace.

When signed in, completed questions, engine type, generated code, compact result summaries, and available answer summaries are saved. The original uploaded file is not stored in history. Selected analytical context can still be sent to configured AI providers during analysis.
