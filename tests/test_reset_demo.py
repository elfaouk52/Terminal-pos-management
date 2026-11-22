import copy
import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("reset_demo",Path(__file__).resolve().parents[1]/"scripts"/"reset-demo.py")
reset = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reset)


class Fake:
    scope = ["stack","bucket","pool","client","hash"]
    def __init__(self):
        self.doc = {"revision":7,"state":{"requests":["pending"],"devices":["demo"],"banks":["test"]},
                    "users":[{"sub":"old1"}],"reviewMail":["message"],
                    "accountPreferences":[{"sub":"owner","code":"TA002","language":"ar"}]}
        self.version = 1
        self.users = {"owner","old1","old2"}
        self.interrupt = False

    def owner(self):
        return "owner"

    def targets(self,owner):
        return sorted(self.users-{owner})

    def read(self):
        return copy.deepcopy(self.doc),str(self.version),str(self.version)

    def write(self,doc,etag):
        if str(self.version) != etag:
            raise ValueError("Concurrent write")
        self.doc = copy.deepcopy(doc)
        self.version += 1
        return str(self.version)

    def delete(self,sub,owner):
        assert sub != owner and self.doc["maintenanceReset"]["status"] == "running"
        self.users.remove(sub)
        if self.interrupt:
            self.interrupt = False
            raise RuntimeError("interrupted")


class DemoResetTest(unittest.TestCase):
    def test_stale_inventory_and_directory_snapshots_never_write(self):
        aws = Fake()
        plan = reset.preview(aws,*aws.read())
        with self.assertRaises(ValueError):
            aws.users.add("new")
            reset.apply(aws,plan)
        self.assertEqual(aws.version,1)
        aws.users.remove("new")
        aws.version += 1
        with self.assertRaises(ValueError):
            reset.apply(aws,plan)
        self.assertEqual(aws.users,{"owner","old1","old2"})

    def test_partial_failure_resumes_without_deleting_new_accounts_or_new_inventory(self):
        aws = Fake()
        plan = reset.preview(aws,*aws.read())
        aws.interrupt = True
        with self.assertRaises(RuntimeError):
            reset.apply(aws,plan)
        self.assertEqual(aws.doc["maintenanceReset"]["status"],"running")
        aws.users.add("new")
        reset.apply(aws,plan)
        self.assertEqual(aws.users,{"owner","new"})
        self.assertTrue(aws.doc["directoryOnly"])
        self.assertTrue(all(not v for v in aws.doc["state"].values()))
        self.assertEqual(aws.doc["accountPreferences"],[{"sub":"owner","code":"TA001","language":"ar"}])
        self.assertEqual(aws.doc["maintenanceReset"]["previousVersion"],"1")
        aws.doc["state"]["devices"].append("real-device")
        version = aws.version
        reset.apply(aws,plan)
        self.assertEqual(aws.version,version)
        self.assertEqual(aws.doc["state"]["devices"],["real-device"])
        with self.assertRaises(ValueError):
            reset.preview(aws,*aws.read())

    def test_out_of_band_inventory_change_during_interruption_is_preserved(self):
        aws = Fake()
        plan = reset.preview(aws,*aws.read())
        aws.interrupt = True
        with self.assertRaises(RuntimeError):
            reset.apply(aws,plan)
        aws.doc["state"]["devices"].append("new-during-maintenance")
        before = set(aws.users)
        with self.assertRaises(ValueError):
            reset.apply(aws,plan)
        self.assertEqual(aws.users,before)
        self.assertIn("new-during-maintenance",aws.doc["state"]["devices"])

    def test_refuses_unknown_schema_and_forged_delete_list_before_lock(self):
        aws = Fake()
        plan = reset.preview(aws,*aws.read())
        plan["subjects"].append("owner")
        with self.assertRaises(ValueError):
            reset.apply(aws,plan)
        aws.doc["unknown"] = []
        with self.assertRaises(ValueError):
            reset.preview(aws,*aws.read())
        self.assertEqual(aws.version,1)


if __name__ == "__main__":
    unittest.main()
