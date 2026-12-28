# Cholo

[![Meet Cholo, a Kolkata bus journey planner and ride simulator](docs/images/meet-cholo.jpg)](https://cholo.ananditaa.xyz/)

**Live site** · [cholo.ananditaa.xyz](https://cholo.ananditaa.xyz/) · [Run locally](GUIDE.md#try-cholo-locally) · [Development and tests](GUIDE.md#development-and-tests)

Cholo is a mobile-friendly bus journey planner and ride simulator for Kolkata. Look up a familiar bus number to check its direction, or enter two stops to see which buses connect them and where to change.

If you usually board between stops, you can mark your own waiting point on the map. The ride preview lets you watch a simulated bus approach that point and see which stops it passes along the way.

**The public site simulates bus movement and arrival times.** The route catalogue is still being verified. Use the preview to get familiar with a journey before you travel. It can’t tell you when the next bus will arrive.

## Plan a trip

### Find a bus between two stops

1. Open [Cholo](https://cholo.ananditaa.xyz/) and choose **Journey planner**. Enter **Sealdah Railway Station** in **From** and **Lake Town** in **To**. Pick each stop from the suggestions.
2. Open **Direct** to see buses that serve both stops in the right order. For example, the current catalogue lists **30C-1** and **217** for this trip. Expand a result to check the stops along the way.
3. Switch to **1 change** to compare trips that use two buses. Compare the first five change stops or use **Change at** to see every connection. Open a connection to see both buses.

For the journey in the screenshot below, keep **Sealdah Railway Station** as your starting point and change the destination to **Salt Lake Stadium**. One option takes you on **S-3D** to **Kankurgachi More**, where you change to **AC-25** for the stadium.

**How Cholo compares journeys.** Within each group, Cholo lists the journeys with the fewest stops first. For a change, both buses must use the same stop ID in the catalogue. Two stops with similar names across the road from each other won’t qualify on name alone. The planner doesn’t include walking transfers, timetables, traffic or waiting time, so the shortest stop list may still take longer to travel.

### Look up a bus you know

Search for **46B** by bus number. Exact matches appear first. You can also try **৪৬বি**. Check the endpoints to pick a direction, then expand the numbered stop list. On the trip from **Esplanade Bus Terminus** towards **Akankha**, for example, **Shreebhumi** comes just before **Lake Town**. That’s a useful landmark if you’re getting off at Lake Town.

Choose **Save route** to keep that direction handy. **Recent searches** also remembers your last five successful searches for each catalogue. Both lists stay in your browser. Saving a route leaves out your waiting pin and GPS position.

### Find somewhere to board

If you know only one stop, enter it in the journey planner and leave the other field empty to see which routes serve it. If you’re unsure of the stop name, open **Nearby**.

- Enter a listed landmark or choose **Use my location** for a one-time location check.
- Choose **500 m**, **1 km** or **2 km**. Distances are measured in a straight line, so check where you can cross the road before choosing a stop.
- Tap **Start here** to fill in your starting point, or **All buses at stop** to browse the routes serving that stop. Both actions keep the platforms in your chosen radius. For names shared by several areas, check the nearby landmark.

## Preview a ride

Open a route in the direction you want, then choose **View stop map → Preview ride**. After planning a journey, you can start the preview at your boarding stop. The map highlights your part of the route and the preview names your exit.

| If you want to… | Choose | What you’ll see |
| --- | --- | --- |
| Wait at a listed stop | **Search for a stop** | Pick a stop such as Lake Town and watch the bus approach it. |
| Wait between stops | **Select on map** | Tap the street to drop a pin. Check the nearest listed stop before starting. |
| Explore the whole route | **Just track the bus** | Follow the bus from the start of the route without setting a waiting point. |

Try the **46B** towards **Akankha** and select **Lake Town**. The preview starts up to three stops before your waiting point. Watch the bus pass **Dakshindari**, **Golaghata** and **Shreebhumi** as it approaches. Pan or zoom to explore, then tap **Follow bus** to bring it back into view.

**Reading the countdown.** When you drop a street pin, **Distance** measures the straight-line gap from the simulated bus to your pin. **ETA** counts down to the nearest listed stop on the route and includes simulated pauses along the way. If the stop is around the corner from your pin, the countdown can finish while the map still shows some distance between you and the bus.

<p>
  <img src="docs/images/change-buses.jpg" width="49%" alt="Where to switch from S-3D to AC-25 for Salt Lake Stadium">
  <img src="docs/images/watch-it-arrive.jpg" width="49%" alt="Simulated 46B approaching the waiting point at Lake Town">
</p>

## Route data and corrections

The [live site](https://cholo.ananditaa.xyz/) uses an unofficial Kolkata transit feed covering 2,399 route IDs and 8,720 stop IDs. Cholo uses the order of stops to plan trips and OpenStreetMap data to estimate the roads between them. A line on the map may differ from the path a bus actually takes.

If you spot a missing stop or a mistake in the order, open the affected direction and choose **Report error**. Include the stop name and the stops immediately before and after it, if you know them. Each report gets a reference for review. Submitting one leaves the published route unchanged.

Regular **S-9** riders can also [help verify the route](GUIDE.md#help-verify-s-9) from Karunamoyee to Jadavpur 8B using the [stop checklist](catalogue/S-9-checklist.pdf).

## Proposed live tracking

The goal is for a passenger already on a bus to share its approximate position with people waiting farther along the route. The diagram below shows how the proposed service would connect those riders.

A separate, invitation-only pilot tests sharing with two phones. One passenger starts sharing and the other scans a temporary QR code to follow the ride. Stopping the share removes the location from the viewer’s map. [Phone testing](GUIDE.md#phone-testing) is still underway, including how reliably updates arrive when a phone locks or switches apps.

![Proposed passenger-to-passenger updates through a backend with verified routes, location storage and a map provider](docs/images/mermaid-diagram.png)

## Run Cholo locally

The planner uses React, TypeScript and Vite, with Leaflet for the interactive map. To try it with Node.js 22.12 or later and npm, run the following commands.

```sh
git clone https://github.com/ananditasinha3004/cholo.git
cd cholo
npm ci
npm run search
```

A fresh clone opens the planner with a 33-stop **S-9** draft. Try **Dhapa** to **Ruby**, then swap the stops to see how direction affects the results. The draft covers only the journey towards Jadavpur 8B. For the 46B and stadium examples above, use the [live site](https://cholo.ananditaa.xyz/).

See the [development guide](GUIDE.md#development-and-tests) for test commands and build instructions, or [simulate two riders](GUIDE.md#simulate-two-riders) in two windows of the same browser.

[Help verify S-9](GUIDE.md#help-verify-s-9) · [Route data and credits](GUIDE.md#production-catalogue) · © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
