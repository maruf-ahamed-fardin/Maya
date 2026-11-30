// The wake phrase for Maya: supports BOTH standalone "Maya ..." at the start of an utterance AND
// greeting + name ("Hey Maya ...", "Hi Maya ...", "Okay Maya ..."). Ported in step with voice/main.swift.
// Near-misses the speech recogniser writes for "Maya" ("Maya's", "Maiya", "Mya", "Maja") count too.
// Anti-false-positive guards prevent mid-sentence mentions ("I told Maya") or third-person statements
// without a comma ("Maya is great") from waking Maya by mistake.

const GREETINGS: [&str; 7] = ["hey", "hi", "hay", "heya", "hiya", "ok", "okay"];
const FILLERS: [&str; 6] = ["um", "uh", "ah", "er", "accha", "achha"];
const DEFAULT_CANONICAL: &str = "maya";
const DEFAULT_NAMES: [&str; 5] = ["maya", "mayas", "maiya", "mya", "maja"];
// Third-person verbs directly after standalone "Maya" (with no comma/exclamation) signal talking ABOUT someone, not TO Maya.
const NARRATIVE_NEXT: [&str; 9] = ["is", "was", "were", "has", "had", "said", "told", "went", "lives"];

pub struct WakeWord {
    names: Vec<String>,
    /// The chosen custom name ("Nova"); None for the default, Maya.
    custom: Option<String>,
}

impl Default for WakeWord {
    fn default() -> Self {
        WakeWord { names: DEFAULT_NAMES.map(String::from).to_vec(), custom: None }
    }
}

/// A word of the text, lowercased without apostrophes ("Maya's" -> "mayas"), and where it sits (byte offsets).
pub struct Token {
    pub word: String,
    pub start: usize,
    pub end: usize,
}

pub struct Scan {
    pub rest: Option<String>,
    pub distance: Option<usize>,
}

impl WakeWord {
    pub fn custom(&self) -> Option<&str> {
        self.custom.as_deref()
    }

    /// Sets the wake name; None, "" or "Maya" goes back to Maya. Letters only, 4 to 20 of them (the
    /// rule in sidecar/wakename.mjs); anything else is refused (returns false) and the name stays as it was.
    pub fn set_name(&mut self, raw: Option<&str>) -> bool {
        let w: String = raw.unwrap_or("").to_lowercase().chars().filter(|c| c.is_alphabetic()).collect();
        if w.is_empty() || w == DEFAULT_CANONICAL {
            *self = WakeWord::default();
            return true;
        }
        let n = w.chars().count();
        if !(4..=20).contains(&n) {
            return false;
        }
        let mut cs = w.chars();
        self.custom = cs.next().map(|f| f.to_uppercase().chain(cs).collect());
        self.names = vec![w];
        true
    }

    /// Whether a heard word (within the allowed edits) is shaped like the name.
    fn plausible(&self, heard: &str) -> bool {
        match (&self.custom, self.names.first()) {
            (Some(_), Some(n)) => heard.chars().next() == n.chars().next() && heard.chars().count() + 1 >= n.chars().count(),
            _ => DEFAULT_NAMES.contains(&heard) || (heard.starts_with('m') && heard.ends_with('a') && (3..=5).contains(&heard.chars().count())),
        }
    }

    /// Edits allowed for the matched name. Default Maya matches exact variants in DEFAULT_NAMES (0 edits so
    /// unrelated short words like "major", "many", "make", "more" never trigger). Longer custom names allow 1-2 edits.
    fn allowed_edits(&self) -> i64 {
        if self.custom.is_none() {
            return 0;
        }
        let n = self.names.first().map_or(0, |n| n.chars().count());
        if n >= 8 {
            2
        } else if n >= 6 {
            1
        } else {
            0
        }
    }

    /// What was said after the phrase ("" if nothing yet), or None when the phrase isn't there.
    pub fn match_rest(&self, text: &str) -> Option<String> {
        self.scan(text).rest
    }

    /// Scans for either:
    /// 1) Greeting + Name at start ("Hey Maya, open Chrome", "Hi Maya", "Okay Maya")
    /// 2) Standalone Name at utterance/sentence start ("Maya, open Chrome", "Maya amar screen dekho", "Maya")
    pub fn scan(&self, text: &str) -> Scan {
        let words = tokens(text);
        let mut closest: Option<usize> = None;

        // Pass 1: Greeting + Name ("Hey Maya ...", "Hi Maya ...", "Um hey Maya ...")
        for i in 0..words.len().saturating_sub(1) {
            let w = &words[i];
            if !GREETINGS.contains(&w.word.as_str()) {
                continue;
            }
            let before = &text[if i == 0 { 0 } else { words[i - 1].end }..w.start];
            // Up to two stray words may come first ("um", "okay", a cough heard as "the"); live text rarely has a full stop.
            let at_start = i <= 2 || before.contains(['.', '?', '!']);
            // Only spaces or a comma between greeting and name ("Hey, Maya").
            if !text[w.end..words[i + 1].start].chars().all(|c| c == ' ' || c == ',') {
                continue;
            }
            let mut candidates = vec![(words[i + 1].word.clone(), words[i + 1].end, self.allowed_edits())];
            // Split in two ("Ma ya", "Jar vis"): joined, it must match cleanly.
            if i + 2 < words.len() {
                let split_allowed = if self.custom.is_none() { 0 } else { self.allowed_edits() - 1 };
                candidates.push((words[i + 1].word.clone() + &words[i + 2].word, words[i + 2].end, split_allowed));
            }
            for (name, end, allowed) in candidates {
                let d = self.distance(&name);
                closest = Some(closest.map_or(d, |c| c.min(d)));
                if (d as i64) <= allowed && self.plausible(&name) && at_start {
                    let rest = text[end..].trim_start_matches(|c: char| !c.is_alphanumeric());
                    return Scan { rest: Some(rest.trim().to_string()), distance: Some(d) };
                }
            }
        }

        // Pass 2: Standalone wake name at the very start of the utterance or right after sentence-ending punctuation
        // ("Maya", "Maya open Chrome", "Maya, is it raining?", "Um Maya check this", "Done. Maya open Mail").
        for (i, w) in words.iter().enumerate() {
            let before = &text[if i == 0 { 0 } else { words[i - 1].end }..w.start];
            let after_filler = i == 1 && FILLERS.contains(&words[0].word.as_str());
            let at_sentence_start = i == 0 || after_filler || before.contains(['.', '?', '!']);
            if !at_sentence_start {
                continue;
            }
            // Don't treat "Hey. Maya" as standalone wake if a greeting just ended in a stray period right before it.
            if i > 0 && GREETINGS.contains(&words[i - 1].word.as_str()) && before.contains('.') {
                continue;
            }
            let mut candidates = vec![(w.word.clone(), w.end, i + 1, self.allowed_edits())];
            if i + 1 < words.len() && text[w.end..words[i + 1].start].chars().all(|c| c == ' ') {
                let split_allowed = if self.custom.is_none() { 0 } else { self.allowed_edits() - 1 };
                candidates.push((w.word.clone() + &words[i + 1].word, words[i + 1].end, i + 2, split_allowed));
            }
            for (name, end, next_idx, allowed) in candidates {
                let d = self.distance(&name);
                closest = Some(closest.map_or(d, |c| c.min(d)));
                if (d as i64) <= allowed && self.plausible(&name) {
                    // Guard against talking ABOUT Maya ("Maya is great", "Maya was here") unless punctuated ("Maya, is it raining?").
                    if let Some(next_w) = words.get(next_idx) {
                        let gap = &text[end..next_w.start];
                        let has_pause = gap.contains([',', '!', ':', ';', '.']);
                        if !has_pause && NARRATIVE_NEXT.contains(&next_w.word.as_str()) {
                            continue;
                        }
                    }
                    let rest = text[end..].trim_start_matches(|c: char| !c.is_alphanumeric());
                    return Scan { rest: Some(rest.trim().to_string()), distance: Some(d) };
                }
            }
        }

        Scan { rest: None, distance: closest }
    }

    fn distance(&self, word: &str) -> usize {
        self.names.iter().map(|n| edits(word, n)).min().unwrap_or(usize::MAX)
    }
}

/// What follows the first n words of the text: the wake phrase as first heard, once a later reading of it no longer
/// matches, so it still isn't sent as part of the request.
pub fn dropping(n: usize, text: &str) -> String {
    if n == 0 {
        return text.to_string();
    }
    let words = tokens(text);
    match words.get(n) {
        Some(w) => text[w.start..].trim().to_string(),
        None => String::new(),
    }
}

pub fn tokens(text: &str) -> Vec<Token> {
    let mut out = Vec::new();
    let mut start: Option<usize> = None;
    let push = |s: usize, e: usize, out: &mut Vec<Token>| {
        let w: String = text[s..e].to_lowercase().chars().filter(|&c| c != '\'' && c != '\u{2019}').collect();
        if !w.is_empty() {
            out.push(Token { word: w, start: s, end: e });
        }
    };
    for (i, c) in text.char_indices() {
        let in_word = c.is_alphanumeric() || ((c == '\'' || c == '\u{2019}') && start.is_some());
        if in_word {
            start.get_or_insert(i);
        } else if let Some(s) = start.take() {
            push(s, i, &mut out);
        }
    }
    if let Some(s) = start {
        push(s, text.len(), &mut out);
    }
    out
}

fn edits(a: &str, b: &str) -> usize {
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    if a.is_empty() || b.is_empty() {
        return a.len().max(b.len());
    }
    let mut prev: Vec<usize> = (0..=b.len()).collect();
    let mut cur = prev.clone();
    for i in 1..=a.len() {
        cur[0] = i;
        for j in 1..=b.len() {
            cur[j] = (prev[j] + 1).min(cur[j - 1] + 1).min(prev[j - 1] + usize::from(a[i - 1] != b[j - 1]));
        }
        std::mem::swap(&mut prev, &mut cur);
    }
    prev[b.len()]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(w: &WakeWord, text: &str, want: Option<&str>) {
        assert_eq!(w.match_rest(text).as_deref(), want, "{text:?}");
    }

    #[test]
    fn maya_standalone_and_hey_maya_phrases() {
        let w = WakeWord::default();
        for (text, want) in [
            // Standalone "Maya"
            ("Maya", Some("")),
            ("Maya.", Some("")),
            ("Maya open Chrome", Some("open Chrome")),
            ("Maya, open Chrome.", Some("open Chrome.")),
            ("maya what time is it?", Some("what time is it?")),
            ("Maya amar screen dekho", Some("amar screen dekho")),
            ("Maya, ki khobor?", Some("ki khobor?")),
            ("Maya, is it raining?", Some("is it raining?")),
            ("Um Maya open YouTube", Some("open YouTube")),
            ("Accha, Maya check my notes", Some("check my notes")),
            ("Done. Maya, open Mail", Some("open Mail")),
            ("Maiya open browser", Some("open browser")),
            ("Mya, play music", Some("play music")),
            ("Ma ya open files", Some("open files")),
            // Greeting + "Maya"
            ("Hey Maya", Some("")),
            ("Hey Maya, open Chrome.", Some("open Chrome.")),
            ("hey maya open chrome", Some("open chrome")),
            ("Hey, Maya.", Some("")),
            ("Hi Maya what time is it?", Some("what time is it?")),
            ("Okay Maya, check my screen", Some("check my screen")),
            ("Hey Maya's, open Notes", Some("open Notes")),
            ("Hey Maiya, play some music", Some("play some music")),
            ("HEY MAYA! What's on today?", Some("What's on today?")),
            ("Hey Maya\u{2019} open notes", Some("open notes")),
            ("Um hey Maya, open Mail", Some("open Mail")),
            ("That's it. Hey Maya, open Mail", Some("open Mail")),
            // False-positive rejections
            ("Maya is great", None),
            ("Maya was there yesterday", None),
            ("Maya said hello", None),
            ("I told Maya to call", None),
            ("I told him hey Maya", None),
            ("So I said hey Maya", None),
            ("Hey Mary", None),
            ("Hey Maria", None),
            ("Hey major", None),
            ("Maybe later", None),
            ("Make a note", None),
            ("Hey there", None),
            ("Hey", None),
            ("Hey. Maya", None),
            ("", None),
        ] {
            check(&w, text, want);
        }
    }

    #[test]
    fn dropping_takes_the_first_words_off() {
        assert_eq!(dropping(1, "Maya, what time is it?"), "what time is it?");
        assert_eq!(dropping(2, "Hey Maya, what time is it?"), "what time is it?");
        assert_eq!(dropping(2, "Hey Maya"), "");
        assert_eq!(dropping(3, "Um hey Maya open Mail"), "open Mail");
        assert_eq!(dropping(0, "open Mail"), "open Mail");
    }

    #[test]
    fn custom_wake_names_work_and_reset_to_maya() {
        let mut w = WakeWord::default();
        assert!(!w.set_name(Some("Bob")));
        assert!(!w.set_name(Some("a really very long name for this")));
        assert!(w.set_name(Some("Nova")));
        assert_eq!(w.custom(), Some("Nova"));
        check(&w, "Hey Nova, play music", Some("play music"));
        check(&w, "Nova, play music", Some("play music"));
        check(&w, "Hey Nora", None);
        check(&w, "Nova is great", None);
        check(&w, "Hey Maya", None);
        assert!(w.set_name(Some("")));
        assert_eq!(w.custom(), None);
        check(&w, "Maya, open Mail", Some("open Mail"));
        check(&w, "Hey Maya, open Mail", Some("open Mail"));
        check(&w, "Hey Nova", None);
        assert!(w.set_name(Some("Maya")));
        assert_eq!(w.custom(), None);
        assert!(w.set_name(None));
    }
}
