#!/usr/bin/env python3
"""Preview only by default. --plan NEW_FILE saves the snapshot. --apply FILE executes or resumes it.
CloudShell must be signed into the pilot account. Never attach this script to a deployment hook.
"""
import argparse
import hashlib
import json
import os
import uuid
from urllib.request import urlopen

ACCOUNT, REGION, STACK = "265308423560", "eu-north-1", "arrab-pos-pilot"
OWNER, KEY = "omar.helmy@arrabtel.com", "company/state.json"
LISTS = ("devices", "events", "requests", "reps", "regions", "banks", "warehouses")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def encode(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def attributes(record):
    return {a["Name"]: a["Value"] for a in record.get("UserAttributes", record.get("Attributes", []))}


class Pilot:
    def __init__(self):
        import boto3
        session = boto3.Session(region_name=REGION)
        require(session.client("sts").get_caller_identity()["Account"] == ACCOUNT, "Wrong AWS account")
        cf = session.client("cloudformation")
        stack = cf.describe_stacks(StackName=STACK)["Stacks"][0]
        require(stack["StackStatus"] in ("CREATE_COMPLETE", "UPDATE_COMPLETE"), "Stack is not stable")
        ids = {k: cf.describe_stack_resource(StackName=stack["StackId"], LogicalResourceId=k)
               ["StackResourceDetail"]["PhysicalResourceId"] for k in ("Api", "Pool", "Data", "Function", "Client")}
        out = {o["OutputKey"]: o["OutputValue"] for o in stack["Outputs"]}
        self.pool, self.bucket = ids["Pool"], ids["Data"]
        url = f'https://{ids["Api"]}.execute-api.{REGION}.amazonaws.com/'
        require(out["WebsiteURL"] == url and out["DataBucket"] == self.bucket and out["UserPoolId"] == self.pool
                and out["FunctionName"] == ids["Function"] == STACK + "-app", "Stack resource mismatch")
        fn = session.client("lambda").get_function_configuration(FunctionName=ids["Function"])
        env = fn["Environment"]["Variables"]
        require(fn["State"] == "Active" and fn["LastUpdateStatus"] == "Successful" and
                (env["DATA_BUCKET"], env["USER_POOL_ID"], env["CLIENT_ID"]) == (self.bucket,self.pool,ids["Client"]),
                "Lambda configuration mismatch")
        with urlopen(url + "config.json", timeout=10) as response:
            require(response.geturl() == url + "config.json", "Unexpected redirect")
            config = json.load(response)
        require(config.get("directoryAccessVersion") == 1 and config.get("clientId") == ids["Client"],
                "Deploy the directory-only release with maintenanceReset write lock before resetting")
        self.scope = [stack["StackId"], self.bucket, self.pool, ids["Client"], fn["CodeSha256"]]
        self.s3 = session.client("s3")
        self.cog = session.client("cognito-idp")
        require(self.s3.get_bucket_versioning(Bucket=self.bucket, ExpectedBucketOwner=ACCOUNT).get("Status")
                == "Enabled", "Versioning required")

    def read(self):
        obj = self.s3.get_object(Bucket=self.bucket, Key=KEY, ExpectedBucketOwner=ACCOUNT)
        require(obj.get("VersionId") not in (None,"null"), "No versioned state snapshot")
        return json.load(obj["Body"]), obj["ETag"], obj["VersionId"]

    def write(self, doc, etag):
        return self.s3.put_object(Bucket=self.bucket, Key=KEY, ExpectedBucketOwner=ACCOUNT, IfMatch=etag,
                                  Body=encode(doc), ContentType="application/json")["ETag"]

    def owner(self):
        doc, _, _ = self.read()
        pinned = doc.get("ownerSub")
        record = self.cog.admin_get_user(UserPoolId=self.pool, Username=pinned or OWNER)
        a = attributes(record)
        require(record["Enabled"] and record["UserStatus"] == "CONFIRMED" and (a["sub"] == pinned if pinned else a.get("email","").lower() == OWNER)
                and a.get("email_verified") == "true", "Verified, confirmed, enabled owner required")
        require(str(uuid.UUID(a["sub"])) == a["sub"], "Invalid owner subject")
        return a["sub"]

    def targets(self, owner):
        subjects, matches = set(), []
        for page in self.cog.get_paginator("list_users").paginate(UserPoolId=self.pool):
            for record in page["Users"]:
                a = attributes(record)
                sub = a["sub"]
                require(str(uuid.UUID(sub)) == sub and sub not in subjects, "Invalid or duplicate subject")
                subjects.add(sub)
                if sub == owner:
                    matches.append(sub)
        require(matches == [owner], "Owner missing or ambiguous")
        return sorted(subjects - {owner})

    def delete(self, sub, owner):
        require(sub != owner and self.owner() == owner, "Protected owner")
        try:
            a = attributes(self.cog.admin_get_user(UserPoolId=self.pool, Username=sub))
            require(a["sub"] == sub and sub != owner, "Changed or protected account")
            self.cog.admin_delete_user(UserPoolId=self.pool, Username=sub)
        except self.cog.exceptions.UserNotFoundException:
            pass


def clean(doc, owner):
    allowed = {"revision","state","users","reviewMail","accountPreferences","accountCodeSequence","directoryOnly","maintenanceReset","ownerSub"}
    require(set(doc) <= allowed and type(doc["revision"]) is int, "Unrecognized document")
    state = doc["state"]
    require(set(state) <= set(LISTS) and all(isinstance(a,list) for a in state.values()), "Unrecognized inventory schema")
    require(doc.get("ownerSub",owner) == owner, "Pinned owner mismatch")
    prefs = [p for p in doc.get("accountPreferences",[]) if p.get("sub") == owner]
    require(len(prefs) <= 1, "Ambiguous owner preferences")
    lang = prefs[0].get("language","en") if prefs else "en"
    require(lang in ("en","ar"), "Unrecognized owner language")
    return {**({"ownerSub":owner} if "ownerSub" in doc else {}),"revision":doc["revision"]+1,"state":{k:[] for k in LISTS},"users":[],"reviewMail":[],
            "accountPreferences":[{"sub":owner,"code":"TA001","language":lang}],
            "accountCodeSequence":1,"directoryOnly":True}


def preview(aws, doc, etag, version):
    require(not doc.get("maintenanceReset"), "One-shot reset already started. Reuse its original plan.")
    owner = aws.owner()
    clean(doc, owner)
    return {"format":1,"scope":aws.scope,"owner":owner,"etag":etag,"version":version,
            "stateDigest":hashlib.sha256(encode(doc)).hexdigest(),
            "counts":{k:len(doc["state"].get(k,[])) for k in LISTS},"profiles":len(doc.get("users",[])),
            "subjects":aws.targets(owner)}


def apply(aws, plan):
    doc, etag, version = aws.read()
    owner = aws.owner()
    require(plan["owner"] == owner and aws.scope == plan["scope"], "Owner, release or resources changed")
    digest = hashlib.sha256(encode(plan)).hexdigest()
    marker = doc.get("maintenanceReset")
    if marker:
        require(marker["plan"] == digest, "Different plan already used")
        if marker["status"] == "completed":
            return "Already completed. No writes."
        require(marker["status"] == "running", "Unknown reset state")
        prior = {k:v for k,v in doc.items() if k != "maintenanceReset"}
        prior["revision"] -= 1
        require(hashlib.sha256(encode(prior)).hexdigest() == plan["stateDigest"],
                "Inventory changed during maintenance. Preserved it; investigate before continuing.")
    else:
        require(plan == preview(aws,doc,etag,version), "Snapshot changed; generate a new preview")
        marker = {"status":"running","plan":digest,"previousVersion":version}
        doc = {**doc,"revision":doc["revision"]+1,"maintenanceReset":marker}
        etag = aws.write(doc, etag)
    targets = set(plan["subjects"])
    require(owner not in targets, "Owner is protected")
    for sub in sorted(targets.intersection(aws.targets(owner))):
        aws.delete(sub,owner)
    remaining = set(aws.targets(owner))
    require(not remaining.intersection(targets), "Directory still settling. Retry the original plan.")
    fresh = clean(doc,owner)
    fresh["maintenanceReset"] = {**marker,"status":"completed"}
    aws.write(fresh,etag)
    return f"Reset completed. Preserved {len(remaining)} new post-preview accounts without platform access."


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--plan",metavar="NEW_FILE")
    group.add_argument("--apply",metavar="PLAN_FILE")
    args = parser.parse_args()
    aws = Pilot()
    if args.apply:
        with open(args.apply,encoding="utf8") as f:
            print(apply(aws,json.load(f)))
        return
    plan = preview(aws,*aws.read())
    print(json.dumps({"owner":plan["owner"],"inventory":plan["counts"],"profiles":plan["profiles"],
                      "accountsToDelete":len(plan["subjects"]),"inventoryVersion":plan["version"]},indent=2))
    if args.plan:
        fd = os.open(args.plan,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
        with os.fdopen(fd,"w") as f:
            json.dump(plan,f)
        print("Preview saved. No AWS changes.")


if __name__ == "__main__":
    main()
