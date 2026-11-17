#!/usr/bin/env bash
# Run in AWS CloudShell before deploying this feature. Uses the current deployed
# template/artifact, so creating the groups cannot roll back application code.
set -Eeuo pipefail
export AWS_PAGER=""
export AWS_DEFAULT_REGION=eu-north-1
[[ $# == 2 && "$1" != "$2" ]] || { echo 'Usage: bash scripts/setup-manager-roles.sh DEVICE_MANAGER_EMAIL OPERATIONS_MANAGER_EMAIL'; exit 1; }
[[ "$(aws sts get-caller-identity --query Account --output text)" == 265308423560 ]] || { echo 'Wrong account'; exit 1; }
STACK=arrab-pos-pilot
POOL=$(aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='UserPoolId'].OutputValue | [0]" --output text)
# Validate both existing accounts before any changes. This never sends invitations.
DEVICE_SUB=$(aws cognito-idp admin-get-user --user-pool-id "$POOL" --username "$1" --query "UserAttributes[?Name=='sub'].Value | [0]" --output text)
OPERATIONS_SUB=$(aws cognito-idp admin-get-user --user-pool-id "$POOL" --username "$2" --query "UserAttributes[?Name=='sub'].Value | [0]" --output text)
[[ "$DEVICE_SUB" != "$OPERATIONS_SUB" ]] || { echo 'Choose two distinct accounts'; exit 1; }
SETUP_DIR=$(mktemp -d)
trap 'rm -rf "$SETUP_DIR"' EXIT
aws cloudformation get-template --stack-name "$STACK" --query TemplateBody --output json > "$SETUP_DIR/template.json"
aws cloudformation describe-stacks --stack-name "$STACK" --query 'Stacks[0].Parameters' --output json > "$SETUP_DIR/parameters.json"
python3 - "$SETUP_DIR" <<'PY'
import json,sys,pathlib
p=pathlib.Path(sys.argv[1]);t=json.loads((p/'template.json').read_text())
if isinstance(t,str):t=json.loads(t)
assert 'Pool' in t['Resources'], 'Expected existing user pool resource'
for role in ['DeviceManagers','OperationsManagers']:
 t['Resources'][role]={'Type':'AWS::Cognito::UserPoolGroup','Properties':{'UserPoolId':{'Ref':'Pool'},'GroupName':role}}
(p/'template.json').write_text(json.dumps(t))
params=json.loads((p/'parameters.json').read_text())
(p/'parameters.json').write_text(json.dumps([{'ParameterKey':x['ParameterKey'],'UsePreviousValue':True} for x in params]))
PY
if aws cloudformation update-stack --stack-name "$STACK" --template-body "file://$SETUP_DIR/template.json" --parameters "file://$SETUP_DIR/parameters.json" --capabilities CAPABILITY_IAM > "$SETUP_DIR/result" 2> "$SETUP_DIR/error"; then
 aws cloudformation wait stack-update-complete --stack-name "$STACK"
elif ! grep -q 'No updates are to be performed' "$SETUP_DIR/error"; then
 cat "$SETUP_DIR/error"; exit 1
fi
aws cognito-idp admin-remove-user-from-group --user-pool-id "$POOL" --username "$1" --group-name OperationsManagers
aws cognito-idp admin-add-user-to-group --user-pool-id "$POOL" --username "$1" --group-name DeviceManagers
aws cognito-idp admin-remove-user-from-group --user-pool-id "$POOL" --username "$2" --group-name DeviceManagers
aws cognito-idp admin-add-user-to-group --user-pool-id "$POOL" --username "$2" --group-name OperationsManagers
printf 'Manager roles configured. Both users must sign out and sign in again. Deploy the feature after this step.\n'
