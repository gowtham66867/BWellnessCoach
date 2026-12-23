# 06 · Agent design

## One turn, step by step

```mermaid
flowchart TD
  A[Message or photo text] --> B{Guard}
  B -->|Urgent| H[Show 112 and 14416]
  B -->|Unsafe| X[Refuse]
  B -->|Private value| P[Hide it, never save it]
  B -->|Fine| C[Plan: choose 1 to 4 steps]
  C --> D{Does a step need the internet?}
  D -->|No| E[Run on the phone]
  D -->|Yes| F{Online, allowed, nothing private?}
  F -->|No| G[Say why, send nothing]
  F -->|Yes| I[Send only a place or topic]
  E --> V{Verify against the source}
  I --> V
  V -->|Matches| R[Reply, speak, save the trace]
  V -->|Does not match| W[Withhold the answer]
```

## Agent concepts used

| Concept | How it works here | Code | Checked by |
|---|---|---|---|
| Planning | Splits a message into 1 to 4 steps and picks a tool for each | `agent.mjs` `_split`, `_planOne` | S6, S14, C21 |
| Tool use | 13 tools, each listed with where it runs, what it changes and what permission it needs | `agent.mjs` `TOOLS` | S1 to S17 |
| Combining tools | "Can I go for a walk?" checks weather and air quality, then decides | `agent.mjs` `handle` | S14 |
| Long-term memory | Saves facts, replaces outdated ones, recalls by exact quote | `facts.mjs` | S7 to S10, S16, S17 |
| Honest unknowns | Every key word in a question must match a stored fact, or it says "you haven't told me" | `facts.mjs` `recall` | S10, C7 to C9 |
| Privacy routing | Blocks a request if it contains private numbers or a remembered fact | `agent.mjs` `_egressProblem` | S18, C12 to C16 |
| Verification | Quotes must exist in memory. Numbers must appear in the tool's result. Articles must match the topic | `agent.mjs` `_verify` | `agent.test.mjs` |
| Prompt-injection defence | Text from photos is data. It is quoted and never run | `agent.mjs` `handleCameraText` | S15 |
| Human approval | Internet use is off by default. Deleting all facts needs a yes | `agent.mjs` `_run` | S14, C12, C31, C48 |
| Self-testing advice | A 14-day shuffled test of one habit, compared with an exact shuffle test. It drops advice that made no clear difference | `eyeDetective.mjs` | C29 to C37, `eyeDetective.test.mjs` |
| Recovery | One retry, a 7-second limit, then a plain "I couldn't get an answer" | `liveTools.mjs` | `agent.test.mjs` |
| Transparency | Every reply shows its steps. Every internet call is logged with its cost | `app.mjs`, `costLog.mjs` | Browser check |

IDs refer to [the saved evaluation](../eval/results/agent-eval.md).

## Choices and trade-offs

**Rules instead of a language model for planning.** The job needs offline answers, exact recall and no invented facts. Rules give that at no cost per message. The price is flexibility: unusual wording gets a general reply. The next step is a small on-phone model that suggests a plan, with the same permission and verification checks deciding whether it runs.

**The voice is recorded in advance.** Sarvam's Bulbul model records the fixed lines once, in Indian English and Hindi. They then play offline, and no reply is sent to a cloud voice while the app runs. Replies with personal details use the phone's own voice.

**The browser enforces the internet limit too.** The site's security policy lets the page connect only to itself, three Open-Meteo addresses and Wikipedia.

## Permissions

| Action | Permission |
|---|---|
| Save something you stated, recall it, build a plan | Automatic |
| Delete one topic | Automatic when you ask |
| Delete everything | Asks you to confirm |
| Start a 14-day eye test when you mention tired eyes | Asks you first |
| Share the optometrist summary | Only when you tap Share |
| Use the internet | Off until you switch on Internet answers |
| Use the mic or camera | You start it each time |
| Follow instructions found in a photo | Never |
| Save PINs, passwords, card or ID numbers | Never |

## Not built

- Offline speech recognition
- A language model for open conversation
- Live news or web search
- A connection to real glasses
- Cloud sync
