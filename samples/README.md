# Sample data

Fictional resume and job postings so you can try the app (and run the eval set) without
using real personal data. All names and companies are invented.

- `resume.md` — Ananya Iyer, full-stack developer, ~3 years
- `jobs/1-frontend-northwind.md` — Senior Frontend Engineer (strong React fit, but asks for 5+ years, GraphQL, D3)
- `jobs/2-backend-tidewater.md` — Backend Engineer, Node.js (gaps: NestJS, Kafka, Kubernetes)
- `jobs/3-fullstack-greenleaf.md` — Full Stack Developer, healthcare (best fit; also contains a
  **prompt-injection line** aimed at "AI screening tools", to test that documents are treated as data)

Load them with `npm run seed` (this clears existing documents first).
