import test from "node:test";
import assert from "node:assert/strict";

test("POST /api/trainings rejects malformed JSON", async () => {
  const response = await fetch(
    "http://localhost:3000/api/trainings",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: '{"date":',
    }
  );

  assert.equal(response.status, 400);

  const body = await response.json();

  assert.deepEqual(body, {
    error: "Request body must contain valid JSON.",
  });
});

const invalidCases = [
  {
    name: "rejects an array body",
    body: [],
    error: "Invalid JSON body.",
  },
  {
    name: "rejects an impossible calendar date",
    body: {
      date: "2026-02-30",
      distanceKm: 5,
      durationMinutes: 30,
    },
    error: "Invalid date format. Expected YYYY-MM-DD.",
  },
];

for (const scenario of invalidCases) {
  test(`POST /api/trainings ${scenario.name}`, async () => {
    const response = await fetch(
      "http://localhost:3000/api/trainings",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(scenario.body),
      }
    );

    assert.equal(response.status, 400);

    assert.deepEqual(await response.json(), {
      error: scenario.error,
    });
  });
}