# Plant care API

A small REST API, built with Node.js and Express 5, that keeps track of house plants and when they were last watered. Data is kept in memory: it starts from the three sample plants in `src/plantRepository.js` and is reset before each test.

Some tests in `tests/` are failing. Find and fix the bugs in `src/` so that every test passes. Do not edit this README or anything in `tests/`.

## Endpoints

| Method and path | What it does | Success |
| --- | --- | --- |
| `GET /plants` | Lists every plant. `?room=kitchen` keeps only the plants in that room. | 200 |
| `GET /plants/:id` | Returns one plant. | 200 |
| `POST /plants` | Adds a plant. Body: `name` (required), `waterEveryDays` (required, a whole number of days, at least 1) and `room` (optional). | 201, with the new plant |
| `POST /plants/:id/water` | Records that the plant was watered today. | 200, with the updated plant |

A plant looks like this:

```json
{
  "id": 1,
  "name": "Monstera",
  "room": "living room",
  "waterEveryDays": 7,
  "lastWatered": "2026-10-01",
  "nextWatering": "2026-10-08"
}
```

- Dates are `YYYY-MM-DD` strings.
- `nextWatering` is `lastWatered` plus `waterEveryDays` days, or `null` for a plant that has never been watered.

Errors answer with a JSON body `{ "error": "<message>" }`:

- **400** when the request body is invalid.
- **404** when there is no plant with the id in the URL.

## Code

| File | Contents |
| --- | --- |
| `src/app.js` | The Express app: JSON parsing, the `/plants` routes and the error handler |
| `src/plantsRouter.js` | Route handlers: read the request, call the service, send the response |
| `src/plantService.js` | Rules: validation, watering, and the `nextWatering` date |
| `src/plantRepository.js` | The in-memory plant store and the sample plants |
| `src/errors.js` | `ValidationError` (400) and `NotFoundError` (404) |

Run the tests with the **Run tests** button.
