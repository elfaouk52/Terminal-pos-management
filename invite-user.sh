#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
export AWS_PAGER=""
REGION=eu-north-1
[[ $(aws sts get-caller-identity --query Account --output text) == 265308423560 ]] || { echo 'Wrong account'; exit 1; }
POOL=$(aws cloudformation describe-stacks --region "$REGION" --stack-name arrab-pos-pilot --query 'Stacks[0].Outputs[?OutputKey==`UserPoolId`].OutputValue | [0]' --output text)
# Bootstrap the designated administrator only. Staff invitations use the application directory.
EMAIL=omar.helmy@arrabtel.com
# Only create NEW users. Never silently elevate an existing account.
aws cognito-idp admin-create-user --region "$REGION" --user-pool-id "$POOL" --username "$EMAIL" --user-attributes "Name=email,Value=$EMAIL" --desired-delivery-mediums EMAIL --query 'User.Username' --output text >/dev/null
printf 'Invitation sent. Check email for the temporary password, then set your own password at sign-in.\n'
