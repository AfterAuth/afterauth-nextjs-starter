<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# AfterAuth Starter Rules

- Keep `AFTERAUTH_API_KEY` server-only. Do not read it in client components or expose it through `NEXT_PUBLIC_*`.
- Protect expensive work in route handlers by calling `evaluateAction` before work and `reportCompletion` only after successful work.
- Treat `configurationError` in the decision runtime context as setup guidance, not as a normal user denial.
- Keep mock work as the default first-run path. Do not require a real LLM, GitHub OAuth app, or SMS provider for this starter.
