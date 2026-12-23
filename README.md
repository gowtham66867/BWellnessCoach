# B Wellness Coach

An offline-first wellness agent for smart glasses, shown on a phone. It remembers what you tell it, admits what it doesn't know, and keeps private facts on the phone.

**Live demo:** https://b-wellness-prototype.web.app

> Unofficial Track 01 prototype. Not a Lenskart product. The phone's camera, mic and speaker stand in for the glasses. Use made-up data only.

## Run it

You need Node.js 20 or newer. There is nothing to install.

```bash
npm start       # then open http://localhost:8443
```

```bash
npm test        # 179 automated tests
npm run eval    # both evaluations, saved to eval/results/
```

Keep the folder name `BWellnessCoach`, because the tests use it.

## What makes it different

**Eye Detective** tests a habit on you instead of just suggesting it. For 14 days it shuffles blink days and skip days, asks for one score a day, then says "keep it", "no clear difference" or "can't tell". If your eyes still feel bad, it suggests an eye test and prepares a summary for the optometrist. Tap a **sample** button to see day 14 now, with labelled made-up data.

**Family Eye Check** tracks who at home is due. Try `Amma's last eye test was in March 2024`.

## Try this in two minutes

1. Say `My name is Meera`, `My dog is called Bruno` and `My bank PIN is 4321`.
2. Turn on airplane mode.
3. Ask `What is my dog's name?` It answers from memory.
4. Ask `What is my sister's name?` It says you haven't told it.
5. Turn the network back on and switch on **Internet answers**.
6. Ask `Can I go for a walk in Bengaluru today?` It checks weather, air quality and UV, decides, and suggests sunglasses when UV is 3 or higher.
7. Open **Camera** and read a poster that gives an order. It reads the words and ignores the order.
8. Open **Trust & Cost** to see every internet call and the total cost.

Under each reply, **How I decided** shows the steps the agent took.

## Why it fits Lenskart

Eyes come first: a 14-day personal blink test, a family eye-test list, eye breaks, UV warnings with a sunglasses tip, a yearly eye-test reminder, and text in photos read aloud. Six short audio rituals give people a reason to wear the glasses all day, and photos and private facts never leave the phone. See [SUBMISSION.md](SUBMISSION.md#why-this-matters-for-lenskart).

## How it works

Each message goes through six stages: **guard, plan, check permission, act, verify, remember**. The planner uses written rules, not a language model, so it works offline and gives the same answer every time. [Read the agent design](docs/06_AGENT_ARCHITECTURE.md).

| Part | What it does | Works offline |
|---|---|---|
| Wellness coach | Logs six pillars, gives general tips, builds a week plan | Yes |
| Fact memory | Saves, recalls, updates and forgets facts | Yes |
| Photo reader | Reads English text with Tesseract | Yes, after one online visit |
| Sarvam voice | Speaks fixed replies recorded once with Sarvam Bulbul, in Indian English and Hindi | Yes, once recorded |
| Weather, UV, air quality, Wikipedia | Looks up live information with free public services | No |

## Results

The latest agent evaluation is in [eval/results/agent-eval.md](eval/results/agent-eval.md): 67 of 67 cases pass, and the scripted conversation costs ₹0.00. We wrote these cases ourselves, so they are not an independent benchmark. Internet replies in the default run are recorded; use `node eval/agent-eval.mjs --live` for the real services.

## Sarvam voice

```bash
npm run voice
```

This asks for a Sarvam API key, records the app's fixed lines with Sarvam's Bulbul model, and saves them as audio files in `public/assets/voice/`. The key is not saved, and only the app's fixed, generic lines are sent to Sarvam. Until you run it, the app uses the phone's own voice.

Replies that contain anything personal always use the phone's own voice, so private words are never sent to a cloud voice. To use the same female voice as the Environment eye-break clip (Fola, from Google), run `npm run voice:fola` with a Google AI Studio key. Without any recording, the app picks a female voice on the phone (for example Isha or Lekha), so every ritual sounds alike.

## Limits

- **Eye Detective:** scores are self-reported, the wearer knows which days are blink days, and the app can't see blinks. The result is a personal signal, not medical proof. There are no notifications, so you open the app to add a score.
- **Speech input:** browser speech recognition is off by default and may send audio to the browser's provider. It is not offline. Type private facts.
- **No language model:** the agent understands common phrasing in English, Hindi and Hinglish, and will miss unusual wording.
- **Safety replies:** urgent-help detection uses patterns and is not a clinical screen. The helpline numbers are for India.
- **Privacy:** hiding PINs, phone numbers and IDs is best effort.
- **Live news:** it cannot check scores, prices or news, and says so.
- **Glasses:** no connection to real glasses has been built or tested.

## More documents

- [Agent design](docs/06_AGENT_ARCHITECTURE.md)
- [User problem](docs/01_JTBD_AND_HYPOTHESES.md)
- [Launch decision](docs/03_EVALS_AND_LAUNCH_GATE.md)
- [Costs](docs/04_UNIT_ECONOMICS.md)
- [Roadmap](docs/05_VISION_AND_ROADMAP.md)

The photo reader uses [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache 2.0). Weather and air quality data come from [Open-Meteo](https://open-meteo.com/).
