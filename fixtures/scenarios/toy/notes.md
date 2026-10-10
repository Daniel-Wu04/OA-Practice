# Toy scenario — planted bugs (test fixture only, never used for practice)

1. `POST /tasks` responds 200 instead of 201. Visible test: "creates a task and returns 201".
2. `GET /tasks/:id` passes the string route param to `findById`, which compares with `===` against numeric ids, so no task is ever found. Visible test: "returns the task".
3. `GET /tasks/:id` never sends 404 for a missing task. Visible test: "returns 404 for a missing task"; hidden test: "GET /tasks/abc returns 404".
4. Not covered by visible tests: `POST /tasks` accepts a missing title. Hidden test: "without a title returns 400".

The list filter (`?completed=`) is correct in the starter; the hidden filter test guards against regressions.
