# Fund Finder

Builds client portfolios from amount, horizon and risk appetite, and ranks regular-plan growth funds within their SEBI category by quartile consistency, Sortino, Sharpe, standard deviation and largest fall.

**Start:** double-click `Start Fund Finder.command`. Keep the window it opens; close it to stop the app.

**Update:** press *Refresh data* once a month, from the 3rd onwards. Figures always use the last completed month-end.

**Published page:** after a refresh, republish the files in `web/` to update the online copy.

## Files
- `app/amfi.py`: downloads NAVs, maps categories, picks one scheme code per fund
- `web/index.html`: page layout and styles, used locally and when published
- `web/screen.js`: the fund screener
- `web/build.js`: portfolio builder, proposal and the starting allocation grid (`RAW`)
- `web/calc.js`: all ratios, quartiles and scoring
- `app/server.py`: local web server (this computer only)
- `data/`: downloaded NAVs; safe to delete, but a full download takes about 10 minutes

## Checks
- `node --test tests/*.test.js` and `python3 tests/test_amfi.py`: calculation and data rules
- `python3 tests/cross_check.py 101762`: recomputes one fund from a second source
- `python3 tests/check_overrides.py`: checks funds that AMFI leaves unlabelled (`REGULAR_GROWTH` in `amfi.py`)
