#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
export AWS_PAGER=""
REGION=eu-north-1
STACK=arrab-pos-pilot
EXPECTED_ACCOUNT=265308423560
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
if [[ "$ACCOUNT" != "$EXPECTED_ACCOUNT" ]]; then echo "Wrong AWS account. Stop."; exit 1; fi
for tool in aws python3 curl; do command -v "$tool" >/dev/null || { echo "Missing: $tool"; exit 1; }; done
sha256sum -c SHA256SUMS
aws cloudformation validate-template --region "$REGION" --template-body file://template.json >/dev/null
BUCKET="arrab-pos-artifacts-${ACCOUNT}-${REGION}"
if ! aws s3api head-bucket --bucket "$BUCKET" --region "$REGION" 2>/dev/null; then
 aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" --create-bucket-configuration LocationConstraint="$REGION" >/dev/null
fi
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true --region "$REGION"
aws s3api put-bucket-encryption --bucket "$BUCKET" --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}' --region "$REGION"
HASH=$(sha256sum function.zip | cut -d' ' -f1)
KEY="releases/${HASH}.zip"
aws s3 cp function.zip "s3://${BUCKET}/${KEY}" --region "$REGION" --only-show-errors
if ! aws cloudformation deploy --region "$REGION" --stack-name "$STACK" --template-file template.json --parameter-overrides "ArtifactBucket=$BUCKET" "ArtifactKey=$KEY" --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset; then
 aws cloudformation describe-stack-events --region "$REGION" --stack-name "$STACK" --query 'StackEvents[?ResourceStatus==`CREATE_FAILED` || ResourceStatus==`UPDATE_FAILED`].[LogicalResourceId,ResourceStatusReason]' --output table
 exit 1
fi
aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" --query 'Stacks[0].Outputs' --output json > outputs.json
URL=$(python3 -c 'import json;print(next(x["OutputValue"] for x in json.load(open("outputs.json")) if x["OutputKey"]=="WebsiteURL"))')
STATUS=$(curl -sS -o /dev/null -w '%{http_code}' "${URL}api/state")
if [[ "$STATUS" != 401 ]]; then echo "STOP: protected API check failed: $STATUS"; exit 1; fi
curl -fsS "${URL}config.json" >/dev/null
curl -fsS "$URL" >/dev/null
printf '\nDeployment succeeded. Public page and API protection verified.\nWebsite: %s\n' "$URL"
printf 'Next: bash invite-user.sh\n'
