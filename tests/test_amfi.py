"""Run: python3 tests/test_amfi.py"""
import sys
import unittest
from datetime import date
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "app"))
import amfi

D = "16-Dec-2026"
def row(code, name, plan, opt, nav, day=D): return f"{code};I;-;{name};{plan};{opt};{nav};{day}"
def pick(*rows, head="Open Ended Schemes(Equity Scheme - Large Cap Fund)"):
    return amfi.select_funds("\n".join([head, "ABC Mutual Fund", *rows]))

class T(unittest.TestCase):
    def test_old_and_new_names_share_a_peer_group(self):
        for a, b in [("Debt Scheme - Low Duration Fund", "Income/Debt Oriented Schemes - Ultra Short to Short Term Fund"),
                     ("Hybrid Scheme - Dynamic Asset Allocation or Balanced Advantage", "Hybrid Schemes - Balanced Advantage Fund/ Dynamic Asset Allocation"),
                     ("Equity Scheme - Sectoral/ Thematic", "Equity Schemes - Thematic Fund")]:
            x, y = (amfi.classify(f"Open Ended Schemes({s})")[:2] for s in (a, b))
            self.assertEqual(x, y); self.assertIsNotNone(x[1])
        self.assertIsNone(amfi.classify("Open Ended Schemes(Index Funds - Equity Funds)"))
        self.assertIsNone(amfi.classify("Close Ended Schemes(ELSS)"))
    def test_one_regular_growth_code(self):
        f, _, _, left = pick(row(1, "A Fund", "Direct Plan", "Growth", 60), row(2, "A Fund", "Regular Plan", "Growth", 50),
            row(3, "A Fund", "Regular Plan", "Growth", 40), row(4, "A Fund", "Regular Plan", "IDCW", 70),
            row(5, "A Fund", "Regular Plan", "Institutional Growth", 90), row(6, "A Fund", "Regular Plan", "Growth", 99, "01-Jan-2020"))
        self.assertEqual([x["code"] for x in f], ["2"]); self.assertEqual(left, [])
    def test_unlabelled_reported_not_dropped(self):
        f, _, _, left = pick(row(1, "B Fund", "", "", 60))
        self.assertEqual((f, left), ([], ["B Fund"]))
    def test_unknown_category_reported(self):
        self.assertEqual(pick(row(1, "A", "Regular Plan", "Growth", 1), row(2, "A", "", "", 1))[2], [])
        t = "Open Ended Schemes(Equity Scheme - Brand New)\nX\n" + row(1, "A", "Regular Plan", "Growth", 1) + \
            "\nOpen Ended Schemes(Equity Scheme - ELSS)\nX\n" + row(2, "B", "Regular Plan", "Growth", 1)
        f, _, unknown, _ = amfi.select_funds(t)
        self.assertEqual(([x["code"] for x in f], unknown), (["2"], ["Equity - Brand New"]))
    def test_weekend_liquid_navs_ignored(self):
        l = lambda c, n, d: f"{c};N;P;O;;;{n};{d}"
        ref, navs = amfi.parse_history("\n".join([l(1, 10, "27-Nov-2026"), l(2, 5, "27-Nov-2026"), l(3, 7, "26-Nov-2026"), l(1, 11, "29-Nov-2026")]))
        self.assertEqual((ref, navs), (date(2026, 11, 27), {"1": 10, "2": 5, "3": 7}))
    def test_unit_change_rescaled_but_real_loss_kept(self):
        n = [None, 4000.0, 4020.0, 404.0, 406.0]; self.assertTrue(amfi.undo_unit_changes(n)); self.assertEqual(n, [None, 400, 402, 404, 406])
        n = [10.0, 5.0, 8.0]; self.assertFalse(amfi.undo_unit_changes(n)); self.assertEqual(n, [10, 5, 8])
    def test_month_ends(self):
        m = amfi.month_ends(date(2026, 12, 17)); self.assertEqual((m[0], m[-1], len(m)), (date(2021, 11, 30), date(2026, 11, 30), 61))
        self.assertEqual(amfi.month_ends(date(2027, 1, 2))[-1], date(2026, 11, 30))
unittest.main()
