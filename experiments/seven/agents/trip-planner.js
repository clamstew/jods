// npx jods trip-planner.js --agents
import { history } from "jods/history";
import { persist, sync } from "jods/live";
import { define, html, store } from "jods/web";

const trip = store({ name: "", budget: 400, days: [] }); // budget and cost: euros for one person
const mine = history(trip);
persist(trip, "trip");
const server = sync(trip, "/live");

const id = () => crypto.randomUUID();
const drop = (list, one) => list.splice(list.indexOf(one), 1);
const sum = stops => stops.reduce((all, stop) => all + stop.cost, 0);

const stopRow = (day, stop) => html`
  <li key=${stop.id}>
    <input type="time" aria-label="Time" .value=${stop.time} @input=${event => stop.time = event.target.value} />
    <input aria-label="What" .value=${stop.what} @input=${event => stop.what = event.target.value} />
    <input type="number" min="0" aria-label="Euros" .value=${stop.cost} @input=${event => stop.cost = Number(event.target.value)} />
    <button aria-label="Remove ${stop.what}" @click=${() => drop(day.stops, stop)}>×</button>
  </li>`;

const dayCard = day => html`
  <section key=${day.id}>
    <h2>
      <input aria-label="Day" .value=${day.name} @input=${event => day.name = event.target.value} />
      <button aria-label="Remove ${day.name}" @click=${() => drop(trip.days, day)}>×</button>
    </h2>
    <ul>${day.stops.map(stop => stopRow(day, stop))}</ul>
    <button @click=${() => day.stops.push({ id: id(), time: "", what: "", cost: 0 })}>Add a stop</button>
  </section>`;

define("trip-planner", () => {
  const cost = sum(trip.days.flatMap(day => day.stops));
  return html`
    <header>
      <input class="name" aria-label="Trip" placeholder="Where to?" .value=${trip.name} @input=${event => trip.name = event.target.value} />
      <p class=${cost > trip.budget ? "over" : ""}>${cost} of
        <input type="number" min="0" aria-label="Budget" .value=${trip.budget} @input=${event => trip.budget = Number(event.target.value)} /> €</p>
      <button ?disabled=${!mine.canUndo} @click=${mine.undo}>Undo</button>
      <button @click=${() => trip.days.push({ id: id(), name: `Day ${trip.days.length + 1}`, stops: [] })}>Add a day</button>
      <small>${server.open ? "online" : "offline"}</small>
    </header>
    <main>${trip.days.map(dayCard)}</main>`;
});
