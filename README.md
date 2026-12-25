# Dummy

A webcam game that teaches ventriloquism. You read a line out loud with your lips still while Gus, a wooden puppet, appears to say it. If your lips move while you speak, the bulbs around your mirror turn red and the audience throws a tomato.

## Run it

You need [Docker Desktop](https://docs.docker.com/desktop/), Chrome, a webcam, a microphone and a free [Presage API key](https://physiology.presagetech.com/auth/register).

1. `cp .env.example .env`
2. Paste your key into `.env`, after `PRESAGE_API_KEY=`
3. `docker compose up --build` (the first build downloads several hundred MB)
4. Open <http://localhost:5177>

No key or camera? Choose "Try it without a camera", then hold **S** to speak and **L** to move your lips. Those signals are made up and the screen says so.

Docker is used because the SmartSpectra Node SDK has no Intel Mac build. It runs the SDK's Linux x64 version. On a computer the SDK supports, `npm install` and `node --env-file=.env server/index.js` should work too, but that is untested.

## How it uses SmartSpectra

- The browser sends 640×480 camera frames over a local WebSocket to `server/presage.js`, which passes them to `sendFrame()`.
- `FACE_LANDMARKS`: eight points give lip opening, lip height and mouth width, divided by eye distance. Three seconds of your resting face set your personal limit.
- `TALKING`: tips the decision when a movement is borderline.
- `PULSE_RATE`: shown during a line for fun. It does not affect the score.
- The SDK's key check allows three seconds. On a slow connection the game tries up to ten times.
- The browser measures loudness from the microphone. A catch needs voice and lip movement at the same moment (`public/judge.js`).

The game does not recognise words, so it trusts you to read the line.

## Consent and data

- The camera and microphone turn on only after you press "Turn on camera and start".
- Video frames go from the browser to the container on your own computer. The game does not save them.
- Audio stays in the browser. Each round is recorded in browser memory for the replay and dropped when the next round starts, the show ends or the page closes.
- The SDK contacts Presage to check the API key and usage. Its optional telemetry is turned off (`enableTelemetry: false`).
- No AI service is used. Dummy is a game, not a medical tool.

## Tests

`npm test` checks the catch, calibration and scoring rules.

## Credits

The 3D theatre, Gus included, is built in code in `public/stage.js` with [Three.js](https://threejs.org) 0.180.0 (MIT License, copy in `public/vendor`).

Fonts: Shrikhand and Instrument Sans, both under the SIL Open Font License.
