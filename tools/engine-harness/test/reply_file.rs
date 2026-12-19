// Appended by CI to a patched copy of the generated uor_reply (Surface.Reply.reply), with uor_prompt
// (Text.Template.prompt) beside it as a dependency. Arguments: the GGUF file and a file of cases, one a line:
// "name;how;roles;texts;count;options;values;cut;expected". `how` is empty when the text goes in as it is, else the
// template's opening (2: thinking off) and the texts, parted by "|", are messages. `cut` is taken off the file's size.
// Every answer must equal the expected numbers: 0 and the answer's bytes, or a refusal's code and its reason.
pub fn reply_main() {
    std::thread::Builder::new().stack_size(8 << 30).spawn(|| {
        let args: Vec<String> = std::env::args().collect();
        let numbers = |line: &str| -> Vec<u64> { line.split_whitespace().map(|n| n.parse().unwrap()).collect() };
        let list = |v: &[u64]| v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l));
        let theirs = |v: &[u64]| v.iter().rev().fold(uor_prompt::List::nil(), |l, &x| uor_prompt::List::cons(x, l));
        let file = std::fs::read(&args[1]).unwrap();
        let size = file.len() as u64;
        // The template is in the header: the first 32 MB hold any vocabulary we serve.
        let head = uor_prompt::Bytes(std::rc::Rc::from(&file[..file.len().min(32 << 20)]));
        let w = Bytes(std::rc::Rc::from(file));
        let (mut equal, mut all) = (0, 0);
        for case in std::fs::read_to_string(&args[2]).unwrap().lines() {
            let part: Vec<&str> = case.split(';').collect();
            let t = std::time::Instant::now();
            let mut text = if part[1].is_empty() { numbers(part[3]) } else { Vec::new() };
            let mut refused = None;
            if !part[1].is_empty() {
                let texts = part[3].split('|').collect::<Vec<_>>().iter().rev().fold(uor_prompt::List::nil(), |l, c| uor_prompt::List::cons(theirs(&numbers(c)), l));
                let mut left = uor_prompt::run(head.clone(), part[1].parse().unwrap(), theirs(&numbers(part[2])), texts, uor_prompt::List::nil()).ok().expect("reply: the prompt overflowed");
                let mut got = Vec::new();
                while let Some((x, more)) = left.uncons() { got.push(x); left = more; }
                if got[0] == 0 { text = got[1..].to_vec(); } else { refused = Some(got); }
            }
            let prompt = t.elapsed().as_secs_f64();
            let got = refused.unwrap_or_else(|| run(w.clone(), size - part[7].parse::<u64>().unwrap(), list(&text), part[4].parse().unwrap(), list(&numbers(part[5])), list(&numbers(part[6])))
                .ok().expect("reply: the call overflowed").items());
            all += 1;
            let same = got == numbers(part[8]);
            equal += same as u32;
            let shown = String::from_utf8_lossy(&got[1..].iter().map(|&b| b as u8).collect::<Vec<u8>>()).into_owned();
            println!("reply: {}, {}: code {}, {shown:?}; {prompt:.2} s for the prompt, {:.2} s in all", if same { "equal" } else { "DIFFERENT" }, part[0], got[0], t.elapsed().as_secs_f64());
        }
        println!("reply: {equal} of {all} answers equal");
        assert!(all > 0 && equal == all);
    }).unwrap().join().unwrap();
}
