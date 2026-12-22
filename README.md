# Permission Denied — The Great Indian Escape

Arjun is waiting outside. Mummy has just seen your **23/100** in maths. You told him you’d be there in two minutes.

A single-player, isometric 3D stealth game set in an Indian household. Slip past your parents, bargain with Chintu and find a way out before the family catches on.

[Source repository](https://github.com/leinhabersv-bit/THE-GREAT-INDIAN_ESCAPE_2) · [Gameplay branch](https://github.com/leinhabersv-bit/THE-GREAT-INDIAN_ESCAPE_2/tree/feat/stealth-feedback)

## Your first escape

1. Start **The Report Card Incident** in campaign mode. You begin in the sibling’s room. Check the objective list and minimap before moving.
2. Crouch near family members. Watch the vision cones, noise meter and suspicion indicator. Sprinting is loud and drains stamina.
3. Choose an exit. On the first level, you can go straight to the balcony gate without an item. For the front door, pick up the Main Door Keys first.
4. If someone starts chasing you, break their line of sight around a wall. Move close to a cupboard or curtain and interact when prompted. Change hiding spots on later levels.
5. Approach the exit and interact to escape. A locked exit tells you what’s missing.

## Controls

| Action | Keyboard |
| --- | --- |
| Move | WASD or arrow keys |
| Sprint | Hold Shift while moving |
| Toggle crouch | C or Ctrl |
| Interact, pick up, hide or leave cover | E or Space |
| Cycle inventory / select slot | Q / 1–4 |
| Pause or resume | P or Esc |
| Restart the level | R |
| Toggle sound | M |

On touchscreens, use the virtual movement pad and on-screen action buttons. Landscape orientation gives you more room to see patrols.

## Campaign routes

| Level | Main door | Balcony | Watch for |
| --- | --- | --- | --- |
| 1. The Report Card Incident | Keys | No item | Mummy’s patrol |
| 2. Roti Returns | Keys | Rope | Boomerang roti |
| 3. Chappal Protocol | Keys + latch | Rope | Flying chappal and repeat hiding spots |
| 4. The Nuclear Sneeze | Keys + latch | Rope | Papa’s sneeze |
| 5. The Final Permission | Keys + latch | Rope + latch | Both parents |

**Latch** means disabling the security latch in the parents’ bedroom. **Rope** means picking up the Bed-Sheet Escape Rope. You need only one complete route.

### Family favours

- Give Chintu a slice of birthday cake or ₹500 to keep him quiet.
- Return Dadi’s Bhajan Book to draw Mummy away for 18 seconds.
- Find Dada’s spectacles and return them to create another distraction.

<details>
<summary>Secret ending — Academic Comeback</summary>

Collect the Math Report Card and Teacher’s Red Pen together. Use the forge interaction to change 23/100 to 93/100, then escape. You still need to meet the exit requirements.

</details>

Try **Daily Challenge** or **Speedrun** from Levels & Modes. Progress is stored in this browser’s local storage. Clearing site data removes the save.

## Run locally

Use Node.js 24, npm and a browser with WebGL 2 enabled.

```sh
git clone --branch feat/stealth-feedback https://github.com/leinhabersv-bit/THE-GREAT-INDIAN_ESCAPE_2.git
cd THE-GREAT-INDIAN_ESCAPE_2
npm install --legacy-peer-deps
npm run dev
```

Open [localhost on port 3000](http://localhost:3000). The install flag handles the current Vite and esbuild peer dependency mismatch. No API key or database is needed for gameplay.

## Verify and build

```sh
npm run lint
node --import tsx --test src/game/rules.test.ts
npm run build
npm run preview
```

The lint script runs TypeScript checks. The Node tests cover game rules. For a manual smoke test, open [level 1 directly](http://localhost:3000/?autostart=1&level=1) with the dev server running. Change the level parameter to 1–5. Verify movement, hiding, a locked exit, capture, retry and a successful escape.

For Vercel, select **Vite**, use the repository root, set the install command to `npm install --legacy-peer-deps`, build with `npm run build` and serve `dist`.

## Code map

| Path | Responsibility |
| --- | --- |
| `src/App.tsx` | React app, screen transitions and engine integration |
| `src/components/` | Menus, HUD, dialogs and touch controls |
| `src/game/engine.ts` | Movement, detection, pursuit and interactions |
| `src/game/levels.ts` | House layout, items, patrols and exit conditions |
| `src/game/sceneBuilder.ts` | Three.js environment and models |
| `src/game/rules.ts` | Gameplay rules and save handling |
| `src/game/audio.ts` | Game audio |

## About the 90-second demo

The opening montage shows the earlier pixel-art prototype. The 3D chapter shows the current build. Arjun’s animated chat is a storytelling device for the video. The watchman, dog and wedding scenes belong to the earlier prototype.
