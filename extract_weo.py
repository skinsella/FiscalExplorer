"""Extract historical fiscal ratios from the IMF October 2026 WEO workbook."""
import argparse
import csv
import re
from collections import defaultdict
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

FIELDS = {
    "GGXCNL_NGDP": "fiscal_balance_pct_gdp",
    "GGR_NGDP": "revenue_pct_gdp",
    "GGX_NGDP": "expenditure_pct_gdp",
    "GGXWDG_NGDP": "debt_pct_gdp",
}
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def extract(workbook, panel, output):
    with panel.open(newline="") as stream:
        countries = {row["iso3c"] for row in csv.DictReader(stream)}
    fiscal = defaultdict(dict)
    with ZipFile(workbook) as archive:
        strings = ["".join(item.itertext()) for item in ET.fromstring(archive.read("xl/sharedStrings.xml"))]
        with archive.open("xl/worksheets/sheet2.xml") as sheet:
            for _, row in ET.iterparse(sheet, events=("end",)):
                if row.tag != NS + "row":
                    continue
                cells = {}
                for cell in row:
                    value = cell.findtext(NS + "v")
                    if value is not None:
                        column = re.match(r"[A-Z]+", cell.attrib["r"])[0]
                        cells[column] = strings[int(value)] if cell.get("t") == "s" else value
                if row.get("r") == "1":
                    assert cells["P"] == "LATEST_ACTUAL_ANNUAL_DATA"
                    years = {col: int(value) for col, value in cells.items() if value.isdigit()}
                if cells.get("C") in countries and cells.get("E") in FIELDS:
                    actual = re.search(r"\b(?:19|20)\d{2}\b", cells.get("P", ""))
                    if actual:
                        for col, year in years.items():
                            if 1989 <= year <= int(actual[0]) and col in cells:
                                fiscal[cells["C"], year][FIELDS[cells["E"]]] = float(cells[col])
                row.clear()
    assert len(fiscal) > 1000
    with output.open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=["iso3c", "year", *FIELDS.values()], lineterminator="\n")
        writer.writeheader()
        for (code, year), values in sorted(fiscal.items()):
            writer.writerow(dict(iso3c=code, year=year, **values))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("workbook", "panel", "output"):
        parser.add_argument(name, type=Path)
    extract(**vars(parser.parse_args()))
