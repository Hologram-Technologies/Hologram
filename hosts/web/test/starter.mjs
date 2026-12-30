// The starter prism-code 0.11.21 writes: a name is accepted only when it is 3 to 20 bytes. Tests that start from
// `init` hold the new rule, its two theorems, and the answers `ada` and `al` give.
export const STARTER = Object.freeze({
  theorems: 2,
  accepted: "ada",
  acceptedAnswer: "accepted",
  refused: "al",
  refusedAnswer: "use 3 to 20 bytes: a plain letter is one byte",
  statement: "statement: ((breaks_allowed_length size) = false)",
  theorem: "accepts_only_allowed_lengths",
  idsStatement: "A name is accepted only when it is 3 to 20 bytes long",
  idsTheorems: 'theorems = ["App.accepts_only_allowed_lengths", "App.every_answer_follows_the_rule"]',
  vectors: "acceptanceVectors := (cons (record Foundation.View.Text.V1.Model::AcceptanceVector {request := (prim utf8_encode \"ada\" : Bytes), response := (prim utf8_encode \"accepted\" : Bytes)}) (cons (record Foundation.View.Text.V1.Model::AcceptanceVector {request := (prim utf8_encode \"al\" : Bytes), response := (prim utf8_encode \"use 3 to 20 bytes: a plain letter is one byte\" : Bytes)}) (cons (record Foundation.View.Text.V1.Model::AcceptanceVector {request := (prim utf8_encode \"abcdefghijklmnopqrst\" : Bytes), response := (prim utf8_encode \"accepted\" : Bytes)}) (cons (record Foundation.View.Text.V1.Model::AcceptanceVector {request := (prim utf8_encode \"abcdefghijklmnopqrstu\" : Bytes), response := (prim utf8_encode \"use 3 to 20 bytes: a plain letter is one byte\" : Bytes)}) (cons (record Foundation.View.Text.V1.Model::AcceptanceVector {request := 0xc3a961, response := (prim utf8_encode \"accepted\" : Bytes)}) (nil Foundation.View.Text.V1.Model::AcceptanceVector))))))",
});

// A guarantee an agent can add to that starter and Lean's kernel can prove: an echo of a request is the request.
// The old starter answered every request with the request itself, so answering twice gave the request back; the
// new one does not, and that statement is false of it.
export const ADDED = Object.freeze({
  before: "definition{\n  name: application,",
  theorem: "echo_is_the_request",
  asked: "Prove that an echo of a request is the request.",
  done: "Added and proved: an echo of a request is the request.",
  guess: ["lemma{", "  name: echo_is_the_request,", "  claim: ((echo request) = request)", "}", "", ""].join("\n"),
  rule: "definition{\n  name: echo,\n  parameters: [request : Bytes],\n  result: Bytes,\n  body: request\n}\n\ntheorem{\n  name: echo_is_the_request,\n  parameters: [request : Bytes],\n  statement: ((echo request) = request),\n  proof: simplify{\n    definitions: [echo]\n  },\n  axioms: []\n}\n\n",
});
