# Optional shared API rate limiting

The LLM API routes share a single rate limiter to protect the configured provider quotas.

1. Create an Upstash Redis database.
2. Add its REST URL and token to local and Vercel server-side environment variables:
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`
3. Restart or redeploy the app.

The shared sliding window permits 20 requests per 60 seconds per IP across generation, insights and answer-summary routes. The UI also applies a short question cooldown. The limiter currently fails open if Upstash is missing or unavailable; configure it before making a deployment broadly accessible, and monitor usage against provider quotas.
