"""Check command ownership without requiring a running chat platform."""
import ast
from pathlib import Path
import unittest


class CommandAliasTests(unittest.TestCase):
    def test_commands_and_aliases_have_one_handler(self):
        module = ast.parse(Path(__file__).with_name("main.py").read_text(encoding="utf-8-sig"))
        plugin = next(n for n in module.body if isinstance(n, ast.ClassDef) and n.name == "Main")
        owners = {}
        for method in plugin.body:
            if not isinstance(method, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            for dec in method.decorator_list:
                if not isinstance(dec, ast.Call) or ast.unparse(dec.func) != "filter.command":
                    continue
                aliases = next((ast.literal_eval(k.value) for k in dec.keywords if k.arg == "alias"), ())
                for word in [ast.literal_eval(dec.args[0]), *aliases]:
                    owner = owners.setdefault(word, method.name)
                    self.assertEqual(owner, method.name, f"/{word} is registered to multiple handlers")
        for word in ("reroll", "洗武学"):
            self.assertEqual(owners[word], "reroll_command")
        for word in ("reroll3", "天机残卷", "自选换武学", "高级洗武学"):
            self.assertEqual(owners[word], "reroll3_command")
