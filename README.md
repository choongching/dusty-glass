# Dusty Glass

Remember dragging a fingertip across a dusty window and seeing the light come through? This project rebuilds that moment in a web page.

![A dusty pane of frosted glass with a palm frond's soft shadow behind it](docs/screenshot.jpg)

You look up close at a sunlit pane of glass covered in fine dust. Behind it, tropical leaves sway in the wind, softened by frosted glass, with their shadows falling across the dust. The aim is to wipe the dust away with a finger, mouse or pen and watch the scene behind it get clearer and brighter.

## What it should feel like

- **Real dust.** It's dry, grainy and patchy, and it glows when the sun is behind it. It's not a blur effect.
- **Real strokes.** A fingertip leaves a clean line with small ridges of dust pushed up at the edges. A wide swipe smears the dust around instead.
- **Nothing lasts.** Dust slowly settles back over your marks, and rain can wash the whole pane clean.
- **No buttons and no instructions.** You should just want to start drawing.

## Where it's at

This is an early work in progress. Done so far:

- The light, and soft 3D palm fronds that move in the wind behind the glass
- Frosted glass, so leaves close to the pane look darker and sharper and far ones fade into a soft haze
- Leaf shadows falling on the dusty glass

Still to come: proper wiping, the dust settling back, smears, rain, more plants, and testing on phones.

## Run it yourself

You need [Node.js](https://nodejs.org) installed.

```sh
npm install
npm run dev
```

Then open the address it prints (for example `http://localhost:5173`). Press `H` to show or hide the tuning panel. It works best in a recent Chrome, Edge or Safari.

## How it's built

It's built with [three.js](https://threejs.org), using WebGPU where the browser supports it and WebGL2 where it doesn't, plus [Vite](https://vitejs.dev) and TypeScript. [Tweakpane](https://tweakpane.github.io/docs/) runs the hidden tuning panel. The research behind the choices is in [`docs/research`](docs/research).
