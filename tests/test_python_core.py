"""Regression tests for Zolinsky Python transparency scanner & PDF generator."""

from __future__ import annotations

import gzip
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import generate_comparison_pdf as pdf_gen  # noqa: E402
import transparency_scanner as scanner  # noqa: E402


class TestTransparencyScanner(unittest.TestCase):
    def test_parse_price_xml_gzipped(self) -> None:
        xml = """<?xml version="1.0" encoding="utf-8"?>
        <Root>
          <Items>
            <Item>
              <ItemCode>7290004131074</ItemCode>
              <ItemName>חלב תנובה 3% קרטון 1 ליטר</ItemName>
              <ManufacturerName>תנובה</ManufacturerName>
              <Quantity>1</Quantity>
              <UnitOfMeasure>ליטר</UnitOfMeasure>
              <ItemPrice>7.20</ItemPrice>
            </Item>
          </Items>
        </Root>""".encode("utf-8")
        gz = gzip.compress(xml)
        items = scanner.parse_price_xml(gz)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["code"], "7290004131074")
        self.assertAlmostEqual(items[0]["price"], 7.20)

    def test_match_item_barcode_and_exclusion(self) -> None:
        catalog = [
            {
                "code": "111",
                "name": "שמפו מלפפון טבעי",
                "manufacturer": "דאב",
                "unit_qty": "400",
                "unit_measure": 'מ"ל',
                "price": 19.9,
            },
            {
                "code": "222",
                "name": "מלפפון",
                "manufacturer": "",
                "unit_qty": "1",
                "unit_measure": 'ק"ג',
                "price": 6.9,
            },
        ]
        # Should exclude shampoo even though "מלפפון" overlaps
        match = scanner.match_item(catalog, "מלפפון")
        self.assertIsNotNone(match)
        self.assertEqual(match["code"], "222")

        # Barcode always wins
        exact = scanner.match_item(catalog, "חלב", barcode="111")
        self.assertIsNotNone(exact)
        self.assertEqual(exact["code"], "111")

    def test_run_scan_with_daily_cache(self) -> None:
        sample_catalog = [
            {
                "code": "7290004131074",
                "name": "חלב 3% קרטון 1 ליטר",
                "manufacturer": "תנובה",
                "unit_qty": "1",
                "unit_measure": "ליטר",
                "price": 7.2,
            }
        ]
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            orig_cache = scanner.CACHE_ROOT
            scanner.CACHE_ROOT = tmp_path / "cache"
            try:
                from datetime import datetime
                d = datetime.now().strftime("%Y_%m_%d")
                (scanner.CACHE_ROOT / d).mkdir(parents=True, exist_ok=True)
                (scanner.CACHE_ROOT / d / "shufersal.json").write_text(
                    json.dumps(sample_catalog, ensure_ascii=False), encoding="utf-8"
                )
                out_json = tmp_path / "out.json"
                res = scanner.run_scan(
                    [{"name": "חלב 3%", "qty": 2, "query": "חלב 3%", "barcode": "7290004131074"}],
                    ["shufersal"],
                    out_json,
                )
                self.assertEqual(res["summary"]["shufersal"]["products_subtotal"], "14.40 ₪")
                self.assertTrue(out_json.is_file())
            finally:
                scanner.CACHE_ROOT = orig_cache


class TestPdfGenerator(unittest.TestCase):
    def test_compute_recommendation_and_prompt(self) -> None:
        sample = json.loads((ROOT / "sample_comparison.json").read_text(encoding="utf-8"))
        stores = pdf_gen.resolve_stores(sample)
        ratings = pdf_gen.load_ratings(ROOT / "store_ratings.json", sample)
        rec = pdf_gen.compute_recommendation(stores, sample["items"], sample["summary"], ratings, None)

        self.assertIsNotNone(rec["winner"])
        self.assertEqual(len(rec["rows"]), 5)
        # Ensure descending score order
        scores = [r["total_score"] for r in rec["rows"]]
        self.assertEqual(scores, sorted(scores, reverse=True))

        # Check Zolinsky AI agent prompt content
        prompt = pdf_gen.build_agent_prompt(sample, "shufersal")
        self.assertIn("שופרסל", prompt)
        self.assertIn("קרקר זהב אסם", prompt)
        self.assertIn("עצור לחלוטין לפני מעבר לקופה או לתשלום", prompt)

        # Check HTML renders Zolinsky branding & prompt box
        html_doc = pdf_gen.build_html(sample, ratings)
        self.assertIn("זולינסקי", html_doc)
        self.assertIn("פרומפט מוכן להעתקה לסוכן ה-AI שלך", html_doc)


if __name__ == "__main__":
    unittest.main()
