# Deploy the website folder

Use `website/` as both the GitHub content root and the Vercel project root. The folder now contains the React app, the FastAPI brain, its model files, and its Python dependencies. The Vercel entrypoint builds the React app and serves it together with the API from the same domain.

Configure these Vercel environment variables for Preview and Production:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL` (PostgreSQL connection string for the same Supabase project; used for atomic face registration writes)

Leave `VITE_BRAIN_URL` unset for deployment so the browser calls the same-origin API. Locally, `npm run dev:all` starts Vite and the brain separately.

The ONNX files used by YuNet and SFace live in `brain/models/`. They must remain in the website repository and are bundled with the Python function.
