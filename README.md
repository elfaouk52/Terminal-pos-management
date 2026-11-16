# Terminal POS Management

Private Arrab POS operations application. AWS account: `265308423560`, region: `eu-north-1`, existing stack: `arrab-pos-pilot`.

## Automatic updates

1. Run the contents of [`scripts/setup-github-aws.sh`](scripts/setup-github-aws.sh) once in AWS CloudShell. It creates a dedicated OIDC deployment role for this repository's `main` branch only. No AWS access keys are stored in GitHub.
2. In **Actions → Test and deploy to AWS → Run workflow**, select `main`. The initial deployment may fail until the one-time AWS setup is complete; rerun it after setup.
3. Future pushes/merges to `main` run TypeScript checks, tests, a production build, and update the existing Lambda application. Pull requests run verification only. The URL, user pool, inventory bucket and data remain in place.

The deployment role can only update the application's code and read its configuration/stack outputs. It cannot modify IAM, delete storage, or change infrastructure. Anyone allowed to push to main can deploy application code, so keep repository write access restricted.

## Local verification

Use Node.js 22: `npm ci`, `npm run check`, `npm test`, `npm run build`.

Includes XLSX/CSV upload, import preview, leading-zero preservation, duplicate checks, and comma/tab-separated paste fixes. Maximum 200 devices per import.

## Infrastructure and recovery

CloudFormation (`template.json`) manages the original infrastructure. GitHub Actions deliberately updates Lambda code directly with a narrow role; it does not update the template's stored artifact reference. Infrastructure changes still require an administrator. Before any manual CloudFormation deployment, build and package the current code and update its artifact reference; an old ZIP/template can restore an old app version.

To restore an earlier app release, revert the relevant code commit on `main` and let the workflow deploy it. Do not delete the stack. A deployment failure after the code update needs inspection; the workflow does not automatically roll back. Automated smoke checks verify public page/config availability and unauthenticated API rejection, not a full signed-in user session.

For original manual deployment and user invitations, see [README_AR.md](README_AR.md). The source repository excludes generated ZIPs and SHA256SUMS; the manual `deploy.sh` expects those from a packaged release.
