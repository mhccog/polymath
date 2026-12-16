# How Polymath teaches: the method in one page

The goal is to know a lot across nine fields **and remember it**, in 10–15 minutes a day. Reading pages of text feels productive but fades fast. Polymath is built on the few study methods with the strongest evidence behind them.

## The four ingredients

**The point:** story to hook you, a quiz to make you pull it from memory, flashcards spaced out over time, and links between fields.

**1. Story first.** Every lesson opens with a 2–4 sentence hook: a scene, a puzzle or a person (Socrates drinking hemlock, George Smith finding the flood tablet). Cognitive scientist Daniel Willingham argues that stories are "psychologically privileged": the mind understands and remembers them better than other formats. The hook gives the facts something to hang on.
- Willingham, "Ask the Cognitive Scientist: The Privileged Status of Story", *American Educator* (2004): https://www.aft.org/periodical/american-educator/summer-2004/ask-cognitive-scientist

**2. Retrieval practice (testing yourself).** After the 3–5 short ideas comes a 3–5 question quiz, and the key facts become flashcards. Pulling something out of memory strengthens it far more than re-reading it. In Roediger and Karpicke's 2006 study, students who were tested remembered much more a week later than students who re-studied, even though re-studying *felt* better.
- Roediger & Karpicke (2006), "Test-Enhanced Learning", *Psychological Science*: https://doi.org/10.1111/j.1467-9280.2006.01693.x
- Dunlosky et al. (2013), "Improving Students' Learning With Effective Learning Techniques". This review of ten study techniques rated practice testing and spaced practice the only two of "high utility", and rated highlighting and re-reading "low utility": https://doi.org/10.1177/1529100612453266

**3. Spaced repetition.** Cards come back just before you'd forget them, at growing gaps (a day, a few days, weeks, months). A meta-analysis of hundreds of experiments (Cepeda et al., 2006) found that spacing study out beats cramming it together. The app should schedule cards with **FSRS** (the Free Spaced Repetition Scheduler), the open-source algorithm now built into Anki. Its open benchmark on millions of real Anki reviews shows it predicts forgetting better than Anki's older SM-2 method, so you do fewer reviews for the same memory.
- Cepeda et al. (2006), "Distributed practice in verbal recall tasks", *Psychological Bulletin*: https://doi.org/10.1037/0033-2909.132.3.354
- FSRS benchmark: https://github.com/open-spaced-repetition/srs-benchmark · TypeScript library: https://github.com/open-spaced-repetition/ts-fsrs
- Ye et al. (2022), the KDD paper behind FSRS: https://doi.org/10.1145/3534678.3539081

**4. Interleaving across fields.** Instead of 20 history lessons in a row, the fields rotate daily. Mixing topics feels harder, but it makes you notice differences and links. A 2019 meta-analysis (Brunmair & Richter) found interleaving helps overall, most clearly for telling similar categories apart, and that the benefit varies by material. Polymath's twist is that interleaving is also the point: each lesson has "connects" links to lessons in other fields, so mixing builds the map in your head.
- Brunmair & Richter (2019), "Similarity matters: A meta-analysis of interleaved learning", *Psychological Bulletin*: https://doi.org/10.1037/bul0000209
- Rohrer & Taylor (2007), "The shuffling of mathematics problems improves learning": https://doi.org/10.1007/s11251-007-9015-8
- Robert Bjork's "desirable difficulties" (why harder-feeling study often works better): https://bjorklab.psych.ucla.edu/research/

A note on the evidence: most of these studies were done with students and with specific types of material. The direction of the evidence is strong and consistent, but the exact gains for an adult learning nine humanities fields on a phone are an **estimate**.

> **Say it better**
> **Quick version:** i read it but forgot it
> **Clearer version:** I read the lesson yesterday, but I couldn't answer the quiz today, so I need it back in my review cards sooner.
> **Why:** Name the specific thing, and finish the "so". You say what failed and what should change.

## One session (10–15 minutes)

**The point:** reviews first, then one new lesson, then a quiz. Ten to fifteen minutes, done.
1. **Review (3–5 min):** the cards FSRS says are due, from any field. Rate each one Again, Hard, Good or Easy.
2. **Hook (30 sec):** the story or question.
3. **Ideas (5–6 min):** 3–5 short cards of 2–4 sentences each. Swipe through them; no walls of text.
4. **Connect (30 sec):** "This links to…" chips that jump to lessons in other fields, or hand off to Bedrock, Soma, Hierloom or Tempo.
5. **Quiz (2 min):** 3–5 multiple-choice questions with a one-line explanation after each answer.
6. **New cards (auto):** the lesson's 5–8 flashcards join your FSRS deck.

Polymath, the chat bot, does the same thing conversationally: it tells the hook, asks you questions before explaining, and quizzes you on old lessons out of the blue.

## Weekly rhythm

**The point:** six lesson days, then one day to join the dots.
- **6 lesson days** and **1 "connect day"** a week. On connect day there's no new lesson: just reviews, plus one thread from the map (for example, "From Reformation to capitalism"), with Polymath asking you to explain the links in your own words. Explaining connections is a form of retrieval and "elaboration", which Dunlosky's review rates moderately useful.

## Realistic pace (honest estimate)

**The point:** this is a marathon, not a sprint. Here's the honest timeline.
| | Pace | Foundation pass done in |
|---|---|---|
| Every day, no misses | 7 lessons a week | 180 days ≈ **6 months** |
| **Recommended** | 6 lessons a week + 1 connect day | 30 weeks ≈ **7 months** |
| Busy weeks happen | about 4 lessons a week | about **10–11 months** |

**Daily time:** the lesson itself is about 10 minutes. Reviews start at about 1 minute and grow. Each lesson adds 5–8 cards, about 1,000+ cards by the end. A common rule of thumb among Anki users is that daily reviews settle at roughly 10 times the number of new cards per day. With about 6 new cards a day, that is around 40–60 quick reviews, or 5–8 minutes, by months 2–3. That rule of thumb is an **estimate**, not a measured figure. So expect **10 minutes a day at first and 15–20 minutes later**. To keep it under 15 minutes, the app should offer a "light" setting that only adds each lesson's 3 starred cards and aims for about 85% recall instead of 90%. FSRS lets you set that target directly.

**What "foundation" means:** after one pass you'll know the big ideas, key names, events and works in each field, and how they link. That's roughly the level of a strong general-knowledge reader or a good A-level overview, **not** a degree. For scale, a UK honours degree is 360 credits, and one credit is 10 notional hours of study (QAA), so about 3,600 hours for one subject. This pass is about 40–50 hours of lessons plus reviews across nine subjects. A second pass could go deeper in whichever fields you enjoy most.
- QAA Higher Education Credit Framework for England: https://www.qaa.ac.uk/the-quality-code/higher-education-credit-framework-for-england

**Languages are different:** the Languages lessons teach how language works and help you choose and plan a language. Actually speaking one takes far more practice. The US Foreign Service Institute estimates roughly 600–750 class hours for an English speaker to reach professional working proficiency in Spanish or French, and about 2,200 for Arabic, Mandarin or Japanese: https://www.state.gov/foreign-language-training/ . If you start a language, treat it as a separate 15-minute daily habit. Tempo's memory techniques help with vocabulary.

> **Say it better**
> **Quick version:** how long will this take
> **Clearer version:** At six lessons a week, when will I finish the 180-lesson foundation?
> **Why:** Name the specific thing. Giving your pace gets you a date, not a range.

## Writing rules for every lesson

**The point:** every lesson follows the account-wide voice in `/home/box/shared/cyrus-learning-voice.md`: lead with the point, short spoken sentences, plain words first and the sharper term second. In the app the sharper term goes in brackets, because lesson text shows as plain text, not bold.
- Hook: 2–4 sentences, a real story or question.
- Ideas: 3–5, each 2–4 plain sentences. One idea per card.
- Contested questions (politics, economics, religion) give the main positions fairly, with named thinkers on each side.
- Faith is treated respectfully. Christianity is explained from inside (what Christians believe) as well as historically. Other religions are described accurately, the way their own followers and scholars would recognise.
- Every factual claim traces to a listed source. Uncertain dates or figures are flagged as "traditional", "roughly" or "estimate".

## Words to own

- **Retrieval practice:** pulling something from memory instead of rereading. *Say it:* "Quiz me first; retrieval practice works better than rereading."
- **Spaced repetition:** reviewing just before you'd forget. *Say it:* "The app spaces my cards out, so I review right before I'd forget."
- **Interleaving:** switching subjects instead of doing one in a block. *Say it:* "It rotates fields every day; that's interleaving, so it sticks."
- **Elaboration:** linking a new idea to what you already know. *Say it:* "Let me connect it: that's like Hammurabi's laws, but for Rome."
- **Hook:** a short story that grabs your attention first. *Say it:* "Start with the hook, then give me the idea."
