# AI budget planner: setup

**Money → Budget → Auto-suggest** now opens a guided planner: about 40–70 adaptive questions
(income, home, food, family, loans, goals…), optional AI follow-up questions, then a plan you review and edit
before anything is added to the month.

## It works without any setup
Without an AI key the planner still runs fully, using the built-in rules engine
(`src/utils/budgetPlanner/engine.ts`). The review screen shows a **Built-in planner** badge.

## Turn on the AI
Add these in **Vercel → Project → Settings → Environment Variables**, then redeploy:

| Name | Value |
| --- | --- |
| `GEMINI_API_KEY` | free key from aistudio.google.com/apikey |
| `GEMINI_MODEL` | optional. Defaults to the newest Gemini Flash (`gemini-3.8-flash`, falling back to `gemini-3.6-flash`) |
| `FIREBASE_SERVICE_ACCOUNT` | already set for push notifications; used to check the user is signed in |

The review screen then shows **Planned by AI**.

## How it stays safe
- The key lives only on the server (`api/budget/ai.js`). It is never sent to the browser.
- Only signed-in users can call it (Firebase ID token is verified), 24 calls per hour per user.
- The AI's reply is validated in the app: only known categories, whole-rupee amounts, and the total
  must fit within income. If it does not, the built-in plan is used instead.
- Answers are saved on the device only (`localStorage`, key `aurafin.budgetPlanner.v1.<uid>`).
  Typed answers are sent to the AI only when the person builds a plan.

## Notes
- This adds one serverless function (12 in total), which is the Vercel Hobby limit. To add more later,
  fold one into an existing function with a `mode` parameter, as `valuation.js` does.
- Questions live in `questions.ts`; add or edit them there. Use `showIf` to make them adaptive.
