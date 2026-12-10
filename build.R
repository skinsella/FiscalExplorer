# Run from the NormsMeasurement root with Rscript surplus-explorer/build.R.
library(jsonlite)
library(data.table)
base <- "../SurplusPaper/data/expanded_panel.csv"
archive <- "../SurplusPaper/Analysis/output/baseline_coefficients.csv"
norms <- "data/augmented_panel_ndi_llm_v2.csv"
gfs <- "../SurplusPolitics/data/gfs_annual.csv"
disposition <- "data/surplus_subpanel_with_disposition.csv"
read_panel <- function(path) {
  d <- read.csv(path, na.strings = c("", "NA"))
  stopifnot(!anyDuplicated(d[c("iso3c", "year")]))
  d
}
key <- function(d, lag = 0) paste(d$iso3c, d$year - lag)
d <- read_panel(base)
n <- read_panel(norms)
f <- read_panel(gfs)
s <- read_panel(disposition)
d$lag_ndi <- n$ndi_llm[match(key(d, 1), key(n))]
d$ndi_llm <- n$ndi_llm[match(key(d), key(n))]
d$prior_surplus <- ave(d$surplus, d$iso3c, FUN = function(x) c(0, head(cumsum(x), -1)))
d$redistribute <- match(s$disposition[match(key(d), key(s))], c("save", "redistribute")) - 1L
for (v in c("debt_pct_gdp", "revenue_pct_gdp", "expenditure_pct_gdp")) {
  d[[v]] <- f[[v]][match(key(d), key(f))]
  d[[paste0("change_", v)]] <- f[[v]][match(key(d, -1), key(f))] - d[[v]]
}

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
d$gfs_balance <- f$fiscal_balance_pct_gdp[match(key(d), key(f))]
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
                   archive_tests = archive_tests, paper_estimates = subset(paper_estimates, paper %in% 1:2), forecast = forecast, classified = nrow(speech))
template <- paste(readLines("surplus-explorer/page.html", warn = FALSE), collapse = "\n")
js <- paste(readLines("surplus-explorer/lab.js", warn = FALSE), collapse = "\n")
payload <- toJSON(list(rows = d, transitions = transitions, parliament = parliament), dataframe = "rows",
                  na = "null", digits = 12)
parts <- strsplit(template, "<!-- APP -->", fixed = TRUE)[[1]]
stopifnot(length(parts) == 2)
out <- "surplus-explorer/Fiscal-Surplus-Explorer.html"
writeLines(c(parts[1], '<script id="dataset" type="application/json">',
             gsub("<", "\\u003c", payload, fixed = TRUE), "</script>",
             "<script>", js, "</script>", parts[2]), out)
