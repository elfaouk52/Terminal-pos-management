# Terminal POS Management

Private Arrab POS operations application. AWS account: `265308423560`, region: `eu-north-1`, existing stack: `arrab-pos-pilot`.

## Development CI and production approval

Pushes and pull requests run verification only. `Development CI` checks workflow
policy, TypeScript, automated tests and a production build. It has no AWS role,
OIDC permission or deployment job. Manual CI runs also perform verification only.
There is currently no enabled production-release workflow in this source version.

Before merging this change, follow [the CI transition checklist](docs/CI_BOOTSTRAP.md).
The old workflow on main and any queued/rerun jobs remain a separate operational
concern until explicitly retired. The first merge and any settings changes require
owner approval. Do not merge other PRs before this transition is accepted.

Codex/Work may prepare code and review evidence; only explicit owner approval can
authorize a merge or production release. Plan approval does not authorize either.

## Local verification

Use Node.js 22: `npm ci --ignore-scripts`, `node --test tests/ci-policy.test.mjs`, `npm run check`, `npm test`, `npm run build`.

CI additionally sets `AWS_EC2_METADATA_DISABLED=true` and runs
`node scripts/assert-ci-isolation.mjs` before installation. The guard rejects AWS
and OIDC credential sources without using them. A local workstation with an AWS
profile is expected to fail this guard; its isolated test fixtures demonstrate
both acceptance and rejection. `npm test` includes event simulations with local
npm/AWS stubs, alongside the existing application tests. No live AWS access is
needed for verification.

Includes XLSX/CSV upload, import preview, leading-zero preservation, duplicate checks, and comma/tab-separated paste fixes. Maximum 200 devices per import.

## Infrastructure and recovery

CloudFormation (`template.json`) manages the original infrastructure. The retired GitHub deployment workflow updated Lambda code directly with a narrow role; it did not update the template's stored artifact reference. Infrastructure changes still require an administrator. Before any manual CloudFormation deployment, build and package the current code and update its artifact reference; an old ZIP/template can restore an old app version.

Reverting a commit on `main` runs verification only and does not roll back production. A production rollback needs separate owner approval and a verified compatible artifact; the controlled release/rollback procedure is tracked in issues #6 and #10. Do not delete the stack. A deployment failure after the code update needs inspection; the workflow does not automatically roll back. Automated smoke checks verify public page/config availability and unauthenticated API rejection, not a full signed-in user session.

For original manual deployment and user invitations, see [README_AR.md](README_AR.md). The source repository excludes generated ZIPs and SHA256SUMS; the manual `deploy.sh` expects those from a packaged release.

