//! Medsis core: the parts that must never guess.
//!   search  - find the lines of Maya's papers that match a question (BM25)
//!   closest - match a misspelt medicine name from a strip to one in her papers
//! Compiled to WebAssembly so one file runs on Windows, macOS and Linux.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "lowercase")]
enum Request {
    Search { docs: Vec<Doc>, query: String, limit: usize },
    Closest { word: String, candidates: Vec<String> },
}

#[derive(Deserialize, Clone)]
pub struct Doc {
    pub id: String,
    pub text: String,
    #[serde(default = "one")]
    pub boost: f64,
}
fn one() -> f64 { 1.0 }

#[derive(Serialize, Debug)]
pub struct Hit { pub id: String, pub score: f64, pub coverage: f64 }

// ---------- words ----------

const STOP: &[&str] = &[
    "a", "an", "and", "are", "about", "am", "at", "be", "been", "but", "by", "can", "could", "did", "do", "does", "for", "from",
    "had", "has", "have", "how", "i", "if", "in", "is", "it", "its", "me", "my", "of", "on", "or", "our", "say", "she", "should",
    "so", "tell", "that", "the", "their", "them", "then", "there", "they", "this", "to", "was", "we", "were", "what", "when",
    "where", "which", "who", "why", "will", "with", "would", "you", "your", "her", "still", "any", "now", "get", "need", "much",
    "many", "paper", "papers", "mean", "means", "please", "maya", "ok", "okay", "just", "going", "go", "take", "taking",
];

/// Everyday words Maya might use, mapped to the words clinic staff wrote.
const SAME: &[(&str, &[&str])] = &[
    ("sugar", &["hba1c", "glucose", "diabet"]),
    ("diabet", &["hba1c", "sugar"]),
    ("a1c", &["hba1c"]),
    ("bp", &["blood", "pressure"]),
    ("tablet", &["medicine"]),
    ("pill", &["medicine"]),
    ("strip", &["medicine"]),
    ("drug", &["medicine"]),
    ("medication", &["medicine"]),
    ("dose", &["medicine", "mg"]),
    ("statin", &["atorvastatin"]),
    ("fat", &["cholesterol", "ldl", "triglyceride"]),
    ("cholesterol", &["ldl"]),
    ("jab", &["vaccine"]),
    ("injection", &["vaccine"]),
    ("vaccination", &["vaccine"]),
    ("flu", &["influenza"]),
    ("kidney", &["creatinine", "egfr", "urine", "albumin"]),
    ("liver", &["alt"]),
    ("thyroid", &["tsh"]),
    ("appointment", &["visit"]),
    ("checkup", &["visit"]),
    ("feet", &["foot"]),
    ("ankle", &["swelling"]),
    ("swollen", &["swelling"]),
    ("lung", &["chest", "infection"]),
    ("check", &["screening"]),
    ("antibiotic", &["azithromycin"]),
    ("hospital", &["discharge", "admission", "infection"]),
    ("eat", &["food", "fasting"]),
    ("fast", &["fasting", "eat"]),
    ("diet", &["food"]),
    ("exercise", &["walk", "activity"]),
    ("allergic", &["allergy"]),
    ("sight", &["vision", "eye"]),
    ("disagree", &["different"]),
    ("contradict", &["disagree"]),
    ("better", &["improved", "controlled"]),
    ("improving", &["improved", "controlled"]),
];

fn stem(w: &str) -> String {
    for (end, with) in [("ies", "y"), ("sses", "ss"), ("ings", ""), ("ing", ""), ("ed", ""), ("s", "")] {
        if let Some(root) = w.strip_suffix(end) {
            if root.len() >= 3 && !(end == "s" && root.ends_with('s')) && w != "diabetes" {
                return format!("{root}{with}");
            }
        }
    }
    if w == "diabetes" || w == "diabetic" { return "diabet".into(); }
    w.to_string()
}

fn words(text: &str) -> Vec<String> {
    text.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty() && !STOP.contains(w))
        .map(stem)
        .collect()
}

// ---------- search ----------

pub fn search(docs: &[Doc], query: &str, limit: usize) -> Vec<Hit> {
    let asked: Vec<String> = { let mut seen = HashSet::new(); words(query).into_iter().filter(|w| seen.insert(w.clone())).collect() };
    let mut terms: HashMap<String, f64> = asked.iter().map(|w| (w.clone(), 1.0)).collect();
    for w in &asked {
        for (from, to) in SAME {
            if stem(from) == *w { for t in *to { terms.entry(stem(t)).or_insert(0.5); } }
        }
    }
    let bags: Vec<Vec<String>> = docs.iter().map(|d| words(&d.text)).collect();
    let n = docs.len() as f64;
    let avg = bags.iter().map(|b| b.len()).sum::<usize>() as f64 / n.max(1.0);
    let mut df: HashMap<&str, f64> = HashMap::new();
    for bag in &bags {
        for w in bag.iter().map(|w| w.as_str()).collect::<HashSet<_>>() { *df.entry(w).or_default() += 1.0; }
    }
    // How much of the question is even mentioned anywhere: low coverage = "your papers don't say".
    let known = |w: &String| df.contains_key(w.as_str())
        || SAME.iter().any(|(f, to)| stem(f) == *w && to.iter().any(|t| df.contains_key(stem(t).as_str())));
    let coverage = if asked.is_empty() { 0.0 } else { asked.iter().filter(|w| known(w)).count() as f64 / asked.len() as f64 };

    let mut hits: Vec<Hit> = docs.iter().zip(&bags).filter_map(|(d, bag)| {
        let mut score = 0.0;
        for (t, weight) in &terms {
            let tf = bag.iter().filter(|w| *w == t).count() as f64;
            if tf == 0.0 { continue; }
            let f = df[t.as_str()];
            let idf = (1.0 + (n - f + 0.5) / (f + 0.5)).ln();
            score += weight * idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * bag.len() as f64 / avg));
        }
        (score > 0.0).then(|| Hit { id: d.id.clone(), score: score * d.boost, coverage })
    }).collect();
    hits.sort_by(|a, b| b.score.total_cmp(&a.score).then(a.id.cmp(&b.id)));
    hits.truncate(limit);
    hits
}

// ---------- closest ----------

fn distance(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut row: Vec<usize> = (0..=b.len()).collect();
    for (i, ca) in a.chars().enumerate() {
        let mut diag = row[0];
        row[0] = i + 1;
        for (j, cb) in b.iter().enumerate() {
            let next = (diag + (ca != *cb) as usize).min(row[j] + 1).min(row[j + 1] + 1);
            diag = std::mem::replace(&mut row[j + 1], next);
        }
    }
    row[b.len()]
}

/// The one candidate within a small spelling distance, or None if nothing or more than one is as close.
pub fn closest(word: &str, candidates: &[String]) -> Option<String> {
    let w = word.to_lowercase();
    if w.chars().count() < 4 { return None; }
    let mut scored: Vec<(usize, &String)> = candidates.iter().map(|c| (distance(&w, &c.to_lowercase()), c)).collect();
    scored.sort();
    let (best, name) = scored.first()?;
    let allowed = if w.chars().count() >= 8 { 2 } else { 1 };
    if *best > allowed || scored.get(1).is_some_and(|(d, _)| d == best) { return None; }
    Some((*name).clone())
}

// ---------- WebAssembly door: JSON in, JSON out ----------

pub fn handle(json: &str) -> String {
    match serde_json::from_str::<Request>(json) {
        Ok(Request::Search { docs, query, limit }) => serde_json::to_string(&search(&docs, &query, limit)),
        Ok(Request::Closest { word, candidates }) => serde_json::to_string(&closest(&word, &candidates)),
        Err(e) => serde_json::to_string(&serde_json::json!({ "error": e.to_string() })),
    }
    .unwrap_or_else(|_| "null".into())
}

#[no_mangle]
pub extern "C" fn reserve(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()) as *mut u8
}

/// # Safety
/// `ptr`/`len` must come from `reserve` or `call`.
#[no_mangle]
pub unsafe extern "C" fn release(ptr: *mut u8, len: usize) {
    drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)));
}

/// Takes ownership of the request buffer; returns (ptr << 32 | len) of the reply.
/// # Safety
/// `ptr`/`len` must come from `reserve`.
#[no_mangle]
pub unsafe extern "C" fn call(ptr: *mut u8, len: usize) -> u64 {
    let input = Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len));
    let out = handle(&String::from_utf8_lossy(&input)).into_bytes().into_boxed_slice();
    let n = out.len() as u64;
    ((Box::into_raw(out) as *mut u8 as usize as u64) << 32) | n
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test] fn finds_by_everyday_words() {
        let docs = [("a", "HbA1c 6.8 % on 10 November"), ("b", "Losartan 50 mg once daily"), ("c", "Influenza vaccine given")]
            .map(|(i, t)| Doc { id: i.into(), text: t.into(), boost: 1.0 });
        assert_eq!(search(&docs, "how is my sugar?", 3)[0].id, "a");
        assert_eq!(search(&docs, "when was my flu jab", 3)[0].id, "c");
        assert!(search(&docs, "football scores", 3).is_empty());
    }
    #[test] fn matches_misspelt_strips() {
        let c = ["Metformin", "Amlodipine", "Azithromycin"].map(String::from);
        assert_eq!(closest("amlodipin", &c).as_deref(), Some("Amlodipine"));
        assert_eq!(closest("metfornim", &c).as_deref(), Some("Metformin"));
        assert_eq!(closest("nifedipine", &c), None);
    }
}
