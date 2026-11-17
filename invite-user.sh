#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
export AWS_PAGER=""
REGION=eu-north-1
[[ $(aws sts get-caller-identity --query Account --output text) == 265308423560 ]] || { echo 'Wrong account'; exit 1; }
POOL=$(aws cloudformation describe-stacks --region "$REGION" --stack-name arrab-pos-pilot --query 'Stacks[0].Outputs[?OutputKey==`UserPoolId`].OutputValue | [0]' --output text)
read -r -p 'Email address for the new user: ' EMAIL
[[ "$EMAIL" =~ ^[^[:space:],@]+@[^[:space:],@]+\.[^[:space:],@]+$ ]] || { echo 'Invalid email'; exit 1; }
read -r -p 'Access group (Admins, Viewers, DeviceManagers or OperationsManagers): ' GROUP
[[ "$GROUP" == Admins || "$GROUP" == Viewers || "$GROUP" == DeviceManagers || "$GROUP" == OperationsManagers ]] || { echo 'Invalid group'; exit 1; }
# Only create NEW users. Never silently elevate an existing account.
aws cognito-idp admin-create-user --region "$REGION" --user-pool-id "$POOL" --username "$EMAIL" --user-attributes "Name=email,Value=$EMAIL" --desired-delivery-mediums EMAIL --query 'User.Username' --output text >/dev/null
aws cognito-idp admin-add-user-to-group --region "$REGION" --user-pool-id "$POOL" --username "$EMAIL" --group-name "$GROUP"
printf 'Invitation sent. Check email for the temporary password, then set your own password at sign-in.\n'

