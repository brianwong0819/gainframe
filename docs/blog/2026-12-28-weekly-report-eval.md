# My AI feature passed every test and failed every eval

28 December 2026

The weekly report in my fitness app had been live for three weeks, and the project had 905 passing tests on the day the report's eval was written. The first time I ran that eval against the real model, it passed 0 of 27.

This is what was wrong, why nothing had told me, and what it took to get to 26 of 27. Finding out cost about three US cents.

## The feature

[Gainframe](https://gainframe.pages.dev/about) is a workout and food log for people who find it hard to gain muscle. Every Monday it writes a short report in English and Chinese: how training compared with the week before, whether eating kept up, and one thing to focus on next.

I did not want a language model stating figures about someone's health, so the model never writes a number. Code computes the week's facts, and the model refers to them by name:

```
You finished {workouts}, up from {workouts_prev} the week before.
```

Code then fills in the values: "You finished 4 workouts, up from 3 workouts the week before." A schema rejects any reply with a digit outside a reference or a name that does not exist, and the model gets one more try. If there is still no valid text, the user sees the figures alone.

The automated tests covered all of this with a fake model that returned the replies written into each test. They proved that my code handled the replies I had imagined.

## The eval

The [eval](../../apps/api/evals/summary/run.ts) is nine made-up weeks: a steady one, one short on protein, one with no training, one with a thin food log, and so on. Each runs three times through the same code path as production, with the real model.

A run passes when the reply is valid and a set of plain checks finds nothing wrong. Did the text mention the week's main point? Is a number spelled out as a word, which the schema cannot see? Is a unit said twice? No second model does the judging. The checks are regular expressions and set lookups, so they are free and give the same answer every time.

The eval was ready within hours of the report shipping. Running it needed an API key on my own computer, and I did not get to it for three weeks.

## Three runs

| Run | What changed before it | Passed | Valid on the first try |
| --- | --- | --- | --- |
| 1 | Nothing, as it was in production | 0 of 27 | 4 % |
| 2 | Token limit raised from 2,048 to 8,192 | 4 of 27 | Not recorded |
| 3 | Longer text limits, new prompt, units repaired in code | 26 of 27 | 100 % |

All three used Claude Haiku 5.5, on the same day, with the same nine weeks. The checks did not stay quite the same. After the first run I stopped counting the Chinese 一次 ("a", as in "a full workout") as a number. After the second I allowed 几组 ("a few sets") and moved the repeated-unit check to the text the user sees, after code has repaired it. Those were false alarms or repairs a user benefits from, but they mean that part of the climb from 4 to 26 may come from the checks. I did not run the new checks on the old replies, so I cannot say how much.

### Run 1: the replies were cut off

Of the 27 runs, 26 had no valid reply, and nearly all of those had stopped at the token limit. I had set it to 2,048 output tokens without one real call to base it on. The limit also covers the model's thinking, which happens before the first word of the report. In the last run, the longest reply used 5,027 tokens.

So the Monday reports in production had very likely been arriving with figures and no text. I say "very likely" because I worked that out from the eval and did not check the stored reports. The app handled the failure so politely that it looked like a design choice.

[The fix](https://github.com/brianwong0819/gainframe/pull/480) came down to two numbers in a config file: the token limit, and a longer timeout to match. Only tokens actually written are billed, so a generous limit costs nothing until it is needed.

### Run 2: my own rules rejected good text

With room to finish, 23 of 27 runs still failed. 11 had no valid reply, and the other 12 broke a check. There were two main causes, and both were mine.

**The length limit counted the wrong thing.** The schema allowed 600 characters for the summary, measured before the values were filled in. A reference like `{trained_days_protein_met}` is 26 characters long and becomes "4 days". In a full English summary the names alone took about 250 characters. The prompt asked for two to four short sentences and never mentioned a character limit. The eval did not yet show why the schema refused a reply, so I worked this cause out from the texts.

**The prompt taught the mistake.** Replies said "72 sets sets" and "7 days logged days". My prompt told the model not to add a unit after a reference, and then its own example said `{logged_days} logged days`. The model followed the example.

[The second fix](https://github.com/brianwong0819/gainframe/pull/486) doubled the length limits and rewrote the prompt, which now shows the exact words each reference turns into. Code also removes a repeated unit when it finds one, because a model will slip now and then whatever the prompt says.

### Run 3: 26 of 27

Every reply was valid on the first try, at about USD 0.002 a call. The one failure called back volume low without giving the number of sets. It is a readable report that breaks my rule, so I kept the rule, recorded the miss and stopped paying for runs.

Nine cases run three times is a small sample. It is enough to catch a feature that does not work. It is not enough to tell a 93 % prompt from a 96 % one.

## What I changed about how I work

1. **A fake model tests my code, not the feature.** Both kinds of test are needed, and only one of them calls the real model.
2. **An eval that has not been run is a to-do item.** Mine sat for three weeks beside a feature that did not work.
3. **A graceful fallback has to be loud somewhere.** A report without text used to log a warning that nobody read. It is now an error, and errors send me an email.
4. **An eval should explain its failures.** The first report said only "invalid", 26 times. It now shows the stop reason, what the schema refused and the reply itself.
5. **When a limit bites, check every feature that has one.** Five days earlier I had raised the same limit for photo estimates, after a meal with about sixteen foods failed. I did not look at the report next to it.

The [cases and checks](../../apps/api/evals/summary) and both prompt versions ([v1](../../apps/api/prompts/weekly/v1.ts), [v2](../../apps/api/prompts/weekly/v2.ts)) are in the repository.
