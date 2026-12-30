// Range answers from the certified serve decision the desktop core calls.
// The cases are the ones a page can send: first bytes, middle, suffix, open-ended,
// past the end, malformed, multiple ranges, a zero-length file, and headers that
// must not panic.

use hologram_range_judge::{run, Adt0, Adt1, Bytes};

fn ask(cause: u64, file: &[u8], header: &[u8]) -> Result<(u64, Vec<u8>, Vec<u8>, Vec<u8>), ()> {
    match run(Adt0::C0(
        cause,
        file.len() as u64,
        Bytes::lit(header),
        Bytes::lit(file),
        Bytes::lit(b"application/octet-stream"),
    )) {
        Ok(Adt1::C0(status, _, _, kind, range, _, body)) => {
            Ok((status, kind.octets().to_vec(), range.octets().to_vec(), body.octets().to_vec()))
        }
        Err(_) => Err(()),
    }
}

#[test]
fn range_answers_match_the_cases_a_page_sends() {
    let file = b"0123456789";
    let cases: &[(&[u8], u64, &[u8], &[u8])] = &[
        (b"bytes=0-1", 206, b"bytes 0-1/10", b"01"),
        (b"bytes=4-6", 206, b"bytes 4-6/10", b"456"),
        (b"bytes=-3", 206, b"bytes 7-9/10", b"789"),
        (b"bytes=7-", 206, b"bytes 7-9/10", b"789"),
        (b"bytes=10-", 416, b"bytes */10", b""),
        (b"nope", 200, b"", file),
        (b"bytes=0-1,2-3", 200, b"", file),
    ];
    for (header, status, range, body) in cases {
        let got = ask(0, file, header).expect("a readable range");
        assert_eq!(got.0, *status, "{}", String::from_utf8_lossy(header));
        assert_eq!(got.2, *range, "{}", String::from_utf8_lossy(header));
        assert_eq!(got.3, *body, "{}", String::from_utf8_lossy(header));
    }
    let empty = ask(0, b"", b"bytes=0-0").expect("a zero-length file");
    assert_eq!(empty.0, 416);
    assert!(empty.3.is_empty());
}

#[test]
fn a_bad_range_does_not_panic_and_does_not_return_the_file() {
    let file = b"0123456789";
    for header in [
        &b""[..],
        &[0xff, 0xfe, 0x80][..],
        b"bytes=999999999999999999999999-",
        b"bytes=18446744073709551616-",
    ] {
        match ask(0, file, header) {
            Ok((status, _, _, body)) => {
                assert!(status == 200 || status == 416 || status == 400, "{status}");
                if status != 200 {
                    assert_ne!(body, file);
                }
            }
            Err(()) => {}
        }
    }
    let long = format!("bytes=0-{}", "9".repeat(400));
    let _ = ask(0, file, long.as_bytes());
}

#[test]
fn a_refusal_never_returns_the_file_bytes_length_or_type() {
    let file = b"secret-bytes";
    let refusals = [
        (1, 404, &b"this app carries no release"[..]),
        (2, 404, &b"not a release path"[..]),
        (3, 404, &b"not in the release"[..]),
        (4, 404, &b"not carried"[..]),
        (5, 500, "a release file's bytes are not the ones its \u{3ba} names".as_bytes()),
    ];
    for (cause, status, body) in refusals {
        for header in [&b""[..], &b"bytes=0-1"[..], &b"bytes=99-"[..], &b"nope"[..]] {
            let got = ask(cause, file, header).expect("a refusal");
            assert_eq!(got.0, status, "cause {cause}");
            assert_eq!(got.1, b"text/plain; charset=utf-8", "cause {cause}");
            assert!(got.2.is_empty(), "cause {cause} revealed a length");
            assert_eq!(got.3, body, "cause {cause}");
            assert_ne!(got.3, file);
        }
    }
}
