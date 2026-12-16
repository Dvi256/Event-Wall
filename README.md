# Event Wall phone simulator

The `phone-simulator` branch contains the source and test tools. GitHub Pages serves the built website from `main`. Use the simulator to try Desktop Control and the guest phone together before changing a live event.

## Run a rehearsal

With Node.js 20 or later, run `node tools/phone-preview.js` from this folder. On Windows, **Start Android Preview.bat** can start the server and open the browser. Use `--server-only` to leave the browser choice to you.

Open [the side-by-side simulator](http://127.0.0.1:6811/phone) on the same computer. The server listens on loopback. The guest pages need internet access for their existing script dependencies.

1. Choose **Selfie** on the phone, then **Take a selfie** and **Take photo**. The simulator supplies a fictional portrait and keeps the device camera disabled.
2. Check the captured image above **Retake** and **Use this photo**. Try **Rotate** or switch phone profiles in **Settings**. The status under the phone reports how much space is left above system navigation.
3. Select **Use this photo**, frame the three layouts, and send the sample. Approve the note in Desktop Control and check **Wall preview**.
4. Open **Scan now** beside **Guest screen** to change the invitation, timing, QR codes and position. Switch it off to return to guest messages.

The test event stays in memory. **Reset preview** or stopping the server clears its notes, images, design changes and quiz answers. The browser remembers the phone profile and simulator controls.

**Phone QR opens the public event.** A physical phone cannot reach the computer through a loopback address. To try an actual phone, open **Phone QR**, choose a destination, scan and tap the link. Submissions from that phone go to the online event. The simulated phone continues to use test data even in **Online QR** mode.

## Checks and site build

The optional layout tests use Playwright and Google Chrome. With both installed, run `node tools/check-phone-layout.js`. It starts a temporary preview server and checks guest navigation, keyboard space, camera review, retakes, photo framing, gallery uploads and the quiz.

For a production build, provide a local `site-config.json` with `supabaseUrl` and the public `supabaseKey`. Run `node tools/build-site.js` to generate the site in `site/`. Publish only the generated site files on `main`. Keep the simulator, private configuration, uploads and guest records out of the published files.
