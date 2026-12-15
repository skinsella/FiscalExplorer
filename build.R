# Run Rscript build.R beside the explorer files to rebuild from the snapshot.
# Run Rscript surplus-explorer/build.R --refresh from NormsMeasurement to refresh.
# Run python3 build_story.py first if the story CSV snapshots change.
args <- commandArgs(trailingOnly = TRUE)
script_arg <- grep("^--file=", commandArgs(), value = TRUE)
explorer_dir <- dirname(normalizePath(sub("^--file=", "", script_arg)))
snapshot <- file.path(explorer_dir, "explorer-data.json")

render <- function() {
  html <- paste(readLines(file.path(explorer_dir, "page.html"), warn = FALSE), collapse = "\n")
  js <- readLines(file.path(explorer_dir, "lab.js"), warn = FALSE)
  payload <- readLines(snapshot, warn = FALSE)
  parts <- strsplit(html, "<!-- APP -->", fixed = TRUE)[[1]]
  stopifnot(length(parts) == 2)
  story_data <- readLines(file.path(explorer_dir, "story-data.json"), warn = FALSE)
  story_js <- readLines(file.path(explorer_dir, "story.js"), warn = FALSE)
  writeLines(c(parts[1], '<script id="dataset" type="application/json">',
               payload, "</script>", "<script>", js, "</script>",
               '<script id="story-data" type="application/json">', story_data, "</script>",
               "<script>", story_js, "</script>", parts[2]),
             file.path(explorer_dir, "Fiscal-Surplus-Explorer.html"))
}

if (!"--refresh" %in% args) {
  render()
  quit(save = "no")
}

library(jsonlite)
library(data.table)
base <- "../SurplusPaper/data/expanded_panel.csv"
archive <- "../SurplusPaper/Analysis/output/baseline_coefficients.csv"
norms <- "data/augmented_panel_ndi_llm_v2.csv"
fiscal <- file.path(explorer_dir, "weo-fiscal.csv")
read_panel <- function(path) {
  d <- read.csv(path, na.strings = c("", "NA"))
  stopifnot(!anyDuplicated(d[c("iso3c", "year")]))
  d
}
key <- function(d, lag = 0) paste(d$iso3c, d$year - lag)
d <- read_panel(base)
n <- read_panel(norms)
f <- read_panel(fiscal)
# The archived panel stored balance at a different power of ten in each
# country (1e-6 for most, 1e-9 for 14 countries, 1e-12 for Korea). Recover
# each country's factor by matching to the WEO balance, then check the fit.
stopifnot(max(abs(d$fiscal_balance), na.rm = TRUE) < 0.001)
weo_now <- f$fiscal_balance_pct_gdp[match(key(d), key(f))]
usable <- is.finite(weo_now) & abs(weo_now) > 0.5 & d$fiscal_balance * weo_now > 0
scale <- tapply(weo_now[usable] / d$fiscal_balance[usable], d$iso3c[usable], median)
scale <- 10^round(log10(scale))
stopifnot(all(d$iso3c %in% names(scale)))
d$fiscal_balance <- d$fiscal_balance * scale[d$iso3c]
ratio <- tapply(d$fiscal_balance[usable] / weo_now[usable], d$iso3c[usable], median)
irish_crisis <- with(d, fiscal_balance[iso3c == "IRL" & year == 2010])
stopifnot(length(irish_crisis) == 1, abs(irish_crisis + 32.1344) < 0.01,
          all(ratio > 0.5 & ratio < 1.5),
          max(abs(d$fiscal_balance), na.rm = TRUE) < 100)
identity <- with(f, revenue_pct_gdp - expenditure_pct_gdp - fiscal_balance_pct_gdp)
stopifnot(sum(is.finite(identity)) > 1000, max(abs(identity), na.rm = TRUE) <= 0.01,
          all(f$expenditure_pct_gdp > 0, na.rm = TRUE))
d$lag_ndi <- n$ndi_llm[match(key(d, 1), key(n))]
d$ndi_llm <- n$ndi_llm[match(key(d), key(n))]
d$prior_surplus <- ave(d$surplus, d$iso3c, FUN = function(x) c(0, head(cumsum(x), -1)))
# Forward changes serve the walkthrough and lab. Disposition uses the
# contemporaneous changes from t-1 to t in the original classification rule.
fields <- c("debt_pct_gdp", "revenue_pct_gdp", "expenditure_pct_gdp")
with_fiscal <- function(panel) {
  for (v in c("fiscal_balance_pct_gdp", fields)) {
    panel[[v]] <- f[[v]][match(key(panel), key(f))]
    panel[[paste0("change_", v)]] <- f[[v]][match(key(panel, -1), key(f))] - panel[[v]]
  }
  panel
}
d <- with_fiscal(d)
past <- match(key(d, 1), key(f))
delta_debt <- d$debt_pct_gdp - f$debt_pct_gdp[past]
delta_exp <- d$expenditure_pct_gdp - f$expenditure_pct_gdp[past]
delta_rev <- d$revenue_pct_gdp - f$revenue_pct_gdp[past]
eligible <- with(d, state %in% c("S1", "S2p") & next_year == year + 1 &
                   next_state %in% c("S1", "S2p")) &
  complete.cases(delta_debt, delta_exp, delta_rev)
save <- delta_debt <= -0.5 & delta_exp <= 0.5
redistribute <- !save & (delta_exp >= 0.5 | delta_rev <= -0.5)
d$redistribute <- ifelse(eligible & (save | redistribute), as.integer(redistribute), NA_integer_)
ireland_fiscal <- with_fiscal(data.frame(iso3c = "IRL", year = 1990:max(f$year[f$iso3c == "IRL"])))

coefs <- read.csv(archive)
transitions <- data.frame(id = c("onset", "continue", "collapse"),
                          model = c("T1 macro", "T2 macro", "T3 + macro"),
                          state = c("D", "S1", "S2p"), event = c("S1", "S2p", "D"))
for (i in seq_len(nrow(transitions))) {
  t <- transitions[i, ]
  b <- subset(coefs, model == t$model)
  stopifnot(nrow(b) >= 5, !"(Intercept)" %in% b$term)
  in_risk <- d$state == t$state & d$next_year == d$year + 1 &
    d$next_state %in% c("D", "S1", "S2p")
  d[[t$id]] <- ifelse(in_risk, as.integer(d$next_state == t$event), NA)
  m <- d[which(in_risk & complete.cases(d[b$term])), ]
  mixed <- tapply(m[[t$id]], m$iso3c, function(y) length(unique(y)) == 2)
  m <- m[m$iso3c %in% names(mixed)[mixed], ]
  offset <- drop(as.matrix(m[b$term]) %*% b$estimate)
  # Archived slopes are fixed. Recover omitted country intercepts by likelihood.
  fit <- glm(m[[t$id]] ~ 0 + factor(iso3c), offset = offset,
             family = binomial("cloglog"), data = m)
  stopifnot(fit$converged, all(is.finite(coef(fit))))
  check <- glm(reformulate(c(b$term, "factor(iso3c)"), t$id),
               family = binomial("cloglog"), data = m)
  err <- max(abs(fitted(check) - fitted(fit)))
  cat(t$model, nrow(m), length(unique(m$iso3c)), "max difference from free refit", err, "\n")
  verified <- check$converged && err < 0.001
  transitions$verified[i] <- verified
  d[[paste0("p_", t$id)]] <- if (verified) fitted(fit)[match(key(d), key(m))] else NA_real_
}
# Keep the focused classifier and the broad OECD series distinct.
annual <- read_panel("data/three_country_ndi_annual.csv")
external <- read_panel("data/three_country_ndi_annual_external.csv")
annual$ndi_external <- external$ndi[match(key(annual), key(external))]
quarterly <- read.csv("data/three_country_ndi_quarterly.csv")
broad <- read_panel("data/ndi_panel_llm_v2.csv")
overlap <- read_panel("data/augmented_panel_norm_overlap.csv")
for (v in c("ndi_kw", "nfi_llm", "nci_llm", "norm_bridge_llm", "norm_bridge_kw")) {
  d[[v]] <- overlap[[v]][match(key(d), key(overlap))]
  d[[paste0("lag_", v)]] <- overlap[[v]][match(key(d, 1), key(overlap))]
}
d$gfs_balance <- d$fiscal_balance_pct_gdp
d$gfs_prior <- f$fiscal_balance_pct_gdp[match(key(d, 1), key(f))]
d$gfs_next <- f$fiscal_balance_pct_gdp[match(key(d, -1), key(f))]
d$next_surplus <- ifelse(d$next_year == d$year + 1 &
                          d$next_state %in% c("D", "S1", "S2p"),
                        as.integer(d$next_state != "D"), NA_integer_)
d$lag_debt <- f$debt_pct_gdp[match(key(d, 1), key(f))]
d$lagged_slack <- ifelse(is.na(d$L1_gap), NA_integer_, as.integer(d$L1_gap < -2))
speech <- fread("data/three_country_ndi_speech_predictions.csv",
                select = c("speech_id", "iso3c", "year", "status", "p_substantive", "p_appropriateness"))
flags <- fread("quality_reports/irish_cabinet_match_flags.csv")[result == "Disagreement"]
stopifnot(!anyDuplicated(flags$speech_id), all(speech[flags, on = "speech_id", status] == flags$recorded))
speech[flags, on = "speech_id", status := i.cabinet_status]
office <- speech[status %chin% c("government","cabinet","opposition") &
                   is.finite(p_substantive) & p_substantive > 0 & is.finite(p_appropriateness),
  .(speeches = .N, ndi = weighted.mean(p_appropriateness, p_substantive)),
  by = .(iso3c, year, status = fifelse(status == "opposition", "Opposition", "Government"))]
paper_estimates <- read.csv("explorations/paper_hypotheses_estimates.csv")
archive_tests <- subset(paper_estimates, paper == 3)
forecast <- read.csv("explorations/paper_hypothesis_4_cv.csv")
parliament <- list(annual = annual, quarterly = quarterly, broad = broad, office = office,
                   archive_tests = archive_tests, paper_estimates = subset(paper_estimates, paper == 1 | (paper == 2 & grepl("next_change_debt", model))), forecast = forecast, classified = nrow(speech))
fields_used <- strsplit(paste(
  "iso3c year fiscal_balance state next_state surplus onset continue collapse p_onset p_continue p_collapse",
  "next_surplus redistribute structural_fb L1_fri L1_fc L1_gdp L1_gap L1_elec L1_frag L1_trade L1_inf L1_unemp",
  "prior_surplus ldur lagged_slack lag_debt debt_pct_gdp revenue_pct_gdp expenditure_pct_gdp",
  "change_debt_pct_gdp change_revenue_pct_gdp change_expenditure_pct_gdp gfs_balance gfs_prior gfs_next",
  "ndi_kw ndi_llm nfi_llm nci_llm lag_ndi lag_ndi_kw lag_nfi_llm lag_nci_llm lag_norm_bridge_kw lag_norm_bridge_llm"
), " ", fixed = TRUE)[[1]]
payload <- toJSON(list(rows = d[fields_used], transitions = transitions, parliament = parliament,
                       irelandFiscal = ireland_fiscal,
                       irelandGNIStar = read.csv(file.path(explorer_dir, "ireland-gni-star.csv"))), dataframe = "rows",
                  na = "null", digits = 12)
writeLines(gsub("<", "\\u003c", payload, fixed = TRUE), snapshot)
render()
