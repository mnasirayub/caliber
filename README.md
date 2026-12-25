# Caliber

Design your own watch faces and send them to your watch over Bluetooth, from an Android phone or from Chrome on a PC.

<p>
  <img src="docs/screens/ui-faces.png" alt="The Faces screen: a featured face above shelves of built-in faces" width="230" />
  <img src="docs/screens/ui-studio.png" alt="The Studio: a face on the watch with its size and position controls" width="230" />
  <img src="docs/screens/ui-studio-editor.png" alt="The Studio editor: a strip of layers and grouped controls" width="230" />
</p>

On the phone the app is called **My Watch**.

## What it does

- **Studio.** A free-hand face designer: time, seconds, date, weekday, month, steps, heart rate, calories, battery, analogue hands and plain text. Every layer has its own font, size, weight, spacing, colour or gradient, shadow and outline, and can be dragged into place.
- **159 built-in faces** on three shelves (Premium, Classics, Scenes). Opening one gives you a copy to change.
- **Sends to the watch.** A design is compiled to a face file in the app, checked, and transferred over Bluetooth Low Energy.
- **Remembers your watch.** After the first connection the Android app goes back to the same watch by itself whenever Bluetooth is on and the watch is in reach.
- **A simulator.** Every screen works without a watch, against a simulated one.
- **Sharp previews.** The watch receives 240 x 240 pixels; the app draws the same layout large for its own screens, and can show the exact pixels on request.

## Which watches

Caliber was written for, and has only been tested with, one watch: a LUNA PRO with a 240 x 240 screen. Watches that use the same Bluetooth service and face file format may work. Nothing is promised for any of them.

## Getting started

You need Node.js 24 and npm.

```bash
cd app
npm install
npx ng serve --port 4311 --host 127.0.0.1
```

Open `http://127.0.0.1:4311` in Chrome or Edge. Pick a face, change it in the Studio, then open the Watch tab and choose **Use the simulator** to try a transfer without a watch.

### With a real watch

A watch talks to one app at a time, so close the watch's own app first.

- **PC:** Chrome or Edge, with Bluetooth on. On the Watch tab choose **Connect a watch** and pick it in the browser's list.
- **Android:** build and install the app (below), turn Bluetooth on, and choose **Connect a watch**. From then on it connects on its own.

### Android build

Requires Android Studio (for its JDK and the Android SDK).

```bash
cd app
npx ng build
npx cap sync android
cd android
./gradlew assembleDebug
```

The APK is written to `app/android/app/build/outputs/apk/debug/app-debug.apk`.

### Tests

```bash
cd app
npm run test:core
```

The suite runs in plain Node. Part of it compares this code, byte for byte, against face files made by a watch's maker. Those files are not in this repository; the tests that need them are skipped until you place your own copies in `app/fixtures/`.

## How it is put together

```
app/src/core/         No framework. The protocol and the file formats.
  protocol/           Frames, checksum, reassembly, and a list of commands the app will never send.
  face/               The face file format: decode, encode, validate.
  transfer/           Sending a face file in the order the watch expects.
  render/             Draws a face file as the watch would.
  sim/                A simulated watch for tests and for the app's simulator.
app/src/app/          The Ionic and Angular app.
  studio/             The designer, the compiler from a design to a face file, and the built-in faces.
  faces/              The gallery.
  device/             Bluetooth for the browser and for Android, and the Watch screen.
app/tools/            Build-time helpers.
```

## Safety

The app sends a small, fixed set of commands: read the watch's state, set the time, choose the displayed face, and transfer a face file. Commands for firmware update and factory reset are refused by the code that builds frames, whatever asks for them. A face is validated before transfer and the transfer is checked with the watch's own checksum.

This is independent software talking to hardware it was not made by. **Use it at your own risk.** It comes with no warranty; see the licence.

## What it does not do

- Step, sleep and heart-rate history, notifications and calls. The watch's own app is still needed for those.
- The watch cannot draw rings that fill with your steps, rotating dials, weather or curved text, so faces that suggest those show them as static artwork.

## Independence, names and third-party material

- Caliber is an independent, non-commercial project. It is **not affiliated with, authorised by or endorsed by** the maker of any watch or of any companion app.
- Product and company names appear only to say what the software has been tested with. They belong to their owners.
- This repository contains **no code, firmware, artwork or face files from any watch maker**. Every built-in face was drawn for this project. Some take a well-known style of dial as their starting point; none carries a maker's name, logo or typeface.
- The Bluetooth messages the app sends were worked out for interoperability with a watch the author owns. If you believe something here infringes a right of yours, please open an issue and it will be looked at promptly.

Nothing in this file is legal advice.

## Credits and licence

- Icons: the [Solar](https://www.figma.com/community/file/1166831539721848736) set by 480 Design, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Only the icons the app uses are included, unchanged apart from being inlined.
- Fonts: open-source families distributed through Fontsource, each under its own open-source licence.
- Built with Angular, Ionic and Capacitor (MIT licence).

Caliber is licensed under the [GNU General Public License v3.0](LICENSE).
