"""Offline regression tests for the Python execution policy (requires pandas/numpy)."""
import json
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src" / "lib"))
import pandas as pd
from pythonPolicy import run_statistical_code

class ExecutionPolicyTests(unittest.TestCase):
    def setUp(self):
        self.frame = pd.DataFrame({"value":[1,2,3],"group":["a","a","b"]})

    def run_code(self, code):
        return json.loads(run_statistical_code(code,self.frame))

    def test_original_is_unchanged(self):
        self.run_code("df['value'] = 100\nresult = df['value'].sum()")
        self.assertEqual(self.run_code("result = df['value'].sum()")["records"],[{"result":6}])

    def test_no_stale_result(self):
        self.run_code("result = 5")
        with self.assertRaises(ValueError):
            self.run_code("x = 1")

    def test_vectorized_grouping(self):
        self.assertEqual(self.run_code("import pandas as pd\nresult = df.groupby('group')['value'].sum().reset_index()")["records"], [{"group":"a","value":3},{"group":"b","value":3}])

    def test_blocked_host_operations(self):
        for code in ("import js\nresult = 1", "result = df.__class__", "result = pd.read_csv('private.csv')", "result = df.agg('to_csv')", "result = open('private.csv')"):
            with self.subTest(code=code), self.assertRaises((ValueError,NameError)):
                self.run_code(code)

    def test_result_cap(self):
        large = pd.DataFrame({"value":range(6000)})
        result = json.loads(run_statistical_code("result = df",large))
        self.assertEqual(len(result["records"]),5000)
        self.assertTrue(result["truncated"])

if __name__ == "__main__":
    unittest.main()
