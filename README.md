# Fiscal Surplus Explorer

[Open the live explorer](https://stephenkinsella.net/FiscalExplorer/Fiscal-Surplus-Explorer.html).
You can also open `Fiscal-Surplus-Explorer.html` locally. The hypothesis lab runs in the browser.

The page opens with a story for general readers in eight chapters, from how long surpluses last to what the evidence means for Ireland. The tools follow below it.

## Rebuild

From the repository root, run `python3 build_story.py` if the story snapshots have changed, then `Rscript build.R`. The build joins the HTML template, JavaScript and checked-in data snapshot. It needs base R and works offline.

To refresh the snapshot, use the research workspaces in their original layout and run `Rscript surplus-explorer/build.R --refresh` from NormsMeasurement. This requires the R packages `jsonlite` and `data.table`, and the upstream country-year panel, archived coefficients and parliamentary files referenced in the script.

## Data

The archived Paper 1 panel supplies the model sample, observed states and macro covariates. Its fiscal balance was stored at a different power of ten in different countries (millionths of a percentage point for most, billionths for 14 countries and a further factor of a thousand for Korea). The build recovers each country’s factor by matching the series to the WEO balance and checks the result. The displayed probabilities for entry and collapse are fitted in sample.

`weo-fiscal.csv` is a historical extract of the [IMF October 2026 WEO database](https://data.imf.org/Datasets/WEO). It uses general-government net lending or borrowing (`GGXCNL_NGDP`), total revenue (`GGR_NGDP`), total expenditure (`GGX_NGDP`), and gross debt (`GGXWDG_NGDP`), all as percentages of GDP. The extractor honours each series’ latest actual year. To reproduce the extract, pass the official October 2026 workbook and the archived Paper 1 panel to `extract_weo.py`, followed by the output CSV path.

`ireland-gni-star.csv` holds Irish GDP and modified gross national income (GNI*) at current market prices, € million, 1995 to 2025, from CSO PxStat table [NA001](https://data.cso.ie/table/NA001) (Annual National Accounts 2025). The page multiplies each Irish WEO ratio by GDP/GNI* for the same year to show Irish ratios as percentages of GNI*, which is the default for Ireland. The two sources are different vintages, so these are close approximations rather than official GNI* ratios. Every model and live test still uses GDP.

The fiscal walkthrough can show newer Irish observations without extending the estimation sample. WEO ratios also supply the threshold sensitivity tests and the revised live disposition classification. Disposition requires an observed continuing surplus and complete prior-year comparisons. It uses the original half-point thresholds for saving and redistribution. The debt-ratio figure on the Paper 2 card is an archived estimate from the original vintage. It measures an association with debt changes and does not use the legacy expenditure variable as an outcome or regressor.

The discourse data combines the focused classifier for Ireland, New Zealand and Singapore and a separate historical classifier across a broader panel. The page labels these series and their coverage separately.

## Story data

`story-stance.csv` holds the restraint share by country and year from the 2.2 million speech corpus (`stance_country_year_v6.csv`), kept where a parliament has at least 50 fiscal speeches, with the net-of-country-and-year residual used in the grid. `story-estimates.csv` holds the published estimates behind chapters 3 to 5, `story-ideology.csv` the five ideology measures from Paper 2, and `story-register.csv` the 33-claim hypothesis register. `build_story.py` turns them into `story-data.json`, adds spell facts computed from the Paper 1 panel and checks the result. `story.js` draws the story charts as plain SVG with no libraries.

GitHub Pages serves the built HTML from the root of `main`.
