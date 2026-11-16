#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/.."
export AWS_PAGER=""
export AWS_DEFAULT_REGION=eu-north-1
FUNCTION=arrab-pos-pilot-app
[[ "$(aws sts get-caller-identity --query Account --output text)" == 265308423560 ]] || { echo 'Wrong AWS account'; exit 1; }
URL=$(aws cloudformation describe-stacks --stack-name arrab-pos-pilot --query "Stacks[0].Outputs[?OutputKey=='WebsiteURL'].OutputValue | [0]" --output text)
[[ "$URL" == https://*.execute-api.eu-north-1.amazonaws.com/ ]] || { echo 'Unexpected application URL'; exit 1; }
REVISION=$(aws lambda get-function-configuration --function-name "$FUNCTION" --query RevisionId --output text)
aws lambda update-function-code --function-name "$FUNCTION" --zip-file fileb://function.zip --revision-id "$REVISION" --query '{Status:LastUpdateStatus,Hash:CodeSha256}'
aws lambda wait function-updated-v2 --function-name "$FUNCTION"
EXPECTED_HASH=$(openssl dgst -sha256 -binary function.zip | openssl base64 -A)
ACTUAL_HASH=$(aws lambda get-function-configuration --function-name "$FUNCTION" --query CodeSha256 --output text)
[[ "$EXPECTED_HASH" == "$ACTUAL_HASH" ]] || { echo 'Deployed package hash mismatch'; exit 1; }
curl --retry 3 --max-time 30 -fsS "$URL" -o /dev/null
curl --retry 3 --max-time 30 -fsS "${URL}config.json" -o /dev/null
STATUS=$(curl --max-time 30 -sS -o /dev/null -w '%{http_code}' "${URL}api/state")
[[ "$STATUS" == 401 ]] || { echo "API protection check failed: $STATUS"; exit 1; }
printf 'Deployment verified: %s\n' "$URL"
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  printf 'Application updated successfully: %s\n\nPackage hash and public/API protection checks passed.\n' "$URL" >> "$GITHUB_STEP_SUMMARY"
fi
