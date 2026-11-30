# Guardian app — visual redesign (v1.0)

Redesigned PNG mockups of every screen in `frontend-ui-handoff.zip`, for review before implementation.
All screens are 390 × 844 pt (iPhone 15/16), exported @2x = **780 × 1688 px**, the same size as the originals.

## Folders
- `Guardian/` — 21 screens (G01–G18 plus error and expanded-sheet states)
- `Passenger/` — 15 screens (P01–P13 plus error and expanded-sheet states)
- `Design-System/design-system-full.png` — colours, type, spacing, radius, elevation, icons, components
- `00-overview-guardian.png`, `00-overview-passenger.png` — boards showing every screen at a glance
- `_source/` — HTML used to render the mockups, plus the Inter font files (OFL licence). Not app code.

## Design direction
- **Calm by default:** light neutral surfaces, black primary buttons, one blue accent for links, focus, toggles and the selected tab.
- **Status at a glance:** green = safe/online/live, amber = caution, red = emergency/SOS/destructive. Every chip also has an icon or dot, so it doesn't rely on colour alone.
- **One page, one job:** the main action sits at the bottom, within thumb reach. Live video is the only dark screen.
- Floating frosted tab bar and map back button; ride details sit in a bottom sheet over the map (as in Apple Maps and Uber).

## Changes from the originals
- The blue **API** annotations are removed from the screens. They were for the handoff only. The table below maps each new screen to its original, so the API notes in `UI.md` still apply.
- **Who are you / Your number / Enter the code** exist in both folders, with the role chip set for each role.
- **SOS, Clip, Notices and You** are documented for both roles, so each folder has its own version.
- The Ride screen has too much content for one frame, so it is shown in two states: **map view** (header, stats, actions) and **sheet expanded** (seats, scene, rows).
- Error states that `UI.md` documents get their own mockups: 409 (number already a passenger), 401 (wrong code), 404 (cabin code isn't an open trip).
- The Live screen's unlabeled first segment is shown as **Both**, matching the Alerts channel filter.
- The score ring takes the ride's `safetyStatus` colour, or neutral when none is set. No new score thresholds are invented.

## Screen index
| Role | New file | Screen | Original |
|---|---|---|---|
| Guardian | [G01-who-are-you.png](Guardian/G01-who-are-you.png) | Who are you? | `01-who.png` |
| Guardian | [G02-your-number.png](Guardian/G02-your-number.png) | Your number | `02-sign-in.png` |
| Guardian | [G02b-your-number-error-409.png](Guardian/G02b-your-number-error-409.png) | Your number — already a passenger (409) | `02-sign-in.png` |
| Guardian | [G03-enter-code.png](Guardian/G03-enter-code.png) | Enter the code | `03-code.png` |
| Guardian | [G03b-enter-code-error-401.png](Guardian/G03b-enter-code-error-401.png) | Enter the code — wrong code (401) | `03-code.png` |
| Guardian | [G04-home.png](Guardian/G04-home.png) | Home | `04-guardian-home.png` |
| Guardian | [G05-home-empty.png](Guardian/G05-home-empty.png) | Home, empty | `05-guardian-empty.png` |
| Guardian | [G06-ride.png](Guardian/G06-ride.png) | Ride — map view | `06-guardian-ride.png` |
| Guardian | [G06b-ride-details.png](Guardian/G06b-ride-details.png) | Ride — sheet expanded (seats, scene, rows) | `06-guardian-ride.png` |
| Guardian | [G07-ride-ended.png](Guardian/G07-ride-ended.png) | Ride ended | `07-ride-ended.png` |
| Guardian | [G08-live.png](Guardian/G08-live.png) | Live | `08-live.png` |
| Guardian | [G09-waiting-for-cabin.png](Guardian/G09-waiting-for-cabin.png) | Waiting for the cabin | `09-live-waiting.png` |
| Guardian | [G10-live-video-off.png](Guardian/G10-live-video-off.png) | Live video off | `10-video-off.png` |
| Guardian | [G11-live-photo.png](Guardian/G11-live-photo.png) | Live photo | `11-live-photo.png` |
| Guardian | [G12-sos.png](Guardian/G12-sos.png) | SOS | `12-sos.png` |
| Guardian | [G13-alerts.png](Guardian/G13-alerts.png) | Alerts | `13-alerts.png` |
| Guardian | [G14-clip.png](Guardian/G14-clip.png) | Clip | `14-clip.png` |
| Guardian | [G15-snaps-and-recordings.png](Guardian/G15-snaps-and-recordings.png) | Snaps & recordings | `15-captures.png` |
| Guardian | [G16-notices.png](Guardian/G16-notices.png) | Notices | `16-notices.png` |
| Guardian | [G17-people.png](Guardian/G17-people.png) | People | `17-people.png` |
| Guardian | [G18-you.png](Guardian/G18-you.png) | You | `18-you.png` |
| Passenger | [P01-who-are-you.png](Passenger/P01-who-are-you.png) | Who are you? | `01-who.png` |
| Passenger | [P02-your-number.png](Passenger/P02-your-number.png) | Your number | `02-sign-in.png` |
| Passenger | [P03-enter-code.png](Passenger/P03-enter-code.png) | Enter the code | `03-code.png` |
| Passenger | [P04-home.png](Passenger/P04-home.png) | Home | `19-passenger-home.png` |
| Passenger | [P05-cabin-code.png](Passenger/P05-cabin-code.png) | Cabin code | `20-cabin-code.png` |
| Passenger | [P05b-cabin-code-error-404.png](Passenger/P05b-cabin-code-error-404.png) | Cabin code — not an open trip (404) | `20-cabin-code.png` |
| Passenger | [P06-ride.png](Passenger/P06-ride.png) | Ride — map view | `21-passenger-ride.png` |
| Passenger | [P06b-ride-details.png](Passenger/P06b-ride-details.png) | Ride — sheet expanded (seats, scene, rows) | `21-passenger-ride.png` |
| Passenger | [P07-sos.png](Passenger/P07-sos.png) | SOS | `12-sos.png` |
| Passenger | [P08-alerts.png](Passenger/P08-alerts.png) | Alerts | `22-passenger-alerts.png` |
| Passenger | [P09-clip.png](Passenger/P09-clip.png) | Clip | `14-clip.png` |
| Passenger | [P10-notices.png](Passenger/P10-notices.png) | Notices | `16-notices.png` |
| Passenger | [P11-guardians.png](Passenger/P11-guardians.png) | Guardians | `23-guardians.png` |
| Passenger | [P12-rides.png](Passenger/P12-rides.png) | Rides | `24-passenger-rides.png` |
| Passenger | [P13-you.png](Passenger/P13-you.png) | You | `18-you.png` |
