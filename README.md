# Cholo

[![Meet Cholo, a Kolkata bus journey planner and ride simulator](docs/images/meet-cholo.jpg)](https://cholo.ananditaa.xyz/)

**[Try Cholo](https://cholo.ananditaa.xyz/)** · [Run locally](GUIDE.md#try-cholo-locally) · [Development and tests](GUIDE.md#development-and-tests)

Cholo is a mobile-friendly bus planner for Kolkata. Enter a bus number to see where it goes, or enter two stops to find a route. If you usually board between stops, you can mark your own waiting point on the map.

## Plan a trip

- **Search by destination.** Try **Sealdah Railway Station** to **Lake Town**. Compare direct trips and journeys with one change, ordered by fewest stops. Open a connection to see where to switch buses.
- **Search by bus number.** Look up **46B**, pick a direction and expand the stop list. Save that direction for next time or reopen a recent search. Both stay in your browser.
- **Find nearby stops.** Enter a landmark or use your location once. Choose a radius from 500 metres to 2 kilometres, then pick a stop to see which buses serve it.

## Preview a ride

Open **View stop map → Preview ride**. Choose a listed stop, drop a pin on the street or follow the bus without setting a waiting point. For a pin, Cholo shows the straight-line distance to your pin and estimates arrival at the nearest listed stop.

**Bus movement and arrival times are simulated.** The routes are still being verified. If a stop is missing or out of order, use **Report error** on the affected direction to flag it for review.

<p>
  <img src="docs/images/change-buses.jpg" width="49%" alt="Where to switch from S-3D to AC-25 for Salt Lake Stadium">
  <img src="docs/images/watch-it-arrive.jpg" width="49%" alt="Simulated 46B approaching the waiting point at Lake Town">
</p>

## Proposed live tracking

The goal is for passengers on board to share their approximate location with people waiting along the route. A separate private pilot tests this with two phones. One passenger starts sharing and the other scans a temporary QR code to follow the ride. Stopping the share removes the location from the viewer’s map.

![Proposed passenger-to-passenger updates through a backend with verified routes, location storage and a map provider](docs/images/mermaid-diagram.png)

[Help verify S-9](GUIDE.md#help-verify-s-9) · [Route data and credits](GUIDE.md#production-catalogue) · © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
