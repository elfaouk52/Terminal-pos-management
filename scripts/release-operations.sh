#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export AWS_DEFAULT_REGION=eu-north-1 AWS_PAGER=''
stack=arrab-pos-pilot
sha256sum -c SHA256SUMS
account=$(aws sts get-caller-identity --query Account --output text)
[[ "$account" == 265308423560 ]] || { echo 'Unexpected AWS account'; exit 1; }
bucket=$(aws cloudformation describe-stacks --stack-name "$stack" --query "Stacks[0].Parameters[?ParameterKey=='ArtifactBucket'].ParameterValue | [0]" --output text)
[[ -n "$bucket" && "$bucket" != None ]] || { echo 'Missing existing artifact bucket'; exit 1; }
hash=$(sha256sum function.zip | cut -d' ' -f1)
key="releases/$hash.zip"
aws s3 cp function.zip "s3://$bucket/$key" --only-show-errors
sender_parameter=()
if [[ -n "${REVIEW_SENDER_EMAIL:-}" ]]; then
 sender_parameter+=("ParameterKey=ReviewSenderEmail,ParameterValue=$REVIEW_SENDER_EMAIL")
elif [[ "$(aws cloudformation describe-stacks --stack-name "$stack" --query "Stacks[0].Parameters[?ParameterKey=='ReviewSenderEmail'].ParameterKey | [0]" --output text)" == ReviewSenderEmail ]]; then
 sender_parameter+=(ParameterKey=ReviewSenderEmail,UsePreviousValue=true)
fi
change="operations-${hash:0:12}-$(date +%s)"
aws cloudformation create-change-set --stack-name "$stack" --change-set-name "$change" --change-set-type UPDATE --template-body file://template.json --parameters ParameterKey=ArtifactBucket,UsePreviousValue=true "ParameterKey=ArtifactKey,ParameterValue=$key" "${sender_parameter[@]}" --capabilities CAPABILITY_IAM >/dev/null
if ! aws cloudformation wait change-set-create-complete --stack-name "$stack" --change-set-name "$change"; then
 reason=$(aws cloudformation describe-change-set --stack-name "$stack" --change-set-name "$change" --query StatusReason --output text)
 case "$reason" in *"didn't contain changes"*|*"No updates"*) ;; *) echo "$reason"; exit 1;; esac
else
 aws cloudformation describe-change-set --stack-name "$stack" --change-set-name "$change" --output json | python3 -c 'import json,sys; changes=[x["ResourceChange"] for x in json.load(sys.stdin)["Changes"]]; unsafe=[x["LogicalResourceId"] for x in changes if x["Action"]=="Remove" or x.get("Replacement") in ("Conditional","True")]; sys.exit("Stopped before deleting or replacing resources: "+", ".join(unsafe) if unsafe else 0)'
 aws cloudformation execute-change-set --stack-name "$stack" --change-set-name "$change"
 aws cloudformation wait stack-update-complete --stack-name "$stack"
fi
actual=$(aws lambda get-function-configuration --function-name arrab-pos-pilot-app --query CodeSha256 --output text)
expected=$(openssl dgst -sha256 -binary function.zip | openssl base64 -A)
[[ "$actual" == "$expected" ]] || { echo 'Live code hash differs from package'; exit 1; }
url=$(aws cloudformation describe-stacks --stack-name "$stack" --query "Stacks[0].Outputs[?OutputKey=='WebsiteURL'].OutputValue | [0]" --output text)
curl -fsS "${url}config.json" >/dev/null
curl -fsS "$url" >/dev/null
[[ "$(curl -sS -o /dev/null -w '%{http_code}' "${url}api/state")" == 401 ]]
echo "Deployment verified: $url"
