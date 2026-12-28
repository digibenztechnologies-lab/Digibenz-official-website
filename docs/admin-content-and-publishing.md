# Admin content and publishing

Open /admin/login on the website and sign in. The dashboard includes the original home, about, contact and portfolio controls, plus a searchable page-text library, media library and PDF document links. Edit, review and confirm Publish changes. A single GitHub commit triggers the connected Vercel deployment. The dashboard checks the commit's deployment and verifies the production domain alias when possible. Keep the tab open or reload to resume checking.

Text edits apply to individual visible text fragments on the selected page. Shared navigation text may appear on multiple pages. Link destinations and form behavior remain controlled by the source. Media replacements retain the existing asset path and file type, so shared assets change everywhere they are used. Supported types are JPEG, PNG, SVG, PNG-based ICO and MP4. Use a complete browser-compatible MP4. Images are limited to 8 MB, videos to 32 MB and PDFs to 20 MB. Uploads are chunked through authenticated server endpoints. PDFs must be unencrypted and contain no active content. Existing PDF links can also be changed to an HTTPS PDF URL. External documents are not edited.

## Production configuration

In the existing Vercel project, open Settings > Environment Variables. Set the following for Production, then redeploy the latest production commit.

- GITHUB_TOKEN — a fine-grained GitHub personal access token limited to the DigiBenz website repository, with Contents read and write.
- VERCEL_API_TOKEN — a Vercel access token scoped to the team owning the project, with access to read deployments and project domains.
- GITHUB_OWNER, GITHUB_REPO, GITHUB_BRANCH — digibenztechnologies-lab, Digibenz-official-website, main.
- VERCEL_PROJECT_ID and VERCEL_TEAM_ID — the IDs for the existing project and team.
- ADMIN_PRODUCTION_PUBLISH — true once production publishing is authorized.
- Keep the existing ADMIN_USERNAME, ADMIN_PASSWORD_HASH, ADMIN_SESSION_SECRET, ADMIN_ORIGIN and ADMIN_RATE_LIMIT_CONFIGURED settings and firewall rate limit.

Enter tokens privately in Vercel. Never put tokens in the repository or chat. Rotate expired tokens and redeploy after changing environment variables. GitHub branch protection must allow the configured publishing identity to update main. Deployment monitoring needs the Vercel token and matching project/team IDs. A GitHub commit can succeed even if a deployment fails, so check the displayed status and Vercel logs.

The catalog is generated from the source HTML and assets. After editing source templates outside the admin, run node scripts/generate-catalog.mjs and commit server/catalog.json along with the source changes. Existing content overrides refer to catalog IDs and must be reviewed when source templates change. Run pnpm test and pnpm build before release.
