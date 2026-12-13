
// ---- Appended by CI to the generated uor_load_plan crate (LexLean's Load.Plan.choice) for the tab's block loader:
// ---- one C export that passes the question through. It makes no choice; an answer LexLean could not give is u64::MAX.
trait PlanAnswer { fn answer(self) -> u64; }
impl PlanAnswer for u64 { fn answer(self) -> u64 { self } }
impl<E> PlanAnswer for Result<u64, E> { fn answer(self) -> u64 { self.unwrap_or(u64::MAX) } }
#[unsafe(export_name = "choice")]
pub extern "C" fn plan_choice(question: u64, a: u64, b: u64) -> u64 { run(question, a, b).answer() }
