#!/usr/bin/env bash
# Run once in AWS CloudShell in account 265308423560.
# This configures GitHub access only; it does not replace the application or data.
set -Eeuo pipefail
export AWS_PAGER=""
[[ "$(aws sts get-caller-identity --query Account --output text)" == 265308423560 ]] || { echo 'Wrong AWS account'; exit 1; }
aws lambda get-function-configuration --region eu-north-1 --function-name arrab-pos-pilot-app --query FunctionName --output text
SETUP_DIR=$(mktemp -d)
trap 'rm -rf "$SETUP_DIR"' EXIT
PROVIDER=arn:aws:iam::265308423560:oidc-provider/token.actions.githubusercontent.com
if ! aws iam get-open-id-connect-provider --open-id-connect-provider-arn "$PROVIDER" > "$SETUP_DIR/provider.json" 2> "$SETUP_DIR/error"; then
  if ! grep -q NoSuchEntity "$SETUP_DIR/error"; then cat "$SETUP_DIR/error"; exit 1; fi
  aws iam create-open-id-connect-provider --url https://token.actions.githubusercontent.com --client-id-list sts.amazonaws.com
else
  if ! python3 -c 'import json,sys;sys.exit(0 if "sts.amazonaws.com" in json.load(open(sys.argv[1]))["ClientIDList"] else 1)' "$SETUP_DIR/provider.json"; then
    aws iam add-client-id-to-open-id-connect-provider --open-id-connect-provider-arn "$PROVIDER" --client-id sts.amazonaws.com
  fi
fi
cat > "$SETUP_DIR/trust.json" <<'JSON'
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Federated":"arn:aws:iam::265308423560:oidc-provider/token.actions.githubusercontent.com"},"Action":"sts:AssumeRoleWithWebIdentity","Condition":{"StringEquals":{"token.actions.githubusercontent.com:aud":"sts.amazonaws.com","token.actions.githubusercontent.com:sub":["repo:elfaouk52/Terminal-pos-management:ref:refs/heads/main","repo:elfaouk52@11504194/Terminal-pos-management@1460532914:ref:refs/heads/main"]}}}]}
JSON
cat > "$SETUP_DIR/permissions.json" <<'JSON'
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["lambda:GetFunctionConfiguration","lambda:UpdateFunctionCode"],"Resource":"arn:aws:lambda:eu-north-1:265308423560:function:arrab-pos-pilot-app"},{"Effect":"Allow","Action":"cloudformation:DescribeStacks","Resource":"arn:aws:cloudformation:eu-north-1:265308423560:stack/arrab-pos-pilot/*"}]}
JSON
ROLE=arrab-pos-github-deploy
if aws iam get-role --role-name "$ROLE" >/dev/null 2> "$SETUP_DIR/error"; then
  aws iam update-assume-role-policy --role-name "$ROLE" --policy-document "file://$SETUP_DIR/trust.json"
else
  if ! grep -q NoSuchEntity "$SETUP_DIR/error"; then cat "$SETUP_DIR/error"; exit 1; fi
  aws iam create-role --role-name "$ROLE" --assume-role-policy-document "file://$SETUP_DIR/trust.json" --description 'Deploy Arrab POS application from the private GitHub repository main branch' --max-session-duration 3600 --query Role.Arn --output text
fi
aws iam put-role-policy --role-name "$ROLE" --policy-name UpdateArrabApplicationOnly --policy-document "file://$SETUP_DIR/permissions.json"
echo 'AWS connection ready. Open GitHub Actions and run Test and deploy to AWS on main.'
