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


## Custody and manager approvals

The Assign page records warehouse assignment, warehouse returns and maintenance.
A representative cannot transfer custody directly to another representative: record
warehouse receipt first, then a separate assignment. Server validation also applies
to bulk operations; a failed batch saves nothing.

DeviceManagers and OperationsManagers can view, add and edit. Every new device
intake or device action is applied immediately with a red pending acknowledgement.
Only a distinct user in the opposite manager group can approve it. Pending records
do not block later movements. The original movement retains its before/after
snapshot; approval records include the approving account, role and time, and append
a separate linked event to the device log. Existing history is retained without
inventing retrospective approvals. CSV exports include approval metadata.

Representatives require name, unique code, phone, region and city. Existing records
remain readable with missing legacy fields. Representative records are not accounts.

### Release prerequisite for the existing AWS application

The existing GitHub deployment role updates code only; it cannot create Cognito
roles. Before merging/deploying, an AWS administrator should run the new
`scripts/setup-manager-roles.sh DEVICE_MANAGER_EMAIL OPERATIONS_MANAGER_EMAIL`
from this branch in AWS CloudShell with two existing, distinct accounts. This updates
only manager-group resources in the currently deployed template, preserves its
artifact parameters, and assigns the two selected users. It sends no invitations.
New installations use the updated template and `invite-user.sh` group choices.

Both users must sign out and sign in after role assignment. Admins alone can manage
workspace settings but cannot bypass manager control for device operations. A user
with both manager groups is rejected until the role conflict is resolved. No roles
are assigned automatically to existing accounts.

Validation: TypeScript check, 25 automated tests (including API identity spoofing,
self/same-role approval, direct transfer rejection and legacy state), and production
build. Signed-in AWS acceptance still requires the two configured manager accounts.
