# Long-term sea-level sources

Reviewed 2026-09-11. These are research scenarios applied to present-day terrain,
not validated future flood boundaries. No runtime calls to GitHub or paid APIs.

## Turner et al. (2023)

- Paper: https://doi.org/10.1029/2023EF003550 (Earth's Future, Table 2 and §2.7).
- Author archive: https://zenodo.org/records/7997863 (metadata: other-open).
- Author repository: https://github.com/fiona-turner/2500-projections
- Pinned commit: `5f67ce890f593edf831192b84ea1aee55678e471`.
- Final method: `Creating ice sheet p-boxes.ipynb` at that commit.
- Baseline: 2020. Global total, SSP1-2.6 and SSP2-4.5, metres.

The repository's original `GMSL_*_quantiles.csv` averages the ice-sheet studies
and does **not** reproduce the final published Table 2. Do not use those files
as the published p-box. The final notebook takes the minimum lower ice-sheet
quantiles and maximum upper ice-sheet quantiles across studies, then adds
matching quantiles of both ice sheets, glaciers, thermal expansion and land
water storage (full correlation assumption).

`components.json` contains the 2150–2500 source rows at five-year intervals,
preserving the numeric values from 18 component CSVs. Column probabilities are
0.05, 0.167, 0.833, 0.95, following author notebook indices 7,19,87,99. No median
is derived; the author notebook's average central value is not used as a
probabilistic median. Source CSV SHA-256 hashes are in `provenance.json`.

Preparation: download the listed source CSVs from the pinned repository's
`Created-data/` directory, `quantiles.csv`, and the three KNMI files below to
one directory; run `python3 scripts/prepare-sea-long-term.py /absolute/input`.
It reproduces the final p-box and checks all 24 rounded total values in the
published 2300/2400/2500 table before writing the browser dataset. No new
temporal interpolation or extrapolation is performed by the app. Author
projections themselves contain interpolations and statistical extensions
beyond 2300; five-year controls do not imply five-year forecast accuracy.

## IPCC AR6

https://www.ipcc.ch/report/ar6/wg1/downloads/report/IPCC_AR6_WGI_Chapter09.pdf
(2300 global assessment, §9.6.3.5).

1995–2014 baseline; assessed low-confidence likely ranges:
SSP1-2.6 0.3–3.1m; SSP5-8.5 1.7–6.8m. Only 2300 is exposed in this profile;
no made-up median, medium-emission assessment, or connecting trajectory.
These ranges are not maximum physically possible levels and do not cover
all low-likelihood/high-impact ice-sheet outcomes.

## KNMI'23 / Dewi Le Bars

https://zenodo.org/records/14047707 — CC BY 4.0.
The three original long-term CSVs are saved alongside this document.
Baseline 1995–2014; source endpoint 2300.5 (shown as 2300 following the public
scenario year label); quantiles 17 and 83. Both median cells at that endpoint
are empty. Netherlands, Bonaire and Saba values are displayed in a separate
regional comparison table, never extrapolated to other countries and never
silently substituted for the global map scenario. These anomalies are not
absolute NAP/local vertical-datum heights.

## Display and limits

- Existing NASA 2030–2150 regional mode remains independent.
- Red in long-term mode = lower-bound threshold; orange = additional upper-bound
  threshold. Internal renderer field `median` is only a threshold adapter here.
- Grey hatching = low land without a verified local ocean path.
- Overview uses the selected long-term bounds for both coarse and remembered
  detailed terrain; minimum visible markers indicate locations, not flood area.
- Present terrain, limited DEM and water-mask resolution, unaligned vertical
  datums, defenses, tides/surges, future subsidence/erosion/reclamation remain
  material limitations. No flood probability or safety determination is made.
