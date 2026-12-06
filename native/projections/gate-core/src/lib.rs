// The certified app words, linked natively for the differential gate (tools/projections/vectors.py). Decides nothing.
include!("../../words.rs");

judge!(by_judge_appwindow, holospace_appwindow_judge, 2);
judge!(by_judge_appdialog, holospace_appdialog_judge, 2);
judge!(by_judge_appfile, holospace_appfile_judge, 2);
judge!(by_judge_appfetch, holospace_appfetch_judge, 1);
judge!(by_judge_appexternal, holospace_appexternal_judge, 1);
judge!(by_judge_appipc, holospace_appipc_judge, 1);
judge!(by_judge_appapi, holospace_appapi_judge, 1);
dispatch!(by_dispatch_appwindow, holospace_appwindow_dispatch);
dispatch!(by_dispatch_appdialog, holospace_appdialog_dispatch);
dispatch!(by_dispatch_appfile, holospace_appfile_dispatch);
dispatch!(by_dispatch_appfetch, holospace_appfetch_dispatch);
dispatch!(by_dispatch_appexternal, holospace_appexternal_dispatch);
dispatch!(by_dispatch_appipc, holospace_appipc_dispatch);
dispatch!(by_dispatch_appapi, holospace_appapi_dispatch);

/// The judge for a word, by its name.
pub fn judge(word: &str, labels: &[u64]) -> Option<u64> {
    match word {
        "appwindow" => by_judge_appwindow(labels),
        "appdialog" => by_judge_appdialog(labels),
        "appfile" => by_judge_appfile(labels),
        "appfetch" => by_judge_appfetch(labels),
        "appexternal" => by_judge_appexternal(labels),
        "appipc" => by_judge_appipc(labels),
        "appapi" => by_judge_appapi(labels),
        _ => None,
    }
}

/// The dispatch for a word, by its name.
pub fn dispatch(word: &str, line: &[u8]) -> Option<Vec<u8>> {
    match word {
        "appwindow" => by_dispatch_appwindow(line),
        "appdialog" => by_dispatch_appdialog(line),
        "appfile" => by_dispatch_appfile(line),
        "appfetch" => by_dispatch_appfetch(line),
        "appexternal" => by_dispatch_appexternal(line),
        "appipc" => by_dispatch_appipc(line),
        "appapi" => by_dispatch_appapi(line),
        _ => None,
    }
}
