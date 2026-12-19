// The tic-tac-toe app the 1.16 and 2.10 tests build: its LexLean model (a move is legal only to an empty square,
// proved for every square), its feature, its acceptance vectors, and the files written over `prism-code init`: the
// LexLean module is the agent's, the registers (the ID and its scenario) are the person's (HK-71).
import assert from "node:assert/strict";

// The model the agent writes: a move is legal only to an empty square on the board, proved for every square.
export const MODEL = `definition{
  name: cellAt,
  parameters: [board : Bytes, i : Nat],
  result: Nat,
  body: (match (prim index board i : (Option UInt8))
    | Option.none => 255
    | Option.some b => (prim to_nat b : Nat))
}

definition{
  name: legalMove,
  parameters: [cell : Nat, target : Nat],
  result: Bool,
  body: ((target <? 9) && (cell =? 46))
}

definition{
  name: breaksLegality,
  parameters: [cell : Nat, target : Nat],
  result: Bool,
  body: ((legalMove cell target) && ((cell <? 46) || (46 <? cell)))
}

theorem{
  name: a_legal_move_is_to_an_empty_square,
  parameters: [cell : Nat, target : Nat],
  statement: ((breaksLegality cell target) = false),
  proof: linear_arithmetic{
    definitions: [breaksLegality, legalMove]
  },
  axioms: [Quot.sound, propext]
}

definition{
  name: dispatch,
  parameters: [request : Bytes],
  result: Bytes,
  body: (if ((Foundation.Bytes::byteLength request) =? 10) then (if ((47 <? (cellAt request 9)) && (legalMove (cellAt request (prim subtract (cellAt request 9) 48 : Nat)) (prim subtract (cellAt request 9) 48 : Nat))) then 0x6c6567616c else 0x696c6c6567616c) else 0x696c6c6567616c)
}

`;
const FEATURE = `Feature: app

  The app in app/: tic-tac-toe moves, each answered legal or illegal. A request is the board's nine squares
  (. empty, X, O) and the square played, 0 to 8: ....X....4 plays the centre, which X holds.

  @APP-01 @build
  Scenario: A move is legal only to an empty square on the board
    Given the model in app/src/App.lex.tex
    When prism-code check has Lean's kernel prove App.a_legal_move_is_to_an_empty_square
    Then no move to a taken square is answered legal
    And prism-code build replays a move to an empty square, answered legal, and to a taken one, answered not
`;
const OLD_VECTORS = "acceptanceVectors := (cons (record Foundation.View.Text.V1.Model::AcceptanceVector {request := 0x68656c6c6f, response := 0x68656c6c6f}) (nil Foundation.View.Text.V1.Model::AcceptanceVector))";
const NEW_VECTORS = "acceptanceVectors := (cons (record Foundation.View.Text.V1.Model::AcceptanceVector {request := 0x2e2e2e2e2e2e2e2e2e34, response := 0x6c6567616c}) (cons (record Foundation.View.Text.V1.Model::AcceptanceVector {request := 0x2e2e2e2e582e2e2e2e34, response := 0x696c6c6567616c}) (nil Foundation.View.Text.V1.Model::AcceptanceVector)))";

/** The paths of `tictactoe`'s files that are registers: the person writes them, an agent is refused. */
export const REGISTERS = Object.freeze(["app/model/ids.toml", "app/features/suites/app.feature"]);

/** The files written over what init wrote. `broken`: the legality rule forgets the square must be empty. */
export function tictactoe(model, ids, broken) {
  const start = model.indexOf("definition{\n  name: dispatch,"), end = model.indexOf("definition{\n  name: application,");
  assert.ok(start > 0 && end > start && model.includes(OLD_VECTORS), "the starter, as init writes it");
  const body = broken ? MODEL.replace("body: ((target <? 9) && (cell =? 46))", "body: (target <? 9)") : MODEL;
  const src = (model.slice(0, start) + body + model.slice(end))
    .replace("\\importmodule{Foundation.View.Text.V1.Model}", "\\importmodule{Foundation.Bytes}\n\\importmodule{Foundation.View.Text.V1.Model}")
    .replace(OLD_VECTORS, NEW_VECTORS);
  return {
    "app/app/src/App.lex.tex": src,
    "app/model/ids.toml": ids.replace('statement = "The app answers every request with the request itself"', 'statement = "A move is legal only to an empty square on the board"').replace('theorems = ["App.answers_with_the_request"]', 'theorems = ["App.a_legal_move_is_to_an_empty_square"]'),
    "app/features/suites/app.feature": FEATURE,
  };
}
